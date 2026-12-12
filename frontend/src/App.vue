<script setup lang="ts">
import AiAssistant from './components/AiAssistant.vue';
import MemberCardQr from './components/MemberCardQr.vue';
import AppearancePicker from './components/AppearancePicker.vue';
import { useWebAppearance } from './useWebAppearance';
const appearance = useWebAppearance();
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import GalleryHub from './components/GalleryHub.vue';
import ShowcaseHub from './components/ShowcaseHub.vue';
import ShowcaseManager from './components/ShowcaseManager.vue';
import WorkHub from './components/WorkHub.vue';
import BroadcastBanner from './components/BroadcastBanner.vue';
import BroadcastManager from './components/BroadcastManager.vue';
import { useBroadcastFeed } from '../shared/useBroadcasts';
import AddressBook from './components/AddressBook.vue';
import DisplayHub from './components/DisplayHub.vue';
import AppearancePanel from './components/AppearancePanel.vue';
import RailwayCelebration from './components/RailwayCelebration.vue';
import LifeHub from './components/LifeHub.vue';
import { useWorkSummary, useHelpDiscovery, helpProgress } from '../shared/useWorkCenter';
import AccountForm from './components/AccountForm.vue';
import LoginScenery from './components/LoginScenery.vue';
import AdminNavigation from './components/AdminNavigation.vue';
import MemberManagement from './components/MemberManagement.vue';
import BusinessFilesHub from './components/BusinessFilesHub.vue';
import ShopHub from './components/ShopHub.vue';
import CheckinHub from './components/CheckinHub.vue';
import Icon from './components/Icon.vue';
import ForumHub from './components/ForumHub.vue';
import CommunityHub from './components/CommunityHub.vue';
import ChatHub from './components/ChatHub.vue';
import HomeLanding from './components/HomeLanding.vue';
import RailwayHub from './components/RailwayHub.vue';
import { useRequestScope } from '../shared/useRequestScope';
import { useEventDiscovery } from '../shared/useEventDiscovery';
import { useChatUnread } from '../shared/useChat';
import SupportHub from './components/SupportHub.vue';
import EngagementHub from './components/EngagementHub.vue';
import AdPlacements from './components/AdPlacements.vue';
import { forumEnabled } from '../shared/features';
import { api, getToken, setToken } from './api';
import { type Row, eventCategories, postCategories, forumCategories, statusNames, roleNames, formatTime, localDateInput, fromLocalInput, newProfile, privacy, agreement } from '../shared/domain';

const checkinTarget = ref<Row | null>(null);
function beginCheckin(row: Row) { checkinTarget.value = row;close();go('checkin'); }
const proposalRevision = ref(0);
const chatTarget = ref<Row | null>(null);
const contactTarget = ref<Row | null>(null);
function chatMember(member: Row) { chatTarget.value = member;go('chat'); }
function contactMember(member: Row) { contactTarget.value = member;go('contacts'); }
const page = ref('home'), user = ref<Row | null>(null), stats = ref<Row>({}), events = ref<Row[]>([]), posts = ref<Row[]>([]), notices = ref<Row[]>([]), members = ref<Row[]>([]), signups = ref<Row[]>([]), ownPosts = ref<Row[]>([]);
const adminMembers = ref<Row[]>([]), adminPosts = ref<Row[]>([]), logs = ref<Row[]>([]), participants = ref<Row[]>([]);
const loading = ref(false), busy = ref(false), error = ref(''), message = ref(''), filter = ref('全部'), search = ref(''), adminTab = ref('overview');
const modal = ref(''), form = ref<Row>({}), selected = ref<Row>({}), dialog = ref<HTMLDialogElement | null>(null), beforeModal = ref<HTMLElement | null>(null);
const staff = computed(() => !!user.value && ['superadmin', 'admin', 'organizer'].includes(user.value.role));
const { unread } = useChatUnread(() => user.value, api);
const { current: broadcast, visible: broadcasts, error: broadcastError, loading: broadcastLoading, refresh: refreshBroadcasts, dismiss: dismissBroadcast, next: nextBroadcast } = useBroadcastFeed(() => user.value, api);
const { summary: workSummary, summaryError, refreshSummary } = useWorkSummary(() => user.value, api);
const lifeTarget = ref<Row | null>(null);
const workTarget = ref<Row | null>(null), forumWorkTarget = ref<Row | null>(null);
const canWorkManage = computed(() => user.value?.status === 'approved' && ['superadmin','admin','organizer','moderator'].includes(user.value.role));
async function workChanged() { await Promise.all([refreshSummary(), refresh()]); }
function showTask(row: Row) { workTarget.value = { kind: 'post', id: row.id };close();void go('tasks'); }
function workNavigate(row: Row) { if (row.navigate === 'life') { lifeTarget.value = { ...row };void go('life'); } else if (row.navigate === 'profile') editProfile();else if (row.navigate === 'checkin') beginCheckin(row.event);else if (row.navigate === 'forum') { forumWorkTarget.value = row;void go('forum'); } }

