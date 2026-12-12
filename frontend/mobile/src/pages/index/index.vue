<script setup lang="ts">
import MemberCardQrMobile from '../../components/MemberCardQrMobile.vue';
import ShowcaseMobile from '../../components/ShowcaseMobile.vue';
import ShowcaseManagerMobile from '../../components/ShowcaseManagerMobile.vue';
import { canManageShowcases } from '../../../../shared/useShowcases';
import LoginSceneryMobile from '../../components/LoginSceneryMobile.vue';
import AiAssistantMobile from "../../components/AiAssistantMobile.vue";
import AppearancePickerMobile from '../../components/AppearancePickerMobile.vue';
import { useMobileAppearance } from '../../useMobileAppearance';
const appearance = useMobileAppearance();
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { onPullDownRefresh, onShareAppMessage, onShow, onHide, onLoad } from '@dcloudio/uni-app';
import GalleryMobile from '../../components/GalleryMobile.vue';
import WorkMobile from '../../components/WorkMobile.vue';
import BroadcastBannerMobile from '../../components/BroadcastBannerMobile.vue';
import BroadcastManagerMobile from '../../components/BroadcastManagerMobile.vue';
import { useBroadcastFeed, canBroadcast } from '../../../../shared/useBroadcasts';
import AddressBookMobile from '../../components/AddressBookMobile.vue';
import DisplayMobile from '../../components/DisplayMobile.vue';
import AppearanceMobile from '../../components/AppearanceMobile.vue';
import RailwayCelebrationMobile from '../../components/RailwayCelebrationMobile.vue';
import LifeMobile from '../../components/LifeMobile.vue';
import { useWorkSummary, useHelpDiscovery, helpProgress } from '../../../../shared/useWorkCenter';
import BusinessFilesMobile from '../../components/BusinessFilesMobile.vue';
import ShopMobile from '../../components/ShopMobile.vue';
import CheckinMobile from '../../components/CheckinMobile.vue';
import ForumMobile from '../../components/ForumMobile.vue';
import CommunityMobile from '../../components/CommunityMobile.vue';
import ChatMobile from '../../components/ChatMobile.vue';
import HomeLandingMobile from '../../components/HomeLandingMobile.vue';
import RailwayMobile from '../../components/RailwayMobile.vue';
import { useRequestScope } from '../../../../shared/useRequestScope';
import { useEventDiscovery } from '../../../../shared/useEventDiscovery';
import { useChatUnread } from '../../../../shared/useChat';
import SupportMobile from '../../components/SupportMobile.vue';
import EngagementMobile from '../../components/EngagementMobile.vue';
import MobileAds from '../../components/MobileAds.vue';
import { forumEnabled } from '../../../../shared/features';
import { api, getToken, setToken } from '../../platform';
import { type Row, eventCategories, postCategories, statusNames, roleNames, newProfile, privacy, agreement, formatTime } from '../../../../shared/domain';
const checkinTarget = ref<Row | null>(null);
function beginCheckin(row: Row) { checkinTarget.value = row;go('checkin'); }
const chatTarget = ref<Row | null>(null);
const foreground = ref(true);
onShow(() => { foreground.value = true; });
onHide(() => { foreground.value = false; });
function chatMember(member: Row) { chatTarget.value = member;go('chat'); }
const contactTarget = ref<Row | null>(null);
function contactMember(member: Row) { contactTarget.value = member;go('contacts'); }
const tab = ref('home'), screen = ref(''), form = ref<Row>({}), user = ref<Row | null>(null), selected = ref<Row>({});
const stats = ref<Row>({}), events = ref<Row[]>([]), posts = ref<Row[]>([]), notices = ref<Row[]>([]), members = ref<Row[]>([]), signups = ref<Row[]>([]), ownPosts = ref<Row[]>([]);
const error = ref(''), busy = ref(false), loading = ref(false), filter = ref('全部'), search = ref('');
const { unread } = useChatUnread(() => user.value, api, () => foreground.value);
const { current: broadcast, visible: broadcasts, error: broadcastError, loading: broadcastLoading, refresh: refreshBroadcasts, dismiss: dismissBroadcast, next: nextBroadcast } = useBroadcastFeed(() => user.value, api, () => foreground.value);
const { summary: workSummary, summaryError, refreshSummary } = useWorkSummary(() => user.value, api, () => foreground.value);
const lifeTarget = ref<Row | null>(null);
const workTarget = ref<Row | null>(null), forumWorkTarget = ref<Row | null>(null);
const canWorkManage = computed(() => user.value?.status === 'approved' && ['superadmin','admin','organizer','moderator'].includes(user.value.role));
async function workChanged() { await Promise.all([refreshSummary(), load()]); }
function showTask(row: Row) { workTarget.value = { kind: 'post', id: row.id };void go('tasks'); }
function workNavigate(row: Row) { if (row.navigate === 'life') { lifeTarget.value = { ...row };void go('life'); } else if (row.navigate === 'profile') open('profile', { ...newProfile(), ...user.value });else if (row.navigate === 'checkin') beginCheckin(row.event);else if (row.navigate === 'forum') { forumWorkTarget.value = row;void go('forum'); } }

