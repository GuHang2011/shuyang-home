<script setup lang="ts">
import { loginScenes, useLoginScenery } from '../../shared/useLoginScenery';
defineProps<{ busy: boolean; error: string }>();
const emit = defineEmits<{ (event: 'close'): void }>();
const { index, paused, playing, select, togglePause, loaded, failed } = useLoginScenery(() => true);
</script>
<template>
  <section class="login-landscape" :class="{ 'is-still': !playing }" aria-label="沭阳之家会员登录">
    <div class="login-landscape-backdrop" aria-hidden="true">
      <img v-for="(scene, i) in loginScenes" :key="scene.id" :src="scene.src" alt="" :class="{ current: index === i }" :style="{ objectPosition: scene.position }" @load="loaded(i)" @error="failed(i)">
    </div>
    <div class="login-landscape-content" data-login-scenery>
      <div class="login-landscape-top"><div class="login-landscape-brand"><img src="/brand/logo.png" alt=""><span>沭阳之家</span></div><button type="button" class="login-landscape-close" :disabled="busy" aria-label="关闭弹窗" @click="emit('close')">返回浏览 <span aria-hidden="true">×</span></button></div>
      <div class="login-landscape-main"><div class="login-landscape-copy"><p>江苏 · 沭阳</p><h2>熟悉的风景，<br>家乡的你我。</h2></div><div class="login-landscape-sheet"><p class="login-landscape-eyebrow">欢迎回家</p><h2 id="dialog-title">会员登录</h2><p v-if="error" class="form-error" role="alert">{{ error }}</p><slot /></div></div>
      <div class="login-landscape-footer"><div v-if="loginScenes[index]" class="login-landscape-credit"><span>{{ loginScenes[index].title }}</span><a :href="loginScenes[index].source" target="_blank" rel="noopener noreferrer">摄影：{{ loginScenes[index].creator }} · Wikimedia Commons · CC BY-SA 3.0</a></div><div class="login-landscape-controls"><button v-for="(scene, i) in loginScenes" :key="scene.id" type="button" :aria-label="'切换到' + scene.title" :aria-pressed="index === i" @click="select(i)"><i :class="{ current: index === i }"/></button><button type="button" class="login-landscape-toggle" @click="togglePause">{{ paused ? '播放' : '暂停' }}</button></div></div>
    </div>
  </section>
