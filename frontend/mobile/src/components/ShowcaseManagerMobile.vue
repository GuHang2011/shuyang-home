<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { api, downloadMedia } from '../platform';
import type { Row } from '../../../shared/domain';
import { type ShowcaseKind, showcaseLabels, showcaseStates, useShowcaseManager } from '../../../shared/useShowcases';
import PhotoFieldMobile from './PhotoFieldMobile.vue';

const props = defineProps<{ kind: ShowcaseKind; user: Row | null }>();
const emit = defineEmits<{ (event: 'browse'): void }>();
const labels = computed(() => showcaseLabels(props.kind));
const { allowed, rows, form, withdrawing, error, message, busy, loading, uploading, load, edit, cancel, save, withdraw } = useShowcaseManager(() => props.kind, () => props.user, api);
const photos = ref<Row[]>([]), previousCover = ref(''), previewBusy = ref(false);
let previewVersion = 0, previewPath = '';
function top() { uni.pageScrollTo({ scrollTop: 0, duration: 0 }); }
function editRow(row?: Row) { edit(row);if (form.value) top(); }
function requestWithdraw(row: Row) { if (busy.value || uploading.value) return;withdrawing.value = row;top(); }
async function saveAndReveal(status: 'draft' | 'published') { await save(status);top(); }
async function withdrawAndReveal() { await withdraw();top(); }
function clearPreview() {
  ++previewVersion;previewBusy.value = false;
  if (previewPath) uni.closePreviewImage({});
  // #ifdef H5
  if (previewPath.startsWith('blob:')) URL.revokeObjectURL(previewPath);
  // #endif
  previewPath = '';
}
watch(form, value => { photos.value = [];previousCover.value = value?.coverId || '';uploading.value = false;clearPreview(); });
onUnmounted(clearPreview);
function coverChanged(value: Row[]) { photos.value = value;if (form.value) form.value.coverId = value[0]?.id || previousCover.value; }
function removeCover() { if (!form.value || busy.value || uploading.value) return;previousCover.value = '';form.value.coverId = '';photos.value = [];clearPreview(); }
function consent(event: any) { if (form.value && !busy.value && !uploading.value) form.value.consent = Array.isArray(event.detail.value) && event.detail.value.includes('consent'); }
async function previewCover() {
  if (!form.value?.coverId || previewBusy.value) return;
  const id = form.value.coverId, version = ++previewVersion;previewBusy.value = true;
  try {
    const path = await downloadMedia(id);
    if (version !== previewVersion || form.value?.coverId !== id) {
      // #ifdef H5
      if (path.startsWith('blob:')) URL.revokeObjectURL(path);
      // #endif
      return;
    }
    // #ifdef H5
    if (previewPath.startsWith('blob:')) URL.revokeObjectURL(previewPath);
    // #endif
    previewPath = path;uni.previewImage({ urls: [path], current: path });
  } catch (e) { if (version === previewVersion) error.value = (e as Error).message; }
  finally { if (version === previewVersion) previewBusy.value = false; }
}
</script>