const approved = computed(() => user.value?.status === 'approved');
const { eventView, eventViews, filteredEvents: listEvents, upcoming, eventState, canCancelSignup, signupLabel, canSignup, refreshClock } = useEventDiscovery(() => events.value, () => filter.value, () => search.value);
watch(events, rows => {
  if (screen.value !== 'event') return;
  const row = rows.find(item => item.id === selected.value.id);
  if (row) {
    selected.value = row;
    return;
  }
  ++screenGeneration;
  selected.value = {};
  screen.value = '';
  if (user.value) toast('该活动已撤下，请查看其他活动');
}, { flush: 'sync' });
const { rows: listPosts, progress: helpFilter, district: helpDistrict } = useHelpDiscovery(() => posts.value, () => filter.value, () => search.value);
const visibleMembers = computed(() => members.value.filter(m => [m.name, m.hometown, m.district, m.industry].join(' ').includes(search.value)));
const hours = computed(() => signups.value.reduce((sum, s) => sum + Number(s.hours || 0), 0));
let loadGeneration = 0;
const scope = useRequestScope();
let screenGeneration = 0, disposed = false;
function fail(e: any) { error.value = e?.message || '操作失败，请稍后重试'; }
function toggle(key: string, event: any) { form.value[key] = Boolean(event.detail.value); }
function toast(title: string) { uni.showToast({ title, icon: 'none', duration: 2500 }); }
function expired() { workTarget.value = null;forumWorkTarget.value = null;lifeTarget.value = null; scope.invalidate();++screenGeneration;busy.value = false; ++loadGeneration; loading.value = false; user.value = null; contactTarget.value = null; chatTarget.value = null; signups.value = []; ownPosts.value = []; members.value = []; events.value = []; posts.value = []; notices.value = []; selected.value = {}; form.value = {}; screen.value = ''; }
async function load() {
  const generation = ++loadGeneration;
  const current = () => generation === loadGeneration;
  loading.value = true;error.value = '';
  try { if (user.value) { const me = await api('/auth/me'); if (!current()) return; user.value = me; if (me.mustChangePassword) { open('password', { oldPassword: '', newPassword: '' }); return; } }
    const data = await Promise.all([api('/home'), api('/events'), api('/posts'), api('/notices')]); if (!current()) return; [stats.value, events.value, posts.value, notices.value] = data;
    if (user.value && !user.value.mustChangePassword) { const data = await Promise.all([api('/my/signups'), api('/my/posts')]); if (!current()) return; [signups.value, ownPosts.value] = data; if (tab.value === 'directory' && approved.value) { const rows = await api('/members'); if (!current()) return; members.value = rows; } }
  } catch (e) { if (current()) fail(e); } finally { if (current()) loading.value = false; }
}
function open(kind: string, data: Row = {}) { ++screenGeneration; error.value = ''; screen.value = kind; form.value = { ...data }; uni.pageScrollTo({ scrollTop: 0, duration: 0 }); }
async function go(id: string) { if (id !== 'tasks') workTarget.value = null;if (id !== 'forum') forumWorkTarget.value = null;helpFilter.value = 'active';helpDistrict.value = ''; ++screenGeneration; if (id !== 'checkin') checkinTarget.value = null; if (id !== 'chat') chatTarget.value = null; if (id !== 'contacts') contactTarget.value = null; screen.value = ''; tab.value = id; filter.value = '全部'; search.value = ''; eventView.value = 'all'; error.value = ''; uni.pageScrollTo({ scrollTop: 0, duration: 0 }); if (user.value?.mustChangePassword) return open('password', { oldPassword: '', newPassword: '' }); await load(); }
function searchHomeEvents(query:string) { void go('events');search.value=query; }