</template>
<style>
dialog.modal.element-dialog.login-dialog{position:fixed;inset:0;width:100%;max-width:none;height:100%;height:100dvh;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:#203b41;overflow:auto}
dialog.login-dialog>.modal-inner{padding:0;max-width:none;min-height:100%;background:transparent}
dialog.login-dialog .login-landscape{position:relative;isolation:isolate;min-height:100vh;min-height:100dvh;color:#fffaf1;background:#203b41}
.login-landscape-backdrop{position:absolute;inset:0;overflow:hidden;z-index:0;background:#203b41}
.login-landscape-backdrop img{position:absolute;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity 1.2s ease}
.skin-surface .login-landscape-content[data-login-scenery] h2,.skin-surface .login-landscape-content[data-login-scenery] p,.skin-surface .login-landscape-content[data-login-scenery] span{color:#fffaf1!important}
.login-landscape-backdrop img.current{opacity:1;animation:login-pan 8s ease-out both}
.login-landscape-backdrop::after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#11293080,#142c3420 58%,#11293060),linear-gradient(0deg,#102d3bc9,transparent 40%,#102d3b45)}
.login-landscape.is-still img.current{animation-play-state:paused}
.login-landscape-content{position:relative;z-index:1;max-width:1600px;min-height:100vh;min-height:100dvh;margin:auto;padding:30px clamp(24px,5vw,90px);display:flex;flex-direction:column;box-sizing:border-box}
.login-landscape-top,.login-landscape-brand,.login-landscape-footer,.login-landscape-controls{display:flex;align-items:center;justify-content:space-between;gap:14px}
.login-landscape-brand{font-size:25px;font-weight:650;letter-spacing:.12em}.login-landscape-brand img{width:44px;height:44px;object-fit:contain;border-radius:50%;padding:3px;background:#fffaf1}
.login-landscape .login-landscape-close{background:#16333c55;border:1px solid #ffffff60;color:#fffaf1;border-radius:8px;padding:10px 16px;min-height:44px;font-size:14px}.login-landscape-close span{font-size:24px;margin-left:12px}
.login-landscape-main{flex:1;display:grid;grid-template-columns:1fr 420px;align-items:center;gap:60px;padding:48px 0}
dialog.login-dialog .login-landscape-copy p{color:#fff6e7;font-size:16px;letter-spacing:.18em;margin-bottom:18px}dialog.login-dialog .login-landscape-copy h2{font:500 clamp(32px,3.7vw,60px)/1.55 'Songti SC','SimSun',serif;color:#fffaf1;letter-spacing:.06em;text-shadow:0 2px 20px #09293270}
.login-landscape-sheet{border-radius:14px;background:#fffaf2;color:#203a48;padding:32px 34px;box-shadow:0 16px 64px #0c283c33}
.login-landscape-sheet>.login-landscape-eyebrow{color:#806339;margin:0 0 8px;font-size:14px;letter-spacing:.12em}.login-landscape-sheet>h2{color:#203a48;font-size:30px;font-weight:650;margin:0 0 26px}
dialog.login-dialog .login-form{background:transparent;padding:0;color:#203a48}dialog.login-dialog .login-brand{display:none}
dialog.login-dialog .el-form-item__label{color:#334c59;font-size:15px}dialog.login-dialog .el-input__wrapper{background:#fffdf9;box-shadow:0 0 0 1px #d3c9b8 inset}dialog.login-dialog .el-input__inner{color:#203a48;font-size:16px}dialog.login-dialog .account-submit{background:#203f51;border-color:#203f51;color:#fff;width:100%;min-height:48px}
dialog.login-dialog .login-help{color:#5f6d70;font-size:13px}dialog.login-dialog .login-help a,dialog.login-dialog .el-button.is-link{color:#75582e}
.login-landscape-footer{color:#fff8e8;font-size:14px;min-height:44px;text-shadow:0 1px 4px #132b39}.login-landscape-credit{display:grid;gap:3px}.login-landscape-credit>a{font-size:11px;color:#fff8e8;text-decoration:underline;text-underline-offset:2px}.login-landscape-controls{gap:2px}.login-landscape-controls button{background:transparent;border:0;color:#fff8e8;min-width:36px;min-height:44px;padding:8px}.login-landscape-controls i{display:block;width:7px;height:7px;border:1px solid #fff;border-radius:8px}.login-landscape-controls i.current{width:20px;background:#edd29a;border-color:#edd29a}.login-landscape-controls .login-landscape-toggle{min-width:50px;font-size:13px}
.login-landscape button:focus-visible{outline:2px solid #edce96;outline-offset:3px}
@keyframes login-pan{from{transform:scale(1)}to{transform:scale(1.045)}}
@media(max-width:760px){.login-landscape-content{padding:18px 20px 12px;padding-bottom:calc(12px + env(safe-area-inset-bottom))}.login-landscape-main{display:flex;flex-direction:column;align-items:stretch;justify-content:flex-end;padding:40px 0 16px;gap:22px}.login-landscape-copy{display:none}.login-landscape-sheet{width:100%;max-width:420px;align-self:center;padding:26px 24px}.login-landscape-brand{font-size:20px}.login-landscape-brand img{width:36px;height:36px}.login-landscape-footer{max-width:420px;width:100%;align-self:center;font-size:12px}.login-landscape-sheet>h2{font-size:28px;margin-bottom:22px}}
@media(prefers-reduced-motion:reduce){.login-landscape-backdrop img{transition:none}.login-landscape-backdrop img.current{animation:none}}
</style>
