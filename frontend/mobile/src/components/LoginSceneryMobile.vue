<script setup lang="ts">
import { computed, ref } from 'vue';
import { loginScenes, useLoginScenery } from '../../../shared/useLoginScenery';

const props = defineProps<{ username: string; password: string; active: boolean; busy: boolean; error: string }>();
const emit = defineEmits<{
  (event: 'update:username' | 'update:password', value: string): void;
  (event: 'submit' | 'apply' | 'back' | 'home' | 'help'): void;
}>();
const username = computed({ get: () => props.username, set: value => emit('update:username', value) });
const password = computed({ get: () => props.password, set: value => emit('update:password', value) });
const focusPassword = ref(false);
const { index, paused, select, togglePause, loaded, failed } = useLoginScenery(() => props.active);
</script>

<template>
  <view class="login-scenery" :class="{ 'is-paused': paused || !active }">
    <view class="scenery-backdrop" aria-hidden="true">
      <image v-for="(scene, number) in loginScenes" :key="scene.id" mode="aspectFill"
        :src="scene.src" :style="{ '--scene-position': scene.position }"
        :class="['scenery-photo', { 'is-current': index === number }]"
        @load="loaded(number)" @error="failed(number)" />
      <view class="scenery-shade" />
    </view>

    <view class="login-layout">
      <view class="login-top">
        <button class="login-brand" role="button" aria-label="沭阳之家首页" :disabled="busy" @click="emit('home')">
          <image class="login-logo" src="/static/logo.png" mode="aspectFit" aria-hidden="true"/>
          <text>沭阳之家</text>
        </button>
        <button class="login-close" role="button" aria-label="关闭登录，返回上一页" :disabled="busy" @click="emit('back')">
          <view class="login-cross" aria-hidden="true"/>
        </button>
      </view>

      <view class="login-sheet">
        <view class="login-title" role="heading" aria-level="1">会员登录</view>
        <view class="login-field">
          <label for="member-username" class="login-label">手机号或管理员账号</label>
          <input id="member-username" v-model="username" class="login-input" aria-label="手机号或管理员账号"
            type="text" maxlength="80" autocomplete="username" placeholder="请输入账号"
            :cursor-spacing="20" confirm-type="next" @confirm="focusPassword = true"/>
        </view>
        <view class="login-field">
          <label for="member-password" class="login-label">密码</label>
          <input id="member-password" v-model="password" class="login-input" aria-label="密码"
            password maxlength="128" autocomplete="current-password" placeholder="请输入密码"
            :focus="focusPassword" :cursor-spacing="76" confirm-type="done" @blur="focusPassword = false" @confirm="emit('submit')"/>
        </view>
        <view v-if="error" class="login-error" role="alert">{{ error }}</view>
        <button class="login-submit" role="button" :disabled="busy" @click="emit('submit')">{{ busy ? '正在登录…' : '登录' }}</button>
        <view class="login-links">
          <button class="login-link" role="button" :disabled="busy" @click="emit('apply')">申请入会</button>
          <button class="login-link login-help" role="button" aria-label="忘记密码，联系平台 13862597517" @click="emit('help')">忘记密码？</button>
        </view>
      </view>

      <view class="scene-footer" aria-label="沭阳风景">
        <view v-if="loginScenes[index]" class="scene-caption">
          <view class="scene-rule" aria-hidden="true"/><view class="scene-caption-copy"><text>{{ loginScenes[index].title }}</text><text class="scene-credit">摄影：{{ loginScenes[index].creator }} · Wikimedia Commons · CC BY-SA 3.0</text></view>
        </view>
        <view v-if="loginScenes.length > 1" class="scene-control">
          <button v-for="(scene, number) in loginScenes" :key="scene.id" role="button"
            :aria-label="'切换到' + scene.title" :aria-pressed="number === index"
            class="scene-select" @click="select(number)">
            <view :class="['scene-dot', { 'is-selected': number === index }]" aria-hidden="true"/>
          </button>
          <button class="scene-toggle" role="button" :aria-label="paused ? '播放风景轮播' : '暂停风景轮播'" @click="togglePause">
            <view :class="paused ? 'scene-play' : 'scene-pause'" aria-hidden="true"/>
          </button>
        </view>
      </view>
    </view>
  </view>
</template>