function join() { user.value ? go('account') : open('register', newProfile()); }
function needMember() { if (!user.value) { open('login', { username: '', password: '' }); return false; } if (!approved.value) { go('account'); toast('入会审核通过后即可参与'); return false; } return true; }
async function act(action: () => Promise<any>, text: string) {
  if (busy.value) return;const current = scope.capture(), screenVersion = screenGeneration;++loadGeneration;loading.value = false;busy.value = true;error.value = '';
  try { await action();if (!current()) return;if (screenVersion === screenGeneration) screen.value = '';toast(text);if (user.value?.mustChangePassword) open('password', { oldPassword: '', newPassword: '' });else await load(); }
  catch (e) { if (current() && screenVersion === screenGeneration) fail(e); }finally { if (current()) busy.value = false; }
}
async function authSubmit() { const current = scope.capture();await act(async () => { const result = await api('/auth/' + screen.value, 'POST', form.value);if (!current()) return;setToken(result.token);user.value = result.user;tab.value = 'account'; }, screen.value === 'register' ? '已提交入会申请' : '登录成功'); }
async function saveProfile() { const current = scope.capture();await act(async () => { const result = await api('/profile', 'PUT', { ...form.value, resubmit: user.value?.status === 'rejected' });if (current()) user.value = result; }, '资料已保存'); }
async function changePassword() { const current = scope.capture();await act(async () => { const result = await api('/auth/password', 'POST', form.value);if (!current()) return;setToken(result.token);user.value = result.user; }, '密码已更新'); }
async function logout() { const current = scope.capture();await act(async () => { await api('/auth/logout', 'POST');if (!current()) return;setToken('');expired();toast('已退出登录');await load(); }, '已退出登录'); }
function detail(kind: string, data: Row) { selected.value = data; open(kind); }
function signup() { if (!needMember()) return;refreshClock();if (!canSignup(selected.value)) { error.value = signupLabel(selected.value);return; }act(() => api('/events/' + selected.value.id + '/signup', 'POST'), '报名成功，期待相见'); }
function post() { if (needMember()) open('post', { title: '', category: '生活互助', content: '', contact: '', district: user.value?.district || '', validDays: 30 }); }
function confirm(path: string, content: string) { const current = scope.capture(), screenVersion = screenGeneration;uni.showModal({ title: '请确认', content, success: result => { if (result.confirm && current() && screenVersion === screenGeneration) act(() => api(path, 'POST'), '操作已完成'); } }); }
function phone() { uni.makePhoneCall({ phoneNumber: '13862597517' }); }
onMounted(async () => { const current = scope.capture(); uni.$on('session-expired', expired); if (getToken()) { try { const me = await api('/auth/me');if (!current()) return;user.value = me; }catch (e) { if (!current()) { if (!disposed && !getToken()) await load();return; }fail(e); } } if (user.value?.mustChangePassword) open('password', { oldPassword: '', newPassword: '' }); else await load(); });
onUnmounted(() => { disposed = true;++loadGeneration;uni.$off('session-expired', expired); });
onPullDownRefresh(async () => { await load(); uni.stopPullDownRefresh(); });
onLoad(options => { if (['railway','life','addressbook','appearance','display','talent','business'].includes(String(options?.section))) tab.value = String(options?.section); });
onShareAppMessage(() => ['talent','business'].includes(tab.value) ? ({ title: (tab.value === 'talent' ? '沭阳英才' : '沭商汇') + ' · 沭阳之家', path: '/pages/index/index?section=' + tab.value }) : tab.value === 'railway' ? ({ title: '一凡说高铁 · 淮新高铁专题', path: '/pages/index/index?section=railway' }) : ({ title: '沭阳之家 · 活动与互助', path: '/pages/index/index' }));
</script>