<template>
  <view class="showcase-manager-mobile">
    <view class="title">{{ labels.name }}管理</view>
    <view v-if="!allowed" class="empty">仅管理员可以编辑和发布介绍。</view>
    <template v-else>
      <view class="intro">整理资料、核实内容与展示授权后，再公开发布。</view>
      <view class="showcase-actions"><button class="primary" :disabled="busy || uploading" @click="editRow()">新增{{ kind === 'business' ? '企业介绍' : '人物介绍' }}</button><button class="outline" :disabled="busy || uploading || loading" @click="load">刷新列表</button><button class="text-button" :disabled="busy || uploading" @click="emit('browse')">查看公开栏目</button></view>
      <view v-if="error" class="error" role="alert">{{ error }}</view><view v-if="message" class="notice-line" role="status">{{ message }}</view>
      <view v-if="withdrawing" class="panel showcase-withdraw"><view>确认撤下“{{ withdrawing.name || '未命名介绍' }}”？公开栏目将不再展示这篇介绍及封面。</view><view class="showcase-actions"><button class="primary" :disabled="busy || uploading" @click="withdrawAndReveal">确认撤下</button><button class="outline" :disabled="busy || uploading" @click="cancel">取消</button></view></view>
      <view v-if="form" class="showcase-editor panel">
        <view class="section-title">{{ form.id ? '编辑介绍' : '新建介绍' }}</view>
        <view class="safe-note">带 * 的项目是发布必填；资料未齐可先保存草稿。</view>
        <view class="field"><label for="showcase-name" class="field-label">{{ labels.person }} *</label><input id="showcase-name" v-model="form.name" :disabled="busy || uploading" maxlength="50" placeholder="填写真实姓名"/></view>
        <view class="field"><label for="showcase-title" class="field-label">职务／专业头衔 *</label><input id="showcase-title" v-model="form.title" :disabled="busy || uploading" maxlength="100" placeholder="填写可核实的职务或专业方向"/></view>
        <view class="field"><label for="showcase-organization" class="field-label">{{ labels.organization }}{{ kind === 'business' ? ' *' : '' }}</label><input id="showcase-organization" v-model="form.organization" :disabled="busy || uploading" maxlength="150" :placeholder="'填写' + labels.organization"/></view>
        <view class="showcase-field-grid"><view class="field"><label for="showcase-industry" class="field-label">行业 *</label><input id="showcase-industry" v-model="form.industry" :disabled="busy || uploading" maxlength="50" placeholder="例如：教育、制造业"/></view><view class="field"><label for="showcase-city" class="field-label">所在城市 *</label><input id="showcase-city" v-model="form.city" :disabled="busy || uploading" maxlength="60" placeholder="例如：苏州"/></view></view>
        <view class="field"><label for="showcase-hometown" class="field-label">家乡乡镇</label><input id="showcase-hometown" v-model="form.hometown" :disabled="busy || uploading" maxlength="80" placeholder="填写沭阳家乡乡镇（选填）"/></view>
        <view class="field"><label for="showcase-summary" class="field-label">简短介绍 *（至少10字）</label><textarea id="showcase-summary" v-model="form.summary" :disabled="busy || uploading" maxlength="300" placeholder="用于列表展示，概括人物或企业特点"/></view>
        <view class="field"><label for="showcase-content" class="field-label">{{ kind === 'business' ? '创业与企业介绍' : '人物经历' }} *（至少20字）</label><textarea id="showcase-content" v-model="form.content" class="showcase-long-text" :disabled="busy || uploading" maxlength="10000" :placeholder="kind === 'business' ? '介绍创业经历、企业情况与发展历程' : '介绍专业经历、工作方向与家乡联系'"/></view>
        <view class="field"><label for="showcase-achievements" class="field-label">代表成果</label><textarea id="showcase-achievements" v-model="form.achievements" :disabled="busy || uploading" maxlength="3000" placeholder="填写可核实的项目、作品或成果（选填）"/></view>
        <view v-if="kind === 'business'" class="field"><label for="showcase-services" class="field-label">企业业务</label><textarea id="showcase-services" v-model="form.services" :disabled="busy || uploading" maxlength="3000" placeholder="主营产品、服务范围与合作方向（选填）"/></view>
        <view class="field"><label for="showcase-website" class="field-label">官方网站</label><input id="showcase-website" v-model="form.website" :disabled="busy || uploading" maxlength="500" placeholder="https://…（选填）"/></view>
        <view class="field"><label for="showcase-contact" class="field-label">公开联系信息</label><textarea id="showcase-contact" v-model="form.contact" :disabled="busy || uploading" maxlength="200" placeholder="仅填写获准向所有访问者公开的商务联系方式（选填）"/></view>
        <view class="field"><label for="showcase-source" class="field-label">资料来源 *</label><textarea id="showcase-source" v-model="form.source" :disabled="busy || uploading" maxlength="500" placeholder="例如：本人确认的介绍、企业官网、公开报道出处"/></view>
        <view v-if="form.coverId" class="showcase-cover-tools"><text>已设置封面照片</text><view class="showcase-actions"><button class="outline" :disabled="previewBusy || uploading" @click="previewCover">{{ previewBusy ? '正在加载…' : '预览封面' }}</button><button class="text-button" :disabled="busy || uploading" @click="removeCover">移除封面</button></view></view>
        <PhotoFieldMobile :key="form.id || form.requestId" :model-value="photos" :user-id="user?.id" scope="showcase" :max="1" :disabled="busy" @update:model-value="coverChanged" @busy="uploading = $event"/>
        <view class="safe-note">选择新照片将替换封面。草稿照片仅管理员可查看。</view>
        <checkbox-group class="showcase-consent" @change="consent"><label><checkbox value="consent" :checked="form.consent === true" :disabled="busy || uploading"/><text>已核实以上介绍，并取得人物、企业、照片及联系信息的公开展示授权。</text></label></checkbox-group>
        <view class="showcase-actions"><button class="primary" :disabled="busy || uploading" @click="saveAndReveal('published')">{{ busy ? '保存中…' : '审核并发布' }}</button><button class="outline" :disabled="busy || uploading" @click="saveAndReveal('draft')">保存草稿</button><button class="text-button" :disabled="busy || uploading" @click="cancel">取消编辑</button></view>
      </view>
      <view v-if="loading" class="safe-note" role="status">正在加载介绍…</view><view v-else-if="!rows.length && !error" class="empty">还没有介绍，可先新增并保存草稿。</view>
      <view v-for="row in rows" :key="row.id" class="panel showcase-record"><text class="tag">{{ showcaseStates[row.status] }}</text><view class="card-title">{{ kind === 'business' ? row.organization || row.name || '未命名企业介绍' : row.name || '未命名人物介绍' }}</view><view class="meta">{{ [row.name, row.title, row.industry, row.city].filter(Boolean).join(' · ') }}</view><view v-if="row.summary" class="showcase-record-summary">{{ row.summary }}</view><view class="showcase-actions"><button class="outline" :disabled="busy || uploading" @click="editRow(row)">编辑</button><button v-if="row.status === 'published'" class="text-button" :disabled="busy || uploading" @click="requestWithdraw(row)">撤下</button></view></view>
    </template>
  </view>