const approved = computed(() => user.value?.status === 'approved');
const nav = computed(() => [
  { id: 'home', label: '乡情首页', icon: 'home', group: '社区交流' },
  { id: 'railway', label: '一凡说高铁', icon: 'train', group: '社区交流' },
  { id: 'events', label: '乡情活动', icon: 'calendar', group: '社区交流' },
  { id: 'talent', label: '沭阳英才', icon: 'people', group: '乡贤与沭商' },
  { id: 'business', label: '沭商汇', icon: 'grid', group: '乡贤与沭商' },
  { id: 'gallery', label: '相聚相册', icon: 'book', group: '社区交流' },
  { id: 'checkin', label: '签到与扫一扫', icon: 'pin', group: '社区交流' },
  { id: 'assistant', label: 'AI 助手', icon: 'chat', group: '社区交流' },
  { id: 'chat', label: '家里聊聊', icon: 'chat', group: '社区交流' },
  { id: 'addressbook', label: '乡友通讯录', icon: 'people', group: '社区交流' },
  { id: 'display', label: '乡情大屏', icon: 'grid', group: '社区交流' },
  { id: 'directory', label: '老乡名录', icon: 'people', group: '社区交流' },
  { id: 'life', label: '生活服务', icon: 'heart', group: '生活服务' },
  { id: 'community', label: '互助广场', icon: 'heart', group: '生活服务' },
  { id: 'shop', label: '家乡特产', icon: 'grid', group: '生活服务' },
  { id: 'resources', label: '资源互换', icon: 'grid', group: '生活服务' },
  { id: 'crowdfunding', label: '爱心众筹', icon: 'heart', group: '生活服务' },
  { id: 'polls', label: '会员投票', icon: 'check', group: '生活服务' },
  { id: 'contacts', label: '联系方式交换', icon: 'people', group: '社区事务' },
  { id: 'ads', label: '合作广告', icon: 'bell', group: '社区事务' },
  { id: 'notices', label: '家乡与公告', icon: 'book', group: '社区事务' },
  { id: 'appearance', label: '界面主题', icon: 'grid', group: '社区事务' },
  { id: 'about', label: '关于我们', icon: 'pin', group: '社区事务' },
  ...(forumEnabled ? [{ id: 'forum', label: '老乡论坛', icon: 'book', group: '社区事务' }] : []),
  ...(staff.value ? [{ id: 'admin', label: '管理工作台', icon: 'grid', group: '平台管理' }] : [])
]);
const titles: Record<string, string> = { talent: '沭阳英才', business: '沭商汇', assistant: 'AI 助手', addressbook: '乡友通讯录', display: '乡情大屏', appearance: '界面主题', life: '生活服务', tasks: '我的事项', notifications: '业务通知', queue: '管理待办总览', gallery: '相聚相册', shop: '家乡特产', checkin: '到场签到与扫一扫', chat: '家里聊聊', crowdfunding: '爱心众筹', contacts: '联系方式交换', ads: '合作广告', polls: '会员投票', forum: '老乡论坛', resources: '资源互换', home: '乡情首页', events: '乡情活动', community: '互助广场', directory: '老乡名录', notices: '家乡公告', about: '关于沭阳之家', account: '会员中心', admin: '平台管理工作台' };
const { eventView, eventViews, filteredEvents, upcoming, eventState, canCancelSignup, signupLabel, canSignup, refreshClock } = useEventDiscovery(() => events.value, () => filter.value, () => search.value);
watch(events, rows => {
  if (modal.value !== 'eventDetail') return;
  const row = rows.find(item => item.id === form.value.id);
  if (row) {
    form.value = { ...row };
    selected.value = row;
    return;
  }
  ++screenGeneration;
  dialog.value?.close();
  modal.value = '';
  selected.value = {};
  form.value = {};
  if (user.value) notify('该活动已撤下，请查看其他活动');
}, { flush: 'sync' });
const { rows: filteredPosts, progress: helpFilter, district: helpDistrict } = useHelpDiscovery(() => posts.value, () => filter.value, () => search.value);
const filteredMembers = computed(() => members.value.filter(m => [m.name, m.hometown, m.district, m.industry].join(' ').includes(search.value)));
const memberQuery = ref(''), memberStatus = ref('全部');
const filteredAdminMembers = computed(() => {
  const query = memberQuery.value.trim().toLocaleLowerCase();
  return adminMembers.value.filter(m => (memberStatus.value === '全部' || (memberStatus.value === 'disabled' ? !m.enabled : m.status === memberStatus.value)) && [m.name, m.phone, m.memberNo, m.hometown, m.district, m.industry].join(' ').toLocaleLowerCase().includes(query));
});
const pendingCount = computed(() => summaryError.value ? null : workSummary.value?.pending ?? null);
const hours = computed(() => signups.value.reduce((sum, s) => sum + Number(s.hours || 0), 0));
const dialogTitle = computed(() => ({ memberDetail: '会员资料', login: '欢迎回家', register: '成为沭阳之家的一员', profile: '完善我的资料', password: '修改登录密码', event: form.value.id ? '编辑活动' : '发布活动', eventDetail: '活动详情', post: '发布互助信息', postDetail: '互助详情', notice: form.value.id ? '编辑公告' : '发布公告', noticeDetail: '消息详情', participants: '报名与签到', reviewMember: '审核入会申请', reviewPost: '审核互助信息', access: '账号权限', reset: '重置账号密码', privacy: '隐私说明与参与约定', confirm: '请确认操作' }[modal.value] || '沭阳之家'));
let toastTimer: ReturnType<typeof setTimeout>;
let refreshGeneration = 0;
const scope = useRequestScope();
let screenGeneration = 0, disposed = false;
function notify(text: string) { message.value = text; clearTimeout(toastTimer); toastTimer = setTimeout(() => message.value = '', 4500); }
function fail(e: unknown) { error.value = e instanceof Error ? e.message : '操作未完成，请重试'; }
async function open(kind: string, data: Row = {}) { const current = scope.capture(), version = ++screenGeneration; beforeModal.value = document.activeElement as HTMLElement; error.value = ''; form.value = { ...data }; modal.value = kind; await nextTick();if (!current() || version !== screenGeneration) return; if (!dialog.value?.open) dialog.value?.showModal(); }
function close() { if (busy.value) return;++screenGeneration; dialog.value?.close(); modal.value = ''; error.value = ''; beforeModal.value?.focus(); }
function expired() { workTarget.value = null;forumWorkTarget.value = null;lifeTarget.value = null; scope.invalidate();++screenGeneration;busy.value = false; ++refreshGeneration; loading.value = false; user.value = null; contactTarget.value = null; chatTarget.value = null; members.value = []; signups.value = []; ownPosts.value = []; adminMembers.value = []; adminPosts.value = []; logs.value = []; events.value = []; posts.value = []; notices.value = []; participants.value = []; selected.value = {}; form.value = {}; dialog.value?.close(); modal.value = ''; }
async function refresh() {
  const generation = ++refreshGeneration;
  const current = () => generation === refreshGeneration;
  loading.value = true;error.value = '';
  try {
    if (user.value) { const me = await api('/auth/me'); if (!current()) return; user.value = me; if (me.mustChangePassword) { await open('password', { oldPassword: '', newPassword: '' }); return; } }
    const data = await Promise.all([api('/home'), api('/events'), api('/posts'), api('/notices')]);
    if (!current()) return;
    [stats.value, events.value, posts.value, notices.value] = data;
    if (user.value && !user.value.mustChangePassword) {
      const personal = await Promise.all([api('/my/signups'), api('/my/posts')]); if (!current()) return; [signups.value, ownPosts.value] = personal;
      if (page.value === 'directory' && approved.value) { const rows = await api('/members'); if (!current()) return; members.value = rows; }
      if (staff.value) { const rows = await Promise.all([api('/admin/members'), api('/admin/posts')]); if (!current()) return; [adminMembers.value, adminPosts.value] = rows; }
      if (page.value === 'admin' && ['superadmin', 'admin'].includes(user.value?.role || '')) { const rows = await api('/admin/audit'); if (!current()) return; logs.value = rows; }
    }
  } catch (e) { if (current()) fail(e); } finally { if (current()) loading.value = false; }
}
async function go(id: string, record = true) { if (id !== 'tasks') workTarget.value = null;if (id !== 'forum') forumWorkTarget.value = null;helpFilter.value = 'active';helpDistrict.value = ''; ++screenGeneration; if (id !== 'checkin') checkinTarget.value = null; if (id !== 'chat') chatTarget.value = null; if (id !== 'contacts') contactTarget.value = null; page.value = id;if (record && location.hash !== '#' + id) history.pushState(null, '', '#' + id); filter.value = '全部'; search.value = ''; eventView.value = 'all'; error.value = ''; window.scrollTo({ top: 0 }); if (user.value?.mustChangePassword) return open('password', { oldPassword: '', newPassword: '' }); await refresh(); }
function searchHomeEvents(query:string) { void go('events');search.value=query; }

