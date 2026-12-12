<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { api, baseUrl } from '../platform';
import type { Row } from '../../../shared/domain';
import { type ShowcaseKind, showcaseLabels, canManageShowcases, safeShowcaseUrl, useShowcases } from '../../../shared/useShowcases';

const props = defineProps<{ kind: ShowcaseKind; user: Row | null }>();
const emit = defineEmits<{ (event: 'manage'): void }>();
const labels = computed(() => showcaseLabels(props.kind));
const { rows, industries, cities, query, industry, city, selected, loading, detailLoading, error, load, search, resetFilters, detail, back } = useShowcases(() => props.kind, () => props.user, api);
const industryOptions = computed(() => ['全部行业', ...industries.value]);
const cityOptions = computed(() => ['全部城市', ...cities.value]);
const imageErrors = ref<string[]>([]);
watch(() => props.kind, () => { imageErrors.value = []; });
function imageUrl(row: Row) { return baseUrl() + '/media/' + encodeURIComponent(row.coverId); }
function chooseIndustry(event: any) { industry.value = industries.value[Number(event.detail.value) - 1] || '';void search(); }
function chooseCity(event: any) { city.value = cities.value[Number(event.detail.value) - 1] || '';void search(); }
async function show(row: Row) { await detail(row);if (selected.value?.id === row.id) uni.pageScrollTo({ scrollTop: 0, duration: 0 }); }
function returnToList() { back();uni.pageScrollTo({ scrollTop: 0, duration: 0 }); }
function website(value: string) {
  const url = safeShowcaseUrl(value);if (!url) return;
  // #ifdef H5
  window.open(url, '_blank', 'noopener,noreferrer');
  // #endif
  // #ifdef MP-WEIXIN
  uni.setClipboardData({ data: url, success: () => uni.showToast({ title: '链接已复制，可在浏览器查看', icon: 'none' }) });
  // #endif
}
function copyContact(value: string) { uni.setClipboardData({ data: value }); }
</script>