<template>
  <LoginSceneryMobile v-if="screen === 'login'"
    v-model:username="form.username" v-model:password="form.password"
    :active="foreground" :busy="busy" :error="error"
    @submit="authSubmit" @apply="open('register', newProfile())" @help="phone"
    @back="open('')" @home="go('home')"/>
  <view v-else :class="['page','skin-surface','skin-' + appearance.skin.value, { 'custom-skin': appearance.skin.value !== 'classic', 'home-page': tab === 'home' && !screen }]">
    <AppearancePickerMobile :value="appearance.choice.value" :notice="appearance.notice.value" :show-back="tab !== 'home' && !screen" @select="appearance.select" @back="go('home')"/>
    <BroadcastBannerMobile :key="broadcast ? broadcast.id + ':' + broadcast.revision : 'none'" :row="broadcast" :count="broadcasts.length" :error="broadcastError" :loading="broadcastLoading" @dismiss="dismissBroadcast" @next="nextBroadcast" @refresh="refreshBroadcasts"/>
    <RailwayCelebrationMobile :active="tab === 'home' && !screen && foreground" @open="go('railway')"/>
    <view v-if="error" class="error"><text>{{ error }}</text><button class="text-button" @click="load">重新加载</button></view>
    <view v-if="loading" class="loading">正在加载…</view>
    <template v-if="!screen">
      <view v-if="user && tab === 'account'" class="panel work-entry"><view class="section-title">我的事项</view><view class="meta">{{ workSummary && !summaryError ? '有 ' + workSummary.action + ' 件事需要你处理' : '报名、订单与互助进度，一处查看' }}</view><button class="primary" @click="go('tasks')">查看我的事项</button><button v-if="canWorkManage" class="outline" @click="go('queue')">管理待办总览</button></view><HomeLandingMobile :foreground="foreground" v-if="tab === 'home'" :user="user" :events="upcoming" :notices="notices" :stats="stats" :pending="workSummary?.action" :staff="canWorkManage" @navigate="go" @join="join" @detail="detail" @search="searchHomeEvents"/>
      <view v-if="tab === 'chat' || tab === 'notifications' || tab === 'assistant'" class="work-message-tabs"><button :class="tab === 'assistant' ? 'primary' : 'outline'" @click="go('assistant')">AI 助手</button><button :class="tab === 'chat' ? 'primary' : 'outline'" @click="go('chat')">聊天 {{ unread || '' }}</button><button :class="tab === 'notifications' ? 'primary' : 'outline'" @click="go('notifications')">业务通知 {{ workSummary?.unread || '' }}</button></view><WorkMobile v-if="['tasks','notifications','queue'].includes(tab)" :user="user" :mode="tab === 'notifications' ? 'notices' : tab === 'queue' ? 'manage' : 'mine'" :target="workTarget" @updated="workChanged" @navigate="workNavigate" @join="join"/><AppearanceMobile v-if="tab === 'appearance'" :theme="appearance.choice.value" :error="appearance.notice.value" @change="appearance.select"/><AddressBookMobile v-if="tab === 'addressbook'" :user="user" @join="join" @chat="chatMember" @contact="contactMember" @profile="open('profile', { ...newProfile(), ...user })"/><DisplayMobile v-if="tab === 'display'" :user="user" :foreground="foreground"/><LifeMobile v-if="tab === 'life'" :user="user" :target="lifeTarget" @clear-target="lifeTarget=null" @join="go('account')" @navigate="go" @contact="chatMember"/><BroadcastManagerMobile v-if="tab === 'broadcasts'" :user="user" @updated="refreshBroadcasts"/><BusinessFilesMobile v-if="tab === 'files'" :user="user"/><RailwayMobile v-if="tab === 'railway'" :user="user" :notices="notices" @join="join"/><GalleryMobile v-if="tab === 'gallery'" :user="user" @share="go('forum')"/><ShopMobile v-if="tab === 'shop'" :user="user" :foreground="foreground" @join="join"/><CheckinMobile v-if="tab === 'checkin'" :user="user" :target="checkinTarget" @join="join"/><AiAssistantMobile v-if="tab === 'assistant'" :user="user" @join="join"/><ChatMobile v-if="tab === 'chat'" :user="user" :target="chatTarget" :foreground="foreground" @clear-target="chatTarget = null" @join="join"/><SupportMobile v-if="tab === 'crowdfunding' || tab === 'contacts'" :mode="tab === 'crowdfunding' ? 'crowdfunding' : 'contacts'" :user="user" :target="contactTarget" @clear-target="contactTarget = null" @join="join"/><EngagementMobile v-if="tab === 'ads' || tab === 'polls'" :mode="tab === 'ads' ? 'ads' : 'polls'" :user="user" @join="join"/><ForumMobile v-if="tab === 'forum'" :user="user" :focus="forumWorkTarget" @join="join"/><CommunityMobile v-if="tab === 'resources'" mode="resources" :user="user" @join="join"/><template v-if="tab === 'events'"><view class="title">乡情活动</view><button class="primary" @click="open('eventProposals')">＋ 发起活动／我的申请</button><MobileAds placement="events"/><view class="intro">查看活动安排、报名和签到信息。</view><view class="pill-row"><text v-for="category in ['全部', ...eventCategories]" :key="category" :class="['pill', { active: filter === category }]" @click="filter = category">{{ category }}</text></view><input v-model="search" class="search" placeholder="搜索活动、地点" maxlength="80"/><view class="event-status-filters"><button v-for="item in eventViews.filter(item => item.id !== 'mine' || approved)" :key="item.id" class="outline" :class="{ active: eventView === item.id }" @click="eventView = item.id">{{ item.label }}</button></view><view class="intro">找到 {{ listEvents.length }} 场活动</view><view v-if="!loading && !error && !listEvents.length" class="empty">暂时没有匹配的活动<button v-if="search || filter !== '全部' || eventView !== 'all'" class="outline" @click="search = ''; filter = '全部'; eventView = 'all'">清除筛选</button></view><view v-for="event in listEvents" :key="event.id" class="panel" @click="detail('event', event)"><view class="row"><text class="tag">{{ event.category }}</text><text class="muted">{{ eventState(event) }}</text></view><text class="card-title">{{ event.title }}</text><view class="meta">{{ formatTime(event.startsAt) }} · 北京时间</view><view class="meta">{{ event.location }}</view><view class="post-excerpt">{{ event.description }}</view><view class="card-actions"><text class="muted">{{ event.registered }}/{{ event.capacity }} 人报名</text><text class="link">{{ event.mySignup ? '已报名 · 查看' : '查看详情 →' }}</text></view></view></template>
      <ShowcaseMobile v-if="tab === 'talent' || tab === 'business'" :key="tab" :kind="tab === 'business' ? 'business' : 'talent'" :user="user" @manage="go(tab === 'business' ? 'businessManage' : 'talentManage')"/>
      <ShowcaseManagerMobile v-if="tab === 'talentManage' || tab === 'businessManage'" :key="tab" :kind="tab === 'businessManage' ? 'business' : 'talent'" :user="user" @browse="go(tab === 'businessManage' ? 'business' : 'talent')"/>
      <view v-if="tab === 'account' && user" class="panel"><view class="section-title">人物与企业</view><view class="button-row"><button class="outline" @click="go('talent')">沭阳英才</button><button class="outline" @click="go('business')">沭商汇</button></view><view v-if="canManageShowcases(user)" class="button-row"><button class="primary" @click="go('talentManage')">沭阳英才管理</button><button class="primary" @click="go('businessManage')">沭商汇管理</button></view></view>
      <template v-if="tab === 'community'"><view class="title">互助广场</view><view class="intro">互通有无，守望相助。</view><button class="primary" @click="post">＋ 发布互助信息</button><view class="divider"/><view class="pill-row"><text v-for="category in ['全部', ...postCategories]" :key="category" :class="['pill', { active: filter === category }]" @click="filter = category">{{ category }}</text></view><input v-model="search" class="search" placeholder="搜索互助信息" maxlength="80"/><view class="work-message-tabs"><button v-for="option in [{ id:'active',label:'仍有效' },{id:'all',label:'全部'},...Object.entries(helpProgress).map(([id,label]) => ({id,label}))]" :key="option.id" :class="helpFilter === option.id ? 'primary' : 'outline'" @click="helpFilter = option.id">{{ option.label }}</button></view><input v-model="helpDistrict" class="search" aria-label="筛选互助片区" placeholder="筛选片区，如苏州吴中" maxlength="50"/><view class="meta">找到 {{ listPosts.length }} 条互助</view><view v-if="!listPosts.length" class="empty">暂无符合条件的互助，请调整筛选。</view><view v-for="item in listPosts" :key="item.id" class="panel" @click="detail('postDetail', item)"><text class="tag">{{ item.category }} · {{ helpProgress[item.progressState || 'open'] }}</text><view v-if="item.district" class="meta">{{ item.district }}</view><text class="card-title">{{ item.title }}</text><view class="post-excerpt">{{ item.content }}</view><view class="card-actions"><text class="muted">{{ item.authorName }}</text><text class="link">查看详情 →</text></view></view></template>
      <template v-if="tab === 'directory'"><view class="title">会员名录</view><view class="intro">仅展示自愿公开资料的会员。</view><view v-if="!approved" class="empty">名录仅对已审核会员开放<button class="primary" @click="join">{{ user ? '查看入会状态' : '申请加入' }}</button></view><template v-else><input v-model="search" class="search" placeholder="姓名、家乡、行业" maxlength="80"/><view v-if="!visibleMembers.length" class="empty">暂时没有公开的会员资料</view><view v-for="member in visibleMembers" :key="member.id" class="panel"><view class="row"><text class="profile-name">{{ member.name }}</text><text v-if="member.volunteer" class="tag">志愿意向</text></view><view class="meta">{{ member.hometown }} · {{ member.district }}</view><view class="meta">{{ member.industry }}</view><view class="prose">{{ member.bio }}</view><view v-if="member.phone" class="notice-line">联系方式：{{ member.phone }}</view><button v-if="member.id !== user?.id" class="primary" @click="chatMember(member)">站内聊聊</button><button v-if="member.id !== user?.id" class="outline" @click="contactMember(member)">申请交换联系方式</button></view></template></template>
      <template v-if="tab === 'notices'"><view class="title">社区公告</view><view class="intro">家乡文化 · 平台公告</view><view v-if="!notices.length" class="empty">暂无公告。</view><view v-for="notice in notices.filter(n => n.status === 'published')" :key="notice.id" class="panel" @click="detail('noticeDetail', notice)"><text class="tag">{{ notice.category }}</text><text class="card-title">{{ notice.title }}</text><view class="post-excerpt">{{ notice.content }}</view><view class="meta">{{ formatTime(notice.createdAt) }}</view></view></template>
      <template v-if="tab === 'about'"><view class="title">远离故土，却不远离家乡</view><view class="intro">以乡音牵起乡愁，以乡情温暖他乡。</view><view class="panel"><view class="prose">苏州沭阳之家由一凡小哥（周学超）发起，扎根苏州，是民间自发组建、无官方注册、不属于社团组织、非商业盈利的乡情交流群体。