function join() { user.value ? go('account') : open('register', newProfile()); }
function needMember() { if (!user.value) { open('login', { username: '', password: '' }); return false; } if (!approved.value) { notify('请先等待入会审核通过，可在“我的”查看进度'); go('account'); return false; } return true; }
async function act(action: () => Promise<unknown>, success: string, shouldClose = true) {
  if (busy.value) return;const current = scope.capture(), screenVersion = screenGeneration;++refreshGeneration;loading.value = false;busy.value = true;error.value = '';
  try { await action();if (!current()) return;busy.value = false;if (shouldClose && screenVersion === screenGeneration) close();notify(success);await refresh(); }
  catch (e) { if (current() && screenVersion === screenGeneration) fail(e); }finally { if (current()) busy.value = false; }
}
async function loginOrRegister() { const current = scope.capture();await act(async () => { const result = await api('/auth/' + (modal.value === 'register' ? 'register' : 'login'), 'POST', form.value);if (!current()) return;setToken(result.token);user.value = result.user; }, modal.value === 'register' ? '入会申请已提交，请等待志愿团队审核' : '登录成功');if (current() && user.value?.mustChangePassword) open('password', { oldPassword: '', newPassword: '' }); }
async function logout() { const current = scope.capture();await act(async () => { await api('/auth/logout', 'POST');if (!current()) return;setToken('');expired();page.value = 'home';history.replaceState(null, '', '#home');notify('已安全退出');await refresh(); }, '已安全退出'); }
async function saveProfile() { const current = scope.capture();await act(async () => { const result = await api('/profile', 'PUT', { ...form.value, resubmit: user.value?.status === 'rejected' });if (current()) user.value = result; }, '资料已保存'); }
async function changePassword() { const current = scope.capture();await act(async () => { const result = await api('/auth/password', 'POST', form.value);if (!current()) return;setToken(result.token);user.value = result.user; }, '密码已更新，其他登录会话已失效'); }
function editProfile() { open('profile', { ...newProfile(), ...user.value }); }
function editEvent(event?: Row) {
  if (!needMember()) return;
  open('event', event ? {
    ...event, originalStart: event.startsAt, originalEnd: event.endsAt,
    startsAt: localDateInput(new Date(event.startsAt)), endsAt: localDateInput(new Date(event.endsAt))
  } : { title: '', category: '乡情聚会', description: '', location: '苏州市木渎镇兵圣路200号', startsAt: '', endsAt: '', capacity: 30, status: 'published' });
}
function eventTimestamp(input: string, original?: string) {
  // The control displays minutes. Keep the stored precision when that minute was not edited.
  if (original && localDateInput(new Date(original)) === input) return original;
  return fromLocalInput(input);
}
async function saveEvent() {
  await act(() => {
    const { originalStart, originalEnd, ...draft } = form.value;
    const path = (staff.value ? '/events' : '/event-proposals') + (draft.id ? '/' + draft.id : '');
    return api(path, draft.id ? 'PUT' : 'POST', {
      ...draft, startsAt: eventTimestamp(draft.startsAt, originalStart), endsAt: eventTimestamp(draft.endsAt, originalEnd)
    });
  }, staff.value ? '活动已保存' : '发起申请已提交审核');
  proposalRevision.value++;
}
function detail(kind: string, row: Row) { selected.value = row; open(kind, row); }
function signup(event: Row) { if (!needMember()) return;refreshClock();if (!canSignup(event)) { error.value = signupLabel(event);return; }act(() => api('/events/' + event.id + '/signup', 'POST'), '报名成功，在“我的”查看参与记录'); }
async function showParticipants(event: Row) {
  const current = scope.capture();selected.value = event;participants.value = [];await open('participants');const version = screenGeneration;
  const valid = () => current() && version === screenGeneration && modal.value === 'participants' && selected.value.id === event.id;
  if (!valid()) return;try { const rows = await api('/events/' + event.id + '/participants');if (valid()) participants.value = rows; }catch (e) { if (valid()) fail(e); }
}
async function checkin(row: Row) {
  const current = scope.capture(), eventId = selected.value.id, version = screenGeneration;
  await act(async () => { await api('/events/' + eventId + '/check-in', 'POST', { userId: row.userId, hours: Number(row.editHours || 0) });if (!current() || version !== screenGeneration) return;const rows = await api('/events/' + eventId + '/participants');if (current() && version === screenGeneration && modal.value === 'participants') participants.value = rows; }, '签到与时长已记录', false);
}
function newPost() { if (needMember()) open('post', { title: '', category: '生活互助', content: '', contact: '', district: user.value?.district || '', validDays: 30 }); }
function newNotice(notice?: Row) { open('notice', notice || { title: '', category: '平台公告', content: '', status: 'published' }); }
function confirmAction(path: string, text: string) { open('confirm', { path, text }); }
function restorePage() { const id = location.hash.slice(1);if (['account','tasks','notifications','queue'].includes(id) || nav.value.some(item => item.id === id)) void go(id, false);else void go('home', false); }
onMounted(async () => { const current = scope.capture(); window.addEventListener('popstate', restorePage);window.addEventListener('session-expired', expired);const initial = location.hash.slice(1); if (getToken()) { try { const me = await api('/auth/me');if (!current()) return;user.value = me; }catch (e) { if (!current()) { if (!disposed && !getToken()) await refresh();return; }fail(e); } } if (['account','tasks','notifications','queue'].includes(initial) || nav.value.some(item => item.id === initial)) page.value = initial;history.replaceState(null, '', '#' + page.value);if (user.value?.mustChangePassword) open('password', { oldPassword: '', newPassword: '' }); else await refresh(); });
onUnmounted(() => { disposed = true;++refreshGeneration;window.removeEventListener('popstate', restorePage);window.removeEventListener('session-expired', expired); clearTimeout(toastTimer); });
</script>