<template>
  <view class="showcase-mobile">
    <view class="showcase-heading">
      <view class="showcase-kicker">人物与家乡</view>
      <view class="title">{{ labels.name }}</view>
      <view class="intro">{{ labels.description }}</view>
      <button v-if="canManageShowcases(user)" class="outline showcase-manage" @click="emit('manage')">管理{{ labels.name }}</button>
    </view>
    <view v-if="error" class="error" role="alert"><text>{{ error }}</text><button class="text-button" :disabled="loading || detailLoading" @click="selected ? show(selected) : load()">重新加载</button></view>
    <view v-if="detailLoading" class="showcase-status" role="status">正在加载介绍…</view>
    <template v-if="selected">
      <button class="text-button showcase-back" @click="returnToList">← 返回{{ labels.name }}</button>
      <view class="showcase-detail">
        <image v-if="selected.coverId && !imageErrors.includes(selected.coverId)" class="showcase-detail-cover" :src="imageUrl(selected)" mode="aspectFill" @error="imageErrors.push(selected.coverId)"/>
        <view class="showcase-detail-body">
          <view class="showcase-eyebrow">{{ selected.industry }} · {{ selected.city }}</view>
          <view class="showcase-detail-title">{{ kind === 'business' ? selected.organization : selected.name }}</view>
          <view class="showcase-position">{{ kind === 'business' ? selected.name + ' · ' + selected.title : selected.title }}</view>
          <view v-if="kind === 'talent' && selected.organization" class="showcase-meta">{{ selected.organization }}</view>
          <view v-if="selected.hometown" class="showcase-meta">家乡 · {{ selected.hometown }}</view>
          <view class="showcase-summary">{{ selected.summary }}</view>
          <view class="showcase-section"><view class="showcase-section-title">{{ kind === 'business' ? '创业与企业介绍' : '人物介绍' }}</view><view class="showcase-prose">{{ selected.content }}</view></view>
          <view v-if="selected.achievements" class="showcase-section"><view class="showcase-section-title">代表成果</view><view class="showcase-prose">{{ selected.achievements }}</view></view>
          <view v-if="kind === 'business' && selected.services" class="showcase-section"><view class="showcase-section-title">企业业务</view><view class="showcase-prose">{{ selected.services }}</view></view>
          <view v-if="selected.contact || safeShowcaseUrl(selected.website)" class="showcase-section">
            <view class="showcase-section-title">公开联系信息</view>
            <view v-if="selected.contact" class="showcase-prose">{{ selected.contact }}</view>
            <view class="showcase-actions"><button v-if="selected.contact" class="outline" @click="copyContact(selected.contact)">复制联系方式</button><button v-if="safeShowcaseUrl(selected.website)" class="outline" @click="website(selected.website)">查看官网 ↗</button></view>
          </view>
          <view class="showcase-source">资料来源：{{ selected.source }}</view>
        </view>
      </view>
    </template>
    <template v-else>
      <view class="showcase-filters">
        <view class="showcase-search"><input v-model="query" maxlength="100" :aria-label="'搜索' + labels.name" :placeholder="kind === 'business' ? '搜索创业者、企业或业务' : '搜索姓名、单位或专业'" confirm-type="search" @confirm="search"/><button class="primary" :disabled="loading" @click="search">搜索</button></view>
        <view class="showcase-picker-row">
          <picker :range="industryOptions" :value="industry ? industryOptions.indexOf(industry) : 0" @change="chooseIndustry"><view class="showcase-picker" role="button" :aria-label="'筛选行业：' + (industry || '全部行业')">{{ industry || '全部行业' }}<text>⌄</text></view></picker>
          <picker :range="cityOptions" :value="city ? cityOptions.indexOf(city) : 0" @change="chooseCity"><view class="showcase-picker" role="button" :aria-label="'筛选城市：' + (city || '全部城市')">{{ city || '全部城市' }}<text>⌄</text></view></picker>
        </view>
        <button v-if="query || industry || city" class="text-button" @click="resetFilters">清除筛选</button>
      </view>
      <view v-if="loading" class="showcase-status" role="status">正在加载{{ labels.name }}…</view>
      <view v-else-if="!rows.length && !error" class="showcase-empty"><view>{{ query || industry || city ? '没有找到匹配的介绍' : '介绍正在整理中' }}</view><text>{{ query || industry || city ? '可以调整关键词、行业或城市再看看。' : '经核实并取得公开授权后，将陆续在这里展示。' }}</text></view>
      <view v-else-if="!loading && !error" class="showcase-count">{{ rows.length }} 篇介绍</view>
      <view class="showcase-list">
        <button v-for="row in rows" :key="row.id" class="showcase-card" :disabled="detailLoading" @click="show(row)">
          <image v-if="row.coverId && !imageErrors.includes(row.coverId)" class="showcase-cover" :src="imageUrl(row)" mode="aspectFill" lazy-load @error="imageErrors.push(row.coverId)"/>
          <view v-else class="showcase-cover showcase-placeholder" aria-hidden="true"><text>{{ (kind === 'business' ? row.organization : row.name)?.slice(0, 1) || '沭' }}</text></view>
          <view class="showcase-card-body"><view class="showcase-eyebrow">{{ row.industry }} · {{ row.city }}</view><view class="showcase-card-title">{{ kind === 'business' ? row.organization : row.name }}</view><view class="showcase-position">{{ kind === 'business' ? row.name + ' · ' + row.title : row.title }}</view><view v-if="kind === 'talent' && row.organization" class="showcase-meta">{{ row.organization }}</view><view class="showcase-excerpt">{{ row.summary }}</view><view class="showcase-read">阅读介绍 <text>→</text></view></view>
        </button>
      </view>
    </template>
  </view>
</template>