</template>

<style scoped>
.showcase-manager-mobile{--showcase-ink:var(--skin-text,#263f50);--showcase-muted:var(--skin-muted,#657175);--showcase-paper:var(--skin-surface,#fffdf8);--showcase-line:var(--skin-border,#dddccf);color:var(--showcase-ink)}.showcase-actions{display:flex;flex-wrap:wrap;gap:16rpx;margin:24rpx 0}.showcase-actions button{font-size:14px;min-height:44px;margin:0}.showcase-editor .field{margin:28rpx 0}.showcase-editor label.field-label{display:block;font-size:14px;line-height:1.6;margin-bottom:14rpx;color:var(--showcase-ink)}.showcase-editor input,.showcase-editor textarea{box-sizing:border-box;width:100%;max-width:100%;min-height:44px;padding:18rpx 20rpx;border:1px solid var(--showcase-line);border-radius:12rpx;background:var(--showcase-paper);color:var(--showcase-ink);font-size:16px;line-height:1.7}.showcase-editor textarea{height:210rpx}.showcase-editor .showcase-long-text{height:360rpx}.showcase-field-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20rpx}.showcase-field-grid .field{min-width:0;margin-top:0;margin-bottom:0}.showcase-consent{margin:28rpx 0}.showcase-consent label{display:flex;align-items:flex-start;gap:14rpx;font-size:14px;line-height:1.8;min-height:44px}.showcase-consent checkbox{flex-shrink:0}.showcase-cover-tools{padding:20rpx;border:1px solid var(--showcase-line);border-radius:12rpx;font-size:14px}.showcase-cover-tools .showcase-actions{margin-bottom:0}.showcase-record .card-title{margin:18rpx 0 8rpx;overflow-wrap:anywhere}.showcase-record-summary{font-size:14px;line-height:1.8;color:var(--showcase-muted);margin-top:18rpx;white-space:pre-wrap;overflow-wrap:anywhere}.showcase-record .showcase-actions{margin-bottom:0}.showcase-withdraw{font-size:15px;line-height:1.8;overflow-wrap:anywhere}
</style>