<style scoped>
.login-scenery {
  position: relative;
  isolation: isolate;
  min-height: 100vh;
  color: #fffdf7;
  background: #283f47;
  font-family: "PingFang SC", "Microsoft YaHei", sans-serif;
}
.scenery-backdrop, .scenery-photo, .scenery-shade {
  position: absolute; inset: 0; width: 100%; height: 100%;
}
.scenery-backdrop { overflow: hidden; pointer-events: none; }
.scenery-photo {
  opacity: 0;
  transition: opacity 850ms ease;
  object-position: var(--scene-position, center);
}
.scenery-photo :deep(div) { background-position: var(--scene-position, center) !important; }
.scenery-photo.is-current { opacity: 1; animation: approach 8s ease-out both; }
.is-paused .scenery-photo.is-current { animation-play-state: paused; }
.scenery-shade { background: linear-gradient(180deg, rgba(16,31,36,.58), rgba(16,31,36,.04) 27%, rgba(17,31,30,.02) 49%, rgba(16,31,36,.82) 100%); }
.login-layout {
  position: relative;
  box-sizing: border-box; width: 100%; min-height: 100vh; margin: auto; max-width: 560px;
  display: flex; flex-direction: column; align-items: stretch;
  padding: 16px 18px 7px;
  padding-bottom: calc(7px + env(safe-area-inset-bottom));
}
.login-top, .login-brand, .login-links, .scene-footer, .scene-caption, .scene-control { display: flex; align-items: center; }
.login-top { justify-content: space-between; margin-bottom: 44px; }
.login-scenery button { margin: 0; box-sizing: border-box; }
.login-brand, .login-close, .login-link, .scene-select, .scene-toggle { padding: 0; background: transparent; border: 0; color: inherit; line-height: 1.4; }
.login-scenery button::after { border: 0; }
.login-brand { min-height: 44px; gap: 10px; color: #fffdf7; font-size: 20px; font-weight: 650; letter-spacing: .08em; text-shadow: 0 1px 6px #203635; }
.login-logo { width: 36px; height: 36px; padding: 3px; border-radius: 50%; background: #fffaf0; }
.login-close { width: 44px; height: 44px; display: grid; place-items: center; border-radius: 50%; background: #1b2e366b; border: 1px solid #fff7e95c; }
.login-cross { width: 16px; height: 16px; position: relative; }
.login-cross::before, .login-cross::after { content: ""; background: #fff; width: 18px; height: 1.5px; position: absolute; top: 7px; left: -1px; transform: rotate(45deg); }
.login-cross::after { transform: rotate(-45deg); }
.login-sheet {
  margin-top: auto; padding: 23px 22px 9px;
  border-radius: 18px; background: #fffaf1; color: #1d3747;
  box-shadow: 0 10px 32px #13201d29;
}
.login-title { margin-bottom: 16px; font: 600 32px/1.25 "Songti SC", "Noto Serif CJK SC", "SimSun", serif; letter-spacing: .05em; }
.login-field + .login-field { margin-top: 12px; }
.login-label { display: block; margin-bottom: 5px; color: #35474b; font-size: 14px; line-height: 1.4; font-weight: 550; }
.login-input {
  box-sizing: border-box; width: 100%; height: 46px; min-height: 46px; padding: 0 13px;
  border: 1px solid #cabfaf; border-radius: 6px; background: #fffcf7; color: #162f41;
  font-size: 16px; line-height: 1.5;
}
.login-input:focus-within { outline: 2px solid #8f703f; outline-offset: 1px; }
.login-error { margin-top: 12px; color: #9a3423; font-size: 14px; line-height: 1.5; }
.login-scenery .login-submit {
  display: block; width: 100%; min-height: 48px; margin-top: 19px; padding: 10px;
  background: #1e3b4c; color: #fffdf7; border-radius: 7px;
  font-size: 17px; letter-spacing: .1em; font-weight: 600; line-height: 1.5;
}
.login-links { justify-content: space-between; margin-top: 4px; }
.login-link { min-height: 44px; font-size: 14px; font-weight: 550; color: #715329; }
.login-help { font-weight: 400; color: #526060; }
.scene-footer { justify-content: space-between; gap: 8px; min-height: 56px; }
.scene-caption { gap: 9px; min-width: 0; font-size: 14px; font-weight: 550; text-shadow: 0 1px 4px #18302d; line-height: 1.45; }
.scene-caption-copy { display:flex; flex-direction:column; gap:3px; min-width:0; }.scene-credit { font-size:10px; font-weight:400; opacity:.9; }
.scene-rule { width: 18px; height: 2px; flex: 0 0 18px; background: #ecd59d; }
.scene-control { margin-left: auto; }
.scene-select, .scene-toggle { display: grid; place-items: center; min-height: 44px; width: 31px; }
.scene-dot { width: 7px; height: 7px; border: 1px solid #fff; border-radius: 8px; }
.scene-dot.is-selected { width: 17px; background: #f1dba7; border-color: #f1dba7; }
.scene-toggle { width: 44px; }
.scene-pause { width: 10px; height: 12px; border-left: 3px solid #fff; border-right: 3px solid #fff; }
.scene-play { width: 0; height: 0; border-left: 10px solid #fff; border-top: 7px solid transparent; border-bottom: 7px solid transparent; }
@keyframes approach { from { transform: scale(1); } to { transform: scale(1.045); } }
@media (max-height: 620px) {
  .login-layout { padding-top: 8px; }
  .login-top { margin-bottom: 18px; }
  .login-sheet { padding-top: 17px; }
}
@media (prefers-reduced-motion: reduce) {
  .scenery-photo { transition: none; }
  .scenery-photo.is-current { animation: none; }
}
</style>