面向所有在苏州生活、务工、打拼、创业的沭阳老乡，兼顾普通在外工作者、青年创业者。没有身份高低，没有职位门槛。

乡情交友 · 互助发展 · 信息共享 · 文化传承 · 公益慈善

线下活动地：苏州市木渎镇兵圣路200号。活动场地、水电及基础设施由沭阳老乡陈军无偿公益提供。日常运营及活动服务由热心乡情志愿者义务承担。</view><button class="outline" @click="phone">联系平台：13862597517</button></view><image class="poster" src="/static/introduction.jpg" mode="widthFix"/><view class="panel"><view class="prose">{{ agreement }}</view></view></template>
      <template v-if="tab === 'account'"><view v-if="!user" class="member-welcome"><view class="member-welcome-mark"><image src="/static/logo.png" mode="aspectFit"/></view><view class="member-welcome-eyebrow">一份乡情，从这里相连</view><view class="member-welcome-title">欢迎加入沭阳之家</view><view class="member-welcome-copy">登录，看看你的会员卡与参与记录。<br/>第一次来，也欢迎成为家里的一员。</view><view class="member-welcome-benefits"><text>电子会员卡</text><text>乡情活动</text><text>志愿服务</text></view><view class="member-welcome-actions"><button class="primary" @click="open('login', { username: '', password: '' })">登录账号</button><button class="outline" @click="join">申请入会</button></view><view class="member-welcome-note">自愿加入，个人资料默认不公开。</view></view><template v-else><view class="membership"><view class="row"><image src="/static/logo.png" class="logo" mode="aspectFit"/><text>沭阳之家 · 电子会员卡</text></view><text class="card-name">{{ user.name }}</text><text class="tag">{{ statusNames[user.status] }} · {{ roleNames[user.role] }}</text><view class="divider"/><view class="muted">会员编号</view><text class="member-number">{{ user.memberNo || '审核通过后生成' }}</text></view><MemberCardQrMobile :user="user"/><view v-if="user.status !== 'approved'" class="notice-line">{{ user.status === 'pending' ? '申请已提交，请等待志愿团队审核。' : '申请已退回：' + user.reviewNote + '。请编辑资料后重新提交。' }}</view><view class="stats"><view><text class="hours">{{ signups.filter(s => s.status !== 'cancelled').length }}</text><text class="stat-label">活动报名</text></view><view><text class="hours">{{ hours }}</text><text class="stat-label">志愿服务 / 小时</text></view><view><text class="hours">{{ ownPosts.length }}</text><text class="stat-label">互助发布</text></view></view><view class="button-row"><button class="small" @click="go('life')">生活服务</button><button class="outline small" @click="open('profile', { ...newProfile(), ...user })">编辑资料</button><button class="outline small" @click="open('password', { oldPassword: '', newPassword: '' })">修改密码</button><button class="outline small" @click="logout()">退出</button></view><view class="button-row"><button class="small" @click="go('directory')">老乡名录</button><button class="small" @click="go('notices')">家乡公告</button><button class="small" @click="go('about')">关于我们</button></view><view v-if="user.status === 'approved' && ['superadmin', 'admin', 'organizer'].includes(user.role)" class="button-row"><button class="primary" @click="go('files')">文件与打印</button><button v-if="canBroadcast(user)" class="outline" @click="go('broadcasts')">全站广播</button></view><view v-if="user.role !== 'member'" class="safe-note">会员审核、活动发布与签到等管理操作，请使用沭阳之家电脑或手机网页的管理工作台。</view><view class="button-row"><button v-if="forumEnabled" class="small" @click="go('forum')">我的论坛话题</button><button class="small" @click="go('polls')">会员投票</button><button class="small" @click="go('ads')">广告申请</button><button class="small" @click="go('resources')">我的资源与交换</button></view><view class="button-row"><button class="small" @click="go('crowdfunding')">我的众筹与支持</button><button class="small" @click="go('contacts')">联系方式交换</button></view><view class="section-title">我的活动</view><view v-if="!signups.length" class="empty">还没有报名活动，下一次相聚见。</view><view v-for="row in signups" :key="row.id" class="panel"><text class="tag">{{ statusNames[row.status] }}{{ row.hours ? ' · ' + row.hours + '小时' : '' }}</text><text class="card-title">{{ row.event.title }}</text><view class="meta">{{ formatTime(row.event.startsAt) }} · {{ row.event.location }}</view><button v-if="canCancelSignup(row)" class="text-button" @click="confirm('/events/' + row.eventId + '/cancel-signup', '确认取消本次活动报名？')">取消报名</button><view v-else-if="row.status === 'registered'" class="muted">活动已开始，取消参与请联系组织者。</view></view><view class="section-title">我的互助</view><view v-if="!ownPosts.length" class="empty">暂未发布互助信息</view><view v-for="item in ownPosts" :key="item.id" class="panel"><text class="tag">{{ statusNames[item.status] }}</text><text class="card-title">{{ item.title }}</text><view class="meta">{{ item.reviewNote || item.category }} · {{ helpProgress[item.progressState || 'open'] }}</view><button class="text-button" @click="showTask(item)">进度／修改</button><button v-if="item.status !== 'closed'" class="text-button" @click="confirm('/posts/' + item.id + '/close', '确认关闭这条互助信息？')">关闭信息</button></view></template></template>
    </template>
    <template v-else><button class="detail-back" :disabled="busy" @click="screen = ''; error = ''">← 返回</button><view class="form-page">
      <template v-if="screen === 'eventProposals'"><EngagementMobile mode="activities" :user="user" @join="join" @updated="load"/></template>
      <template v-if="screen === 'register' || screen === 'profile'"><view class="form-title">{{ screen === 'register' ? '成为沭阳之家的一员' : '完善我的资料' }}</view><view class="intro">填写一点关于你的信息。默认不公开。</view><view class="field"><text class="field-label">姓名（必填）</text><input v-model="form.name" maxlength="30"/></view><view v-if="screen === 'register'" class="field"><text class="field-label">手机号（必填）</text><input v-model="form.phone" type="number" maxlength="11"/></view><view class="field"><text class="field-label">家乡乡镇（必填）</text><input v-model="form.hometown" maxlength="50" placeholder="如：沭阳 · 沭城街道"/></view><view class="field"><text class="field-label">现居地区（必填）</text><input v-model="form.district" maxlength="50" placeholder="如：苏州 · 吴中区"/></view><view class="field"><text class="field-label">行业 / 职业（选填）</text><input v-model="form.industry" maxlength="50"/></view><view v-if="screen === 'register'" class="field"><text class="field-label">设置密码（至少12位，包含字母和数字）</text><input v-model="form.password" password maxlength="128"/></view><view class="field"><text class="field-label">一句话介绍自己（选填）</text><textarea v-model="form.bio" maxlength="300"/></view><view class="checkbox-row"><text class="switch-label">我愿意参与志愿服务</text><switch :checked="form.volunteer" color="#174d6b" @change="toggle('volunteer', $event)"/></view><view class="checkbox-row"><text class="switch-label">向已审核会员公开名录资料</text><switch :checked="form.directoryVisible" color="#174d6b" @change="toggle('directoryVisible', $event)"/></view><view class="checkbox-row"><text class="switch-label">在公开名录同时展示手机号</text><switch :checked="form.phoneVisible" color="#174d6b" @change="toggle('phoneVisible', $event)"/></view><view class="safe-note">{{ privacy }}</view><view class="safe-note">{{ agreement }}</view><view v-if="screen === 'register'" class="checkbox-row"><text class="switch-label">我已阅读并同意以上隐私说明及参与约定</text><switch :checked="form.consent" color="#174d6b" @change="toggle('consent', $event)"/></view><button class="primary" :disabled="busy" @click="screen === 'register' ? authSubmit() : saveProfile()">{{ busy ? '正在提交…' : screen === 'register' ? '提交入会申请' : user?.status === 'rejected' ? '保存并重新申请' : '保存资料' }}</button></template>
      <template v-if="screen === 'password'"><view class="form-title">修改密码</view><view v-if="user?.mustChangePassword" class="notice-line">请先修改管理员设置的初始密码。</view><view class="field"><text class="field-label">原密码</text><input v-model="form.oldPassword" password maxlength="128"/></view><view class="field"><text class="field-label">新密码（至少12位，包含字母和数字）</text><input v-model="form.newPassword" password maxlength="128"/></view><button class="primary" :disabled="busy" @click="changePassword()">更新密码</button></template>
      <template v-if="screen === 'event'"><text class="tag">{{ selected.category }} · {{ eventState(selected) }}</text><text class="card-title">{{ selected.title }}</text><view class="meta">{{ formatTime(selected.startsAt) }} — {{ formatTime(selected.endsAt) }}（北京时间）</view><view class="meta">{{ selected.location }}</view><view class="prose content-text">{{ selected.description }}</view><view class="meta">{{ selected.registered }}/{{ selected.capacity }}人报名 · 自愿参与</view><button class="primary" :disabled="busy || !canSignup(selected)" @click="signup">{{ signupLabel(selected) }}</button><button v-if="selected.mySignup" class="outline" @click="beginCheckin(selected)">地点签到／扫一扫</button></template>
      <template v-if="screen === 'post'"><view class="form-title">发布互助信息</view><view class="field"><text class="field-label">标题（2–80字）</text><input v-model="form.title" maxlength="80"/></view><view class="field"><text class="field-label">分类</text><picker :range="postCategories" @change="form.category = postCategories[Number($event.detail.value)]"><view class="outline small">{{ form.category }} ▾</view></picker></view><view class="field"><text class="field-label">具体内容（10–3000字）</text><textarea v-model="form.content" maxlength="3000" placeholder="说明你的需求或可提供的帮助，请勿在正文填写敏感信息"/></view><view class="field"><text class="field-label">所在片区</text><input v-model="form.district" maxlength="50" placeholder="无需详细住址"/></view><view class="field"><text class="field-label">有效期</text><picker :range="['7天','30天','90天']" :value="[7,30,90].indexOf(form.validDays)" @change="form.validDays = [7,30,90][Number($event.detail.value)]"><view class="picker-value">{{ form.validDays }}天 ▾</view></picker></view><view class="field"><text class="field-label">联系方式（选填，仅已审核会员可见）</text><input v-model="form.contact" maxlength="80"/></view><view class="safe-note">内容审核通过后公开展示，请勿发布未经核实的招聘、投资或收费信息。</view><button class="primary" :disabled="busy" @click="act(() => api('/posts', 'POST', form), '已提交审核')">提交审核</button></template>
      <template v-if="screen === 'postDetail' || screen === 'noticeDetail'"><text class="tag">{{ selected.category }}</text><text class="card-title">{{ selected.title }}</text><view class="prose content-text">{{ selected.content }}</view><view class="meta">{{ selected.authorName || '沭阳之家' }} · {{ formatTime(selected.createdAt) }}</view><view v-if="screen === 'postDetail'" class="notice-line">{{ helpProgress[selected.progressState || 'open'] }} · {{ selected.district }}<view v-if="selected.expiresAt">有效期至 {{ formatTime(selected.expiresAt) }}</view><view v-if="selected.resolutionNote">{{ selected.resolutionNote }}</view><button v-if="selected.authorId === user?.id" class="outline" @click="showTask(selected)">更新进度／修改信息</button></view><view v-if="screen === 'postDetail'" class="notice-line">{{ selected.contact ? '联系方式：' + selected.contact : approved ? '发布者未填写联系方式' : '联系方式仅向已审核会员展示' }}</view></template>
      <template v-if="screen === 'privacy'"><view class="form-title">隐私说明与参与约定</view><view class="prose content-text">{{ privacy }}</view><view class="prose content-text">{{ agreement }}</view><view class="muted">版本：2026-10-27</view></template>
    </view></template>
    <view class="footer">沭阳之家 · 公益交流 · 自愿参与<button class="text-button" @click="open('privacy')">隐私与参与约定</button></view>
  </view>
  <view v-if="screen !== 'login'" :class="['bottom-nav','skin-surface','skin-' + appearance.skin.value, { 'custom-skin': appearance.skin.value !== 'classic' }]"><button v-for="item in [{ id: 'home', label: '首页' }, { id: 'events', label: '活动' }, { id: 'community', label: '互助' }, { id: 'account', label: '我的' }, { id: 'chat', label: '消息' }]" :key="item.id" :class="{ active: (tab === item.id || item.id === 'chat' && ['notifications','assistant'].includes(tab)) && !screen }" @click="go(item.id)"><text class="nav-dot"/>{{ item.label }}<text v-if="item.id === 'chat' && (unread + (workSummary?.unread || 0))" class="unread-badge">{{ unread + (workSummary?.unread || 0) > 99 ? '99+' : unread + (workSummary?.unread || 0) }}</text></button></view>
</template>

<style scoped>
.event-status-filters{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:16px 0}.event-status-filters button{margin:0;padding:10px 14px;min-height:44px}.event-status-filters .active{background:#243f55;color:white;border-color:#243f55}.event-status-filters span{font-size:14px;color:#5f7078}
</style>

<style scoped>
.work-entry button{margin-top:20rpx;min-height:44px}.work-message-tabs{display:flex;gap:14rpx;flex-wrap:wrap;margin:24rpx 0}.work-message-tabs button{margin:0;min-height:44px;font-size:26rpx;padding:14rpx 24rpx}
</style>

<style scoped>
.home-notice{display:block;width:100%;text-align:left;white-space:normal;line-height:1.6}.home-notice .card-title{margin:10px 0;font-size:16px}.shortcuts button{border-radius:10px;box-shadow:none}.railway-entry{border-radius:10px}
</style>