<template>
  <RailwayCelebration :active="page === 'home' && !modal" @open="go('railway')"/>
  <div :class="['app-shell', { 'home-shell': page === 'home' }]">
    <aside class="sidebar">
      <a class="brand" href="#" @click.prevent="go('home')"><img src="/brand/logo.png" alt="沭阳之家标志"><span><strong>沭阳之家</strong><small>活动 · 互助 · 公益交流</small></span></a>
      <div class="side-caption">在苏州，和老乡保持联系</div>
      <nav aria-label="主导航"><template v-for="(item, index) in nav" :key="item.id"><p v-if="index === 0 || item.group !== nav[index - 1].group" class="nav-group-label">{{ item.group }}</p><button :class="['nav-item', { active: page === item.id }]" @click="go(item.id)"><Icon :name="item.icon"/><span>{{ item.label }}</span><span v-if="item.id === 'railway'" class="hot-badge">HOT</span><span v-if="item.id === 'chat' && unread" class="unread-badge">{{ unread > 99 ? '99+' : unread }}</span><span v-if="item.id === 'admin' && pendingCount" class="count">{{ pendingCount }}</span></button></template></nav>
      <div class="side-bottom"><div class="side-quote">一份乡情<br>一生牵挂<span>SUZHOU · SHUYANG</span></div><button class="account-button" @click="go('account')"><span class="avatar">{{ user?.name?.slice(0, 1) || '客' }}</span><span><b>{{ user?.name || '访客' }}</b><small>{{ user ? roleNames[user.role] : '登录 / 申请加入' }}</small></span><Icon name="arrow"/></button></div>
    </aside>
    <main>
      <header v-if="page === 'home'" class="home-masthead"><button class="home-brand" @click="go('home')"><img src="/brand/logo.png" alt="沭阳之家标志"><span>沭阳之家</span></button><nav class="home-main-nav" aria-label="首页导航"><button @click="go('events')">乡情活动</button><button @click="go('life')">生活服务</button><button @click="go('community')">互助广场</button></nav><div class="home-header-actions"><details class="home-menu"><summary>全部服务</summary><nav aria-label="全部功能"><button v-for="item in nav" :key="item.id" @click="go(item.id)">{{ item.label }}</button></nav></details><AppearancePicker :value="appearance.choice.value" :notice="appearance.notice.value" @select="appearance.select"/><button @click="user ? go('account') : open('login', { username: '', password: '' })">{{ user ? '我的会员中心' : '登录 / 加入' }}</button></div></header><header v-else class="topbar"><div class="breadcrumb"><span>沭阳之家</span><span class="slash">/</span>{{ nav.find(n => n.id === page)?.label || titles[page] || '个人中心' }}</div><div class="top-actions"><details class="home-menu compact-menu"><summary>全部服务</summary><nav aria-label="全部功能"><button v-for="item in nav" :key="item.id" @click="go(item.id); ($event.currentTarget as HTMLElement).closest('details')?.removeAttribute('open')">{{ item.label }}</button></nav></details><AppearancePicker :value="appearance.choice.value" :notice="appearance.notice.value" @select="appearance.select"/><span class="location"><i></i>身在苏州 · 心系沭阳</span><button class="top-chat" aria-label="打开内部聊天" @click="go('chat')"><Icon name="chat"/><span v-if="unread" class="unread-badge">{{ unread > 99 ? '99+' : unread }}</span></button><button class="top-chat" @click="go('notifications')" aria-label="查看业务通知"><Icon name="bell"/><span v-if="workSummary?.unread" class="unread-badge">{{ workSummary.unread > 99 ? '99+' : workSummary.unread }}</span></button><button class="primary small" @click="user ? go('account') : open('login', { username: '', password: '' })">{{ user ? '我的会员中心' : '登录 / 加入' }}<Icon name="arrow"/></button></div></header>
      <div v-if="error && !modal" class="page-alert" role="alert">{{ error }}<button class="text-button" @click="refresh">重新加载</button></div>
      <div class="content" :aria-busy="loading">
        <BroadcastBanner :key="broadcast ? broadcast.id + ':' + broadcast.revision : 'none'" :row="broadcast" :count="broadcasts.length" :error="broadcastError" :loading="broadcastLoading" @dismiss="dismissBroadcast" @next="nextBroadcast" @refresh="refreshBroadcasts"/>
        <section v-if="user && page === 'account'" class="work-entry panel"><div><h2>我的事项</h2><p>{{ workSummary && !summaryError ? '有 ' + workSummary.action + ' 件事需要你处理' : '报名、订单与互助进度，一处查看' }}</p></div><div class="button-row"><button class="primary" @click="go('tasks')">查看我的事项</button><button v-if="canWorkManage && !staff" class="outline" @click="go('queue')">管理待办总览</button></div></section><HomeLanding v-if="page === 'home'" :user="user" :events="upcoming" :notices="notices" :stats="stats" :pending="workSummary?.action" :staff="staff" @navigate="go" @join="join" @detail="detail" @search="searchHomeEvents" @publish="editEvent()"/>
        <template v-else>
          <div v-if="['tasks', 'notifications', 'queue', 'events', 'community', 'directory', 'notices', 'about', 'account', 'admin', 'resources', 'crowdfunding', 'contacts', 'ads', 'polls'].includes(page)" class="page-intro"><div><p class="eyebrow">SHUYANG HOME / 沭阳之家</p><h1>{{ titles[page] }}</h1><p>{{ page === 'events' ? '查看活动安排、报名和签到信息。' : page === 'community' ? '发布需求，查看互助进度。' : '' }}</p></div><button v-if="page === 'events'" class="primary" @click="editEvent()"><Icon name="plus"/>{{ staff ? '发布活动' : '发起活动' }}</button><button v-if="page === 'community'" class="primary" @click="newPost"><Icon name="plus"/>发布互助</button><button v-if="page === 'notices' && staff" class="primary" @click="newNotice()"><Icon name="plus"/>发布公告</button></div>
          <div v-if="page === 'chat' || page === 'notifications'" class="chips" aria-label="消息分类"><button :class="{ selected: page === 'chat' }" @click="go('chat')">聊天 {{ unread || '' }}</button><button :class="{ selected: page === 'notifications' }" @click="go('notifications')">业务通知 {{ workSummary?.unread || '' }}</button></div><WorkHub v-if="['tasks','notifications','queue'].includes(page)" :user="user" :mode="page === 'notifications' ? 'notices' : page === 'queue' ? 'manage' : 'mine'" :target="workTarget" @updated="workChanged" @navigate="workNavigate" @join="join"/><AppearancePanel v-if="page === 'appearance'" :theme="appearance.choice.value" :error="appearance.notice.value" @change="appearance.select"/><AddressBook v-if="page === 'addressbook'" :user="user" @join="join" @chat="chatMember" @contact="contactMember" @profile="editProfile"/><DisplayHub v-if="page === 'display'" :user="user"/><LifeHub v-if="page === 'life'" :user="user" :target="lifeTarget" @clear-target="lifeTarget=null" @join="go('account')" @navigate="go" @contact="chatMember"/><RailwayHub v-if="page === 'railway'" :user="user" @join="join" :notices="notices" :manage="staff" @publish="category => newNotice({ title: '', content: '', category, status: 'published', sourceName: category === '一凡说高铁' ? '一凡说高铁' : '', sourceUrl: '', sourceDate: new Date().toISOString().slice(0,10) })" @edit="newNotice"/><ShowcaseHub v-if="page === 'talent' || page === 'business'" :key="page" :kind="page === 'talent' ? 'talent' : 'business'" :user="user"/><GalleryHub v-if="page === 'gallery'" :user="user" @share="go('forum')"/><ShopHub v-if="page === 'shop'" :user="user" @join="join"/><CheckinHub v-if="page === 'checkin'" :user="user" :target="checkinTarget" @join="join"/><h1 v-if="page === 'chat'" class="visually-hidden">{{ titles.chat }}</h1><AiAssistant v-if="page === 'assistant'" :user="user" @join="join"/><ChatHub v-if="page === 'chat'" :user="user" :target="chatTarget" @clear-target="chatTarget = null" @join="join"/><SupportHub v-if="page === 'crowdfunding' || page === 'contacts'" :mode="page === 'crowdfunding' ? 'crowdfunding' : 'contacts'" :user="user" :target="contactTarget" @clear-target="contactTarget = null" @join="join"/><EngagementHub v-if="page === 'ads' || page === 'polls'" :mode="page === 'ads' ? 'ads' : 'polls'" :user="user" @join="join"/><template v-if="page === 'events' || page === 'community'">
            <AdPlacements v-if="page === 'events'" placement="events"/><div class="filterbar"><div class="chips"><button v-for="category in ['全部', ...(page === 'events' ? eventCategories : postCategories)]" :key="category" :class="{ selected: filter === category }" @click="filter = category">{{ category }}</button></div><label class="search-box"><Icon name="search"/><input v-model="search" :placeholder="page === 'events' ? '搜索活动、地点' : '搜索互助信息'" aria-label="搜索内容"></label></div>
            <div v-if="page === 'community'" class="help-filters"><label>互助进度<select v-model="helpFilter"><option value="active">仍有效的互助</option><option value="all">全部进度</option><option v-for="(label,id) in helpProgress" :key="id" :value="id">{{ label }}</option></select></label><label>所在片区<input v-model="helpDistrict" aria-label="筛选互助片区" placeholder="如苏州吴中" maxlength="50"></label><p>找到 {{ filteredPosts.length }} 条互助</p></div><div v-if="page === 'events'" class="event-status-filters" aria-label="活动状态筛选"><button v-for="item in eventViews.filter(item => item.id !== 'mine' || approved)" :key="item.id" class="outline" :class="{ active: eventView === item.id }" :aria-pressed="eventView === item.id" @click="eventView = item.id">{{ item.label }}</button><span role="status">找到 {{ filteredEvents.length }} 场活动</span></div><div v-if="page === 'events'" class="cards-grid"><article v-for="event in filteredEvents" :key="event.id" class="event-card"><div :class="['event-banner', { volunteer: event.category === '公益志愿' }]"><Icon :name="event.category === '公益志愿' ? 'heart' : 'calendar'"/><span>{{ event.category }}</span><span class="banner-state">{{ eventState(event) }}</span></div><div class="card-body"><h3><button class="plain" @click="detail('eventDetail', event)">{{ event.title }}</button></h3><p class="meta"><Icon name="clock"/>{{ formatTime(event.startsAt) }} · 北京时间</p><p class="meta"><Icon name="pin"/>{{ event.location }}</p><p class="excerpt">{{ event.description }}</p><div class="card-footer"><span>{{ event.registered }} / {{ event.capacity }} 人报名</span><button class="text-button" @click="detail('eventDetail', event)">{{ event.mySignup ? '已报名 · 查看' : '查看详情' }}<Icon name="arrow"/></button></div><div v-if="staff" class="admin-inline"><button @click="editEvent(event)">编辑</button><button @click="showParticipants(event)">报名与签到</button></div></div></article></div>
            <div v-else class="cards-grid"><article v-for="post in filteredPosts" :key="post.id" class="post-card"><span class="tag">{{ post.category }} · {{ helpProgress[post.progressState || 'open'] }}</span><p v-if="post.district" class="meta">{{ post.district }}</p><h3><button class="plain" @click="detail('postDetail', post)">{{ post.title }}</button></h3><p class="excerpt">{{ post.content }}</p><div class="card-footer"><span>{{ post.authorName }} · {{ formatTime(post.createdAt) }}</span><button class="text-button" @click="detail('postDetail', post)">详情<Icon name="arrow"/></button></div></article></div>
            <div v-if="!loading && !error && !(page === 'events' ? filteredEvents.length : filteredPosts.length)" class="empty"><Icon :name="page === 'events' ? 'calendar' : 'heart'"/><h3>{{ search || filter !== '全部' || eventView !== 'all' ? '暂时没有匹配的内容' : page === 'events' ? '还没有发布活动' : '第一份互助，从你开始' }}</h3><p>{{ page === 'events' ? '新活动发布后会展示在这里，欢迎常回来看看。' : '分享一个机会，或说出你的需要。发布内容审核通过后展示。' }}</p><button v-if="search || filter !== '全部' || (page === 'events' && eventView !== 'all')" class="outline" @click="search = ''; filter = '全部'; eventView = 'all'">清除筛选</button><button v-if="page === 'community'" class="outline" @click="newPost">发布一条互助</button></div>
          </template>
          <EngagementHub v-if="page === 'events' && user" mode="activities" :user="user" :refresh-key="proposalRevision" @join="join" @updated="refresh"/><ForumHub v-if="page === 'forum'" :user="user" :focus="forumWorkTarget" @join="join"/><CommunityHub v-if="page === 'resources'" mode="resources" :user="user" @join="join"/>
          <template v-if="page === 'directory'">
            <div v-if="!approved" class="empty"><Icon name="people"/><h3>加入后，认识更多家乡人</h3><p>名录仅对已审核会员开放，展示内容由每位老乡自主选择。</p><button class="primary" @click="join">{{ user ? '查看入会状态' : '申请加入' }}</button></div>
            <template v-else><div class="filterbar"><p>仅展示自愿公开资料的会员</p><label class="search-box"><Icon name="search"/><input v-model="search" placeholder="姓名、乡镇、行业" aria-label="搜索会员"></label></div><div class="cards-grid"><article v-for="member in filteredMembers" :key="member.id" class="member-card"><div class="avatar large">{{ member.name.slice(0, 1) }}</div><h3>{{ member.name }}<span v-if="member.volunteer" class="tag">志愿意向</span></h3><p>{{ member.hometown }} · {{ member.district }}</p><p>{{ member.industry || '期待与你交流' }}</p><p class="excerpt">{{ member.bio }}</p><a v-if="member.phone" :href="'tel:' + member.phone" class="text-button">{{ member.phone }}</a><button v-if="member.id !== user?.id" class="primary" @click="chatMember(member)">站内聊聊</button><button v-if="member.id !== user?.id" class="outline" @click="contactMember(member)">申请交换联系方式</button></article></div><div v-if="!filteredMembers.length" class="empty"><h3>暂时没有公开资料</h3><p>你可以在个人中心选择将自己加入老乡名录。</p><button class="outline" @click="editProfile">设置公开偏好</button></div></template>
          </template>
          <template v-if="page === 'notices'"><div class="notice-list"><article v-for="notice in notices" :key="notice.id" class="panel"><span class="tag">{{ notice.category }}{{ notice.status === 'withdrawn' ? ' · 已撤下' : '' }}</span><h2><button class="plain" @click="detail('noticeDetail', notice)">{{ notice.title }}</button></h2><p class="prose">{{ notice.content }}</p><div class="card-footer"><small>{{ formatTime(notice.createdAt) }}</small><button v-if="staff" class="text-button" @click="newNotice(notice)">编辑公告</button></div></article><div v-if="!notices.length" class="empty"><Icon name="book"/><h3>暂时还没有公告</h3><p>平台公告和活动通知会显示在这里。</p></div></div></template>
          <template v-if="page === 'about'"><section class="about-feature"><div><p class="eyebrow">我们的故事</p><h2>在苏州生活的沭阳人，可以在这里找到同乡。</h2><p>苏州沭阳之家由一凡小哥（周学超）发起，扎根苏州，是民间自发组建、无官方注册、不属于社团组织、非商业盈利的乡情交流群体。</p><p>这里没有身份高低，没有职位门槛。面向所有在苏州生活、务工、打拼、创业的沭阳老乡，兼顾普通在外打工人、青年创业者，让在苏州生活的沭阳人多一个联系、互助和参加活动的地方。</p><div class="values"><span>乡情交友</span><span>互助发展</span><span>信息共享</span><span>文化传承</span><span>公益慈善</span></div></div><aside class="contact-card"><Icon name="pin"/><h3>来家里坐坐</h3><p>苏州市木渎镇兵圣路200号</p><p>活动场地、水电及基础设施<br>由沭阳老乡陈军无偿公益提供</p><hr><small>联系一凡小哥（周学超）</small><a href="tel:13862597517">138 6259 7517</a><p>日常运营与活动服务<br>由热心乡情志愿者义务承担</p></aside></section><img class="introduction-poster" src="/brand/introduction.jpg" alt="沭阳之家介绍：平台宗旨、志愿者团队、活动地点和联系方式"><section class="panel"><h2>自愿加入，按需参与</h2><p class="prose">{{ agreement }}</p><button class="text-button" @click="open('privacy')">查看隐私说明<Icon name="arrow"/></button></section></template>
          <template v-if="page === 'account'"><button class="outline" @click="go('life')">我的服务事项、业务通知与自提 →</button>
            <section v-if="!user" class="member-welcome" aria-labelledby="member-welcome-title">
              <div class="member-welcome-mark"><Icon name="user"/></div>
              <p class="member-welcome-eyebrow">登录后查看你的会员记录</p>
              <h2 id="member-welcome-title">沭阳之家会员</h2>
              <p class="member-welcome-copy">登录后可以查看会员卡、活动报名和志愿记录。<br>第一次来，可以先申请入会。</p>
              <ul class="member-welcome-benefits"><li><Icon name="user"/>电子会员卡</li><li><Icon name="calendar"/>乡情活动</li><li><Icon name="heart"/>志愿服务</li></ul>
              <div class="button-row member-welcome-actions"><button class="primary" @click="open('login', { username: '', password: '' })">登录账号<Icon name="arrow"/></button><button class="outline" @click="join">申请入会</button></div>
              <p class="member-welcome-note">自愿加入，个人资料默认不公开。</p>
            </section>
            <template v-else><div class="account-grid"><section class="membership-card"><div><img src="/brand/logo.png" alt=""><span>沭阳之家 · 电子会员卡</span></div><p>乡情相聚，守望相助</p><h2>{{ user.name }}</h2><span class="card-status">{{ statusNames[user.status] }} · {{ roleNames[user.role] }}</span><small>会员编号</small><code>{{ user.memberNo || '审核通过后生成' }}</code></section><section class="panel"><h2>我的参与</h2><div class="my-stats"><div><strong>{{ signups.filter(s => s.status !== 'cancelled').length }}</strong><span>活动报名</span></div><div><strong>{{ hours }}<small> h</small></strong><span>志愿服务</span></div><div><strong>{{ ownPosts.length }}</strong><span>互助发布</span></div></div><div class="button-row"><button class="outline" @click="editProfile">编辑资料</button><button class="outline" @click="open('password', { oldPassword: '', newPassword: '' })">修改密码</button><button class="text-button" @click="logout">退出登录</button></div><p v-if="user.status !== 'approved'" class="status-note">{{ user.status === 'pending' ? '你的申请已提交，志愿团队审核后即可参加活动。' : '申请已退回：' + user.reviewNote + '。请修改资料后重新提交。' }}</p></section></div>
            <MemberCardQr :user="user"/><div class="button-row account-community"><button class="outline" @click="go('assistant')">AI 助手</button><button v-if="staff" class="primary" @click="go('admin')">管理工作台</button><button class="outline" @click="go('chat')">家里聊聊 <span v-if="unread">{{ unread }}</span></button><button class="outline" @click="go('crowdfunding')">我的众筹与支持</button><button class="outline" @click="go('contacts')">联系方式交换</button><button v-if="forumEnabled" class="outline" @click="go('forum')">我的论坛话题</button><button class="outline" @click="go('polls')">会员投票</button><button class="outline" @click="go('ads')">广告申请</button><button class="outline" @click="go('resources')">我的资源与交换</button><button class="outline" @click="go('directory')">老乡名录</button></div><section class="panel"><div class="section-heading"><h2>我的活动</h2><button class="text-button" @click="go('events')">去看看活动<Icon name="arrow"/></button></div><div v-if="!signups.length" class="inline-empty">还没有报名活动，下一次相聚见。</div><div v-for="signupRow in signups" :key="signupRow.id" class="record-row"><div><b>{{ signupRow.event.title }}</b><p>{{ formatTime(signupRow.event.startsAt) }} · {{ signupRow.event.location }}</p></div><span class="tag">{{ statusNames[signupRow.status] }}{{ signupRow.hours ? ' · ' + signupRow.hours + '小时' : '' }}</span><button v-if="canCancelSignup(signupRow)" class="text-button" @click="confirmAction('/events/' + signupRow.eventId + '/cancel-signup', '确认取消这场活动的报名？名额将释放给其他老乡。')">取消报名</button><span v-else-if="signupRow.status === 'registered'" class="form-tip">活动已开始，取消参与请联系组织者。</span></div></section>
            <section class="panel"><h2>我的互助</h2><p class="form-tip">关闭与已解决不同；请按实际情况更新进度。</p><div v-if="!ownPosts.length" class="inline-empty">暂未发布互助信息。</div><div v-for="post in ownPosts" :key="post.id" class="record-row"><div><b>{{ post.title }}</b><p>{{ post.reviewNote || post.category }} · {{ helpProgress[post.progressState || 'open'] }}</p><button class="text-button" @click="showTask(post)">进度／修改</button></div><span class="tag">{{ statusNames[post.status] }}</span><button v-if="post.status !== 'closed'" class="text-button" @click="confirmAction('/posts/' + post.id + '/close', '确认关闭这条互助信息？关闭后不再展示。')">关闭信息</button></div></section></template>
          </template>
          <template v-if="page === 'admin' && staff"><AdminNavigation v-model="adminTab" :role="user?.role || ''" :member-count="adminMembers.length" :pending-count="pendingCount" @navigate="go"/><WorkHub v-if="adminTab === 'overview'" :user="user" mode="manage" @updated="workChanged" @navigate="workNavigate" @join="join"/><ShowcaseManager v-if="['talent','business'].includes(adminTab) && ['admin','superadmin'].includes(user?.role || '')" :key="adminTab" :kind="adminTab === 'talent' ? 'talent' : 'business'" :user="user"/><BroadcastManager v-if="adminTab === 'broadcasts'" :user="user" @updated="refreshBroadcasts"/><BusinessFilesHub v-if="adminTab === 'files'" :user="user" @updated="refresh"/><SupportHub v-if="adminTab === 'crowdfunding'" mode="crowdfunding" :user="user" manage @join="join"/><EngagementHub v-if="['activities', 'ads', 'polls'].includes(adminTab)" :mode="adminTab === 'activities' ? 'activities' : adminTab === 'ads' ? 'ads' : 'polls'" :user="user" manage @join="join" @updated="refresh"/><ForumHub v-if="adminTab === 'forum'" :user="user" manage @join="join"/><CommunityHub v-if="adminTab === 'resources'" mode="resources" :user="user" manage @join="join"/><MemberManagement v-if="adminTab === 'members'" v-model:query="memberQuery" v-model:status="memberStatus" :members="filteredAdminMembers" :total="adminMembers.length" :role="user?.role || ''" :loading="loading" @detail="detail"/><section v-if="adminTab === 'posts'" class="panel"><div v-if="!adminPosts.length" class="inline-empty">没有待处理的互助信息。</div><div v-for="post in adminPosts" :key="post.id" class="record-row"><div><b>{{ post.title }}</b><p>{{ post.authorName }} · {{ post.category }}</p></div><span class="tag">{{ statusNames[post.status] }}</span><button v-if="post.status === 'pending' || post.draftStatus === 'pending'" class="text-button" @click="detail('reviewPost', { ...post, ...(post.draftStatus === 'pending' ? post.editDraft : {}), status: 'approved', note: '' })">审核内容</button><button v-else-if="post.status === 'approved'" class="text-button" @click="confirmAction('/posts/' + post.id + '/close', '确认下架这条互助信息？')">下架</button></div></section><section v-if="adminTab === 'audit' && ['superadmin', 'admin'].includes(user?.role || '')" class="panel table-wrap"><p>最近200条操作记录</p><table><thead><tr><th>时间</th><th>操作人</th><th>操作</th><th>对象编号</th></tr></thead><tbody><tr v-for="log in logs" :key="log.id"><td>{{ formatTime(log.time) }}</td><td>{{ log.operator }}</td><td>{{ log.action }}</td><td class="id-cell">{{ log.target }}</td></tr></tbody></table></section></template>
        </template>
        <footer><span>沭阳之家 <b>·</b> 公益交流 · 自愿参与</span><button class="text-button" @click="open('privacy')">隐私与参与约定</button></footer>
      </div>
    </main>
    <nav class="mobile-nav" aria-label="手机导航"><button v-for="item in [{ id: 'home', label: '首页', icon: 'home' }, { id: 'events', label: '活动', icon: 'calendar' }, { id: 'community', label: '互助', icon: 'heart' }, { id: 'account', label: '我的', icon: 'user' }]" :key="item.id" :class="{ active: page === item.id }" @click="go(item.id)"><Icon :name="item.icon"/><span>{{ item.label }}</span></button><button :class="{ active: ['chat','notifications'].includes(page) }" @click="go('chat')"><Icon name="chat"/><span>消息 {{ (unread + (workSummary?.unread || 0)) || '' }}</span></button></nav>
    <div v-if="message" class="toast" role="status"><Icon name="check"/>{{ message }}</div>

    <dialog ref="dialog" class="modal" :class="{ 'element-dialog': ['login', 'register', 'profile'].includes(modal), 'login-dialog': modal === 'login' }" aria-labelledby="dialog-title" @cancel.prevent="close" @click="($event.target === dialog) && close()"><div class="modal-inner"><LoginScenery v-if="modal === 'login'" :busy="busy" :error="error" @close="close"><AccountForm v-model="form" mode="login" :busy="busy" @submit="loginOrRegister" @register="open('register', newProfile())"/></LoginScenery><header v-if="modal !== 'login'"><div><h2 id="dialog-title">{{ dialogTitle }}</h2></div><button class="close-button" aria-label="关闭弹窗" :disabled="busy" @click="close">×</button></header><p v-if="error && modal !== 'login'" class="form-error" role="alert">{{ error }}<button v-if="modal === 'eventDetail'" class="text-button" :disabled="busy || loading" @click="refresh">刷新活动</button></p>
      <AccountForm v-if="['register', 'profile'].includes(modal)" :key="modal" v-model="form" :mode="modal" :busy="busy" :rejected="user?.status === 'rejected'" @submit="modal === 'profile' ? saveProfile() : loginOrRegister()" @register="open('register', newProfile())"/>
      <form v-if="modal === 'password'" @submit.prevent="changePassword()"><p v-if="user?.mustChangePassword">为保护账号，请先修改管理员设置的初始密码。</p><label>原密码<input v-model="form.oldPassword" type="password" required autocomplete="current-password" maxlength="128"></label><label>新密码<input v-model="form.newPassword" type="password" required minlength="12" maxlength="128" autocomplete="new-password" placeholder="至少12位，包含字母和数字"></label><button class="primary full" :disabled="busy">更新密码</button></form>
      <form v-if="modal === 'event'" @submit.prevent="saveEvent"><label>活动名称<input v-model="form.title" required minlength="2" maxlength="80"></label><div class="form-grid"><label>活动类型<select v-model="form.category"><option v-for="category in eventCategories" :key="category">{{ category }}</option></select></label><label>人数上限<input v-model="form.capacity" type="number" min="1" max="10000" required></label><label>开始时间（北京时间）<input v-model="form.startsAt" type="datetime-local" required></label><label>结束时间（北京时间）<input v-model="form.endsAt" type="datetime-local" required></label></div><label>活动地点<input v-model="form.location" required minlength="2" maxlength="150"></label><label>活动详情<textarea v-model="form.description" required minlength="10" maxlength="5000" rows="5" placeholder="介绍活动安排、集合点与参与须知"></textarea></label><label v-if="staff">发布状态<select v-model="form.status"><option value="published">公开发布</option><option value="draft">保存草稿</option><option v-if="form.id" value="cancelled">取消活动</option></select></label><p class="form-tip">已有报名后不能修改时间与活动类型；取消活动会同步取消报名。</p><button class="primary full" :disabled="busy">{{ staff ? '保存活动' : '提交发起申请' }}</button></form>
      <div v-if="modal === 'eventDetail'"><span class="tag">{{ form.category }} · {{ eventState(form) }}</span><h2>{{ form.title }}</h2><button v-if="form.mySignup || staff" class="outline" @click="beginCheckin(form)">地点签到／扫码</button><p class="meta"><Icon name="clock"/>{{ formatTime(form.startsAt) }} — {{ formatTime(form.endsAt) }}（北京时间）</p><p class="meta"><Icon name="pin"/>{{ form.location }}</p><p class="prose">{{ form.description }}</p><p>{{ form.registered }} / {{ form.capacity }} 人报名 · 自愿参与</p><button class="primary full" :disabled="busy || !canSignup(form)" @click="signup(form)">{{ signupLabel(form) }}</button></div>
      <form v-if="modal === 'post'" @submit.prevent="act(() => api('/posts', 'POST', form), '已提交审核，通过后将在互助广场展示')"><label>标题<input v-model="form.title" required minlength="2" maxlength="80"></label><label>分类<select v-model="form.category"><option v-for="category in postCategories" :key="category">{{ category }}</option></select></label><label>具体内容<textarea v-model="form.content" required minlength="10" maxlength="3000" rows="6" placeholder="清楚说明你的需求或可以提供的帮助，请勿在正文填写个人敏感信息"></textarea></label><label>所在片区<input v-model="form.district" maxlength="50" placeholder="无需详细住址"></label><label>信息有效期<select v-model="form.validDays"><option v-for="days in [7,30,90]" :key="days" :value="days">{{ days }}天</option></select></label><label>联系方式（选填）<input v-model="form.contact" maxlength="80" placeholder="审核通过的会员可见"></label><p class="form-tip">内容审核通过后公开展示，请勿发布未经核实的招聘、投资或收费信息。</p><button class="primary full" :disabled="busy">提交审核</button></form>
      <div v-if="modal === 'postDetail'"><span class="tag">{{ form.category }} · {{ helpProgress[form.progressState || 'open'] }}</span><p>{{ form.district }} <span v-if="form.expiresAt">· 有效期至 {{ formatTime(form.expiresAt) }}</span></p><p v-if="form.resolutionNote" class="status-note">{{ form.resolutionNote }}</p><button v-if="form.authorId === user?.id" class="outline" @click="showTask(form)">更新进度／修改信息</button><h2>{{ form.title }}</h2><p class="prose">{{ form.content }}</p><p>{{ form.authorName }} · {{ formatTime(form.createdAt) }}</p><div class="status-note">{{ form.contact ? '联系方式：' + form.contact : approved ? '发布者未填写联系方式' : '联系方式仅向已审核会员展示' }}</div></div>
      <form v-if="modal === 'notice'" @submit.prevent="act(() => api('/notices' + (form.id ? '/' + form.id : ''), form.id ? 'PUT' : 'POST', form), '公告已保存')"><label>标题<input v-model="form.title" required minlength="2" maxlength="80"></label><label>分类<select v-model="form.category"><option>平台公告</option><option>家乡文化</option><option>淮新高铁</option><option>一凡说高铁</option></select></label><label>内容<textarea v-model="form.content" required minlength="5" maxlength="5000" rows="8" :placeholder="['淮新高铁','一凡说高铁'].includes(form.category) ? '说明已确认的信息与原文出处；个人解读请与消息事实区分。' : '请输入公告内容'"></textarea></label><template v-if="['淮新高铁','一凡说高铁'].includes(form.category)"><div class="form-grid"><label>来源名称<input v-model="form.sourceName" :required="form.status === 'published'" maxlength="100" placeholder="发布机构或作者"></label><label>来源日期<input v-model="form.sourceDate" type="date" :required="form.status === 'published'"></label></div><label>原文链接<input v-model="form.sourceUrl" type="url" :required="form.category === '淮新高铁' && form.status === 'published'" maxlength="1000" placeholder="https://..."></label><p class="form-tip">专题资讯注明原文出处；“一凡说高铁”归入一凡解读栏目。</p></template><label>状态<select v-model="form.status"><option value="published">公开发布</option><option value="withdrawn">撤下</option></select></label><button class="primary full" :disabled="busy">保存公告</button></form>
      <div v-if="modal === 'noticeDetail'"><span class="tag">{{ form.category }}</span><h2>{{ form.title }}</h2><p class="prose">{{ form.content }}</p><small>{{ formatTime(form.createdAt) }}</small></div>
      <div v-if="modal === 'participants'"><h3>{{ selected.title }}</h3><p class="form-tip">活动开始后可签到。志愿时长以0.25小时为单位，不超过活动时长及24小时，确认后不能重复变更。</p><div v-if="!participants.length" class="inline-empty">还没有人报名。</div><div v-for="person in participants" :key="person.id" class="participant"><div><b>{{ person.name }}</b><p>{{ person.phone }}</p></div><span v-if="person.status === 'checked_in' && person.hoursFinalized !== false" class="tag">已签到 · {{ person.hours }} h</span><template v-else><label v-if="selected.category === '公益志愿'">服务小时<input v-model="person.editHours" type="number" min="0" max="24" step="0.25" placeholder="0"></label><button class="outline" :disabled="busy" @click="checkin(person)">确认签到</button></template></div></div>
      <form v-if="modal === 'reviewMember' || modal === 'reviewPost'" @submit.prevent="act(() => api(modal === 'reviewMember' ? '/admin/members/' + form.id + '/review' : '/posts/' + form.id + '/review', 'POST', form), '审核结果已保存')"><h3>{{ form.name || form.title }}</h3><p class="prose">{{ modal === 'reviewMember' ? [form.phone, form.hometown, form.district, form.industry, form.bio].filter(Boolean).join(' · ') : form.content }}</p><label>审核结果<select v-model="form.status"><option value="approved">通过</option><option value="rejected">退回</option></select></label><label>审核说明<textarea v-model="form.note" :required="form.status === 'rejected'" :minlength="form.status === 'rejected' ? 2 : 0" maxlength="300" rows="3" placeholder="退回时请说明需要修改的内容"></textarea></label><button class="primary full" :disabled="busy">确认审核</button></form>
      <div v-if="modal === 'memberDetail'"><h3>{{ form.name }}</h3><p class="prose">{{ [form.phone, form.memberNo, form.hometown, form.district, form.industry, form.bio].filter(Boolean).join('\n') }}</p><p>{{ statusNames[form.status] }} · {{ roleNames[form.role] }} · {{ form.enabled ? '已启用' : '已停用' }}</p><p class="status-note">{{ form.volunteer ? '愿意参与志愿服务' : '未登记志愿意向' }} · {{ form.directoryVisible ? '已公开名录资料' : '未公开名录资料' }}</p></div><form v-if="modal === 'access'" @submit.prevent="act(() => api('/admin/members/' + form.id + '/access', 'POST', form), '账号权限已更新，该账号需重新登录')"><h3>{{ form.name }}</h3><label>角色<select v-model="form.role" :disabled="user?.role !== 'superadmin'"><option value="member">会员</option><option value="organizer">志愿组织者</option><option value="moderator">版主</option><option value="admin">普通管理员</option><option value="superadmin">超级管理员</option></select></label><label v-if="form.role === 'moderator'">负责板块<select v-model="form.forumBoards" multiple><option v-for="board in forumCategories" :key="board">{{ board }}</option></select></label><label class="checkbox"><input v-model="form.enabled" type="checkbox">启用账号</label><p class="form-tip">修改权限会使该账号所有已登录会话失效。</p><button class="primary full" :disabled="busy">保存权限</button></form>
      <form v-if="modal === 'reset'" @submit.prevent="act(() => api('/admin/members/' + form.id + '/reset-password', 'POST', form), '密码已重置，请安全告知会员首次登录修改')"><h3>{{ form.name }}</h3><label>临时密码<input v-model="form.password" type="password" required minlength="12" maxlength="128" autocomplete="new-password"></label><p class="form-tip">至少12位，含字母与数字。请先核实本人身份，线下安全告知。账号下次登录必须修改。</p><button class="primary full" :disabled="busy">确认重置</button></form>
      <div v-if="modal === 'privacy'"><h3>个人资料与隐私</h3><p class="prose">{{ privacy }}</p><h3>自愿参与约定</h3><p class="prose">{{ agreement }}</p><small>版本：2026-10-27</small></div>
      <div v-if="modal === 'confirm'"><p>{{ form.text }}</p><div class="button-row"><button class="outline" :disabled="busy" @click="close">返回</button><button class="primary" :disabled="busy" @click="act(() => api(form.path, 'POST'), '操作已完成')">确认</button></div></div>
    </div></dialog>
  </div>
</template>

<style scoped>
.visually-hidden{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.event-status-filters{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:16px 0}.event-status-filters button{margin:0;padding:10px 14px;min-height:44px}.event-status-filters .active{background:#243f55;color:white;border-color:#243f55}.event-status-filters span{font-size:14px;color:#5f7078}
</style>

<style scoped>
.work-entry{display:flex;justify-content:space-between;gap:16px;align-items:center;border-left:4px solid #409eff}.work-entry h2{font-size:20px;margin-bottom:8px}.work-entry p{color:#606266;font-size:14px}.help-filters{display:flex;align-items:end;gap:16px;flex-wrap:wrap;margin:20px 0}.help-filters label{min-width:180px;flex:1}.help-filters select,.help-filters input{min-height:44px}.help-filters p{padding-bottom:12px}@media(max-width:700px){.work-entry{align-items:stretch;flex-direction:column}.help-filters label{min-width:0;width:100%}.help-filters{flex-direction:column;align-items:stretch}}
</style>