<style scoped>
.showcase-mobile{--showcase-paper:var(--skin-surface,#fffdf8);--showcase-ink:var(--skin-text,#263f50);--showcase-muted:var(--skin-muted,#657175);--showcase-line:var(--skin-border,#dddccf);color:var(--showcase-ink);padding-bottom:24rpx}.showcase-heading{padding:12rpx 0 30rpx}.showcase-kicker{font-size:12px;letter-spacing:2px;color:var(--showcase-muted);margin-bottom:18rpx}.showcase-heading .title{margin-bottom:16rpx}.showcase-heading .intro{margin-bottom:12rpx}.showcase-manage{margin:20rpx 0 0;font-size:14px}.showcase-filters{padding:24rpx;background:var(--showcase-paper);border:1px solid var(--showcase-line);border-radius:16rpx}.showcase-search{display:flex;gap:16rpx;align-items:center}.showcase-search input{flex:1;min-width:0;height:44px;padding:0 16rpx;background:transparent;color:var(--showcase-ink);font-size:16px;border:1px solid var(--showcase-line);border-radius:12rpx}.showcase-search button{flex-shrink:0;font-size:14px;margin:0;min-height:44px;padding:0 22rpx;line-height:44px}.showcase-picker-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16rpx;margin-top:18rpx}.showcase-picker-row picker{min-width:0}.showcase-picker{display:flex;align-items:center;justify-content:space-between;gap:12rpx;padding:0 18rpx;min-height:44px;border:1px solid var(--showcase-line);border-radius:12rpx;color:var(--showcase-ink);font-size:14px;overflow-wrap:anywhere}.showcase-picker text{flex-shrink:0}.showcase-count,.showcase-status{padding:24rpx 0;font-size:13px;color:var(--showcase-muted)}.showcase-empty{padding:60rpx 24rpx;text-align:center;line-height:1.8}.showcase-empty>view{font-size:18px;margin-bottom:16rpx}.showcase-empty>text{font-size:14px;color:var(--showcase-muted)}.showcase-list{display:grid;grid-template-columns:minmax(0,1fr);gap:26rpx}.showcase-card{display:grid;grid-template-columns:190rpx minmax(0,1fr);text-align:left;background:var(--showcase-paper);color:var(--showcase-ink);border:1px solid var(--showcase-line);border-radius:16rpx;line-height:1.5;padding:0;margin:0;width:100%;overflow:hidden;box-shadow:none}.showcase-card::after{border:0}.showcase-cover{width:190rpx;height:100%;min-height:310rpx}.showcase-placeholder{display:flex;align-items:center;justify-content:center;background:var(--skin-soft,#e9e3d6);color:var(--skin-accent,#776947);font-size:46px}.showcase-card-body{padding:25rpx 22rpx;min-width:0;overflow-wrap:anywhere}.showcase-eyebrow{font-size:12px;color:var(--showcase-muted);line-height:1.6}.showcase-card-title{font-size:19px;font-weight:600;margin:12rpx 0 8rpx;line-height:1.5}.showcase-position{font-size:14px;line-height:1.7}.showcase-meta{font-size:13px;color:var(--showcase-muted);line-height:1.8;margin-top:4rpx}.showcase-excerpt{font-size:14px;color:var(--showcase-muted);margin:16rpx 0;line-height:1.8;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.showcase-read{font-size:13px;color:var(--showcase-ink);display:flex;justify-content:space-between;margin-top:14rpx}.showcase-back{margin:0 0 20rpx;min-height:44px}.showcase-detail{background:var(--showcase-paper);border:1px solid var(--showcase-line);border-radius:16rpx;overflow:hidden}.showcase-detail-cover{width:100%;height:430rpx;display:block}.showcase-detail-body{padding:32rpx;overflow-wrap:anywhere}.showcase-detail-title{font-size:26px;line-height:1.4;font-weight:600;margin:16rpx 0}.showcase-summary{font-size:16px;line-height:1.9;padding:24rpx 0;margin-top:22rpx;border-top:1px solid var(--showcase-line)}.showcase-section{margin:30rpx 0}.showcase-section-title{font-size:18px;font-weight:600;margin-bottom:18rpx}.showcase-prose{font-size:15px;line-height:1.95;white-space:pre-wrap;overflow-wrap:anywhere}.showcase-source{font-size:12px;color:var(--showcase-muted);line-height:1.8;border-top:1px solid var(--showcase-line);padding-top:24rpx;margin-top:32rpx}.showcase-actions{display:flex;flex-wrap:wrap;gap:16rpx;margin-top:18rpx}.showcase-actions button{font-size:14px;min-height:44px;margin:0}@media(max-width:350px){.showcase-card{grid-template-columns:140rpx minmax(0,1fr)}.showcase-cover{width:140rpx}.showcase-card-body{padding:22rpx 18rpx}.showcase-card-title{font-size:18px}}
</style>
