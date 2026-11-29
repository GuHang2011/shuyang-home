// Browser-only sample data. This module is never loaded by the production build.
import { demoShop, upgradeShopOrders, orderWork, orderWorkActions } from './demo-shop.mjs';
import { demoExtensions } from './demo-extensions.mjs';
export const demoSchema = 1;
const now = () => new Date().toISOString();
const date = days => new Date(Date.now() + days * 86400000).toISOString();
const id = prefix => prefix + '-' + crypto.randomUUID();
const fail = message => { throw new Error(message); };
export const demoForumBoards = ['乡情闲聊', '苏州生活', '创业交流', '家乡故事', '淮新高铁'];
const railwayTypes = ['进展讨论', '站点与接驳', '返乡出行', '资料分享', '提问求证'];
const forumText = (body, key, min, max) => {
  if (body[key] != null && typeof body[key] !== 'string') fail('字段格式错误：' + key);
  const value = (body[key] || '').trim();if (value.length < min || value.length > max) fail('请检查字段长度：' + key);return value;
};
function railwayMetadata(body) {
  if (body.category !== '淮新高铁') return {};
  const discussionType = forumText(body, 'discussionType', 0, 40) || '进展讨论';
  if (!railwayTypes.includes(discussionType)) fail('请选择有效的高铁话题类型');
  const sourceName = forumText(body, 'sourceName', 0, 100), sourceUrl = forumText(body, 'sourceUrl', 0, 1000);
  if (!!sourceName !== !!sourceUrl) fail('来源名称与原文链接请一起填写');
  if (sourceUrl) {
    try { const url = new URL(sourceUrl);if (!/^https?:\/\//.test(sourceUrl) || !['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || /[\\\s<>\u0000-\u001f]/.test(sourceUrl)) throw Error(); }
    catch { fail('原文链接须为有效的http或https地址，不可包含账号信息'); }
  }
  return { discussionType, sourceName, sourceUrl };
}
/** Add this release's samples once without replacing existing records or photos. */
export function upgradeDemoState(state) {
  upgradeShopOrders(state);
  if (state.eventSignupVersion !== 1) {
    // Previous releases appended a new row each time a member rejoined an event.
    const latest = new Map();
    for (const row of state.signups || []) {
      const key = JSON.stringify([row.eventId, row.userId]);
      const previous = latest.get(key);
      if (!previous || previous.status === 'cancelled' || row.status !== 'cancelled') latest.set(key, row);
    }
    state.signups = [...latest.values()];
    const cancelledEvents = new Set((state.events || []).filter(event => event.status === 'cancelled').map(event => event.id));
    for (const row of state.signups) {
      if (row.status === 'registered' && cancelledEvents.has(row.eventId)) row.status = 'cancelled';
    }
    state.eventSignupVersion = 1;
  }
  const byTopic = new Map();
  for (const reply of state.replies || []) {
    if (!byTopic.has(reply.topicId)) byTopic.set(reply.topicId, []);
    byTopic.get(reply.topicId).push(reply);
  }
  for (const replies of byTopic.values()) {
    replies.sort((a,b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0) || a.id.localeCompare(b.id));
    const reserved = new Set(), unnumbered = new Set();
    for (const reply of replies) {
      if (!Number.isSafeInteger(reply.floor) || reply.floor < 1 || reserved.has(reply.floor)) unnumbered.add(reply);
      else reserved.add(reply.floor);
    }
    let last = 0;
    for (const reply of replies) {
      if (unnumbered.has(reply)) {
        do { last++; } while (reserved.has(last));
        reply.floor = last;
      } else last = Math.max(last, reply.floor);
    }
  }
  if (state.railwayForumVersion === 1) return state;
  const common = { category:'淮新高铁', authorId:'demo-admin', authorName:'演示管理员', status:'approved', photos:[], audio:null, pinned:false, hot:false, promotionRevision:0, replyCount:0, locked:false, createdAt:now() };
  const samples = [
    { id:'demo-rail-rules', title:'先核对来源，再参与讨论（演示版规）', discussionType:'资料分享', content:'本帖为演示版规。分享进展时请附来源名称和原文链接；区分规划、批复、开工与通车，不把个人猜测写成确定消息。以下链接是官方信息入口，不是项目批复文件。', sourceName:'江苏省交通运输厅（官方信息入口）', sourceUrl:'https://jtyst.jiangsu.gov.cn/', pinned:true, hot:true, promotionRevision:1 },
    { id:'demo-rail-transfer', title:'你更关心哪些站点接驳问题？（演示）', discussionType:'站点与接驳', content:'这是一条演示讨论：接驳公交、候车环境、家到车站的交通，你最关心哪一项？请分享需求与想法。这里不代表已公布的车站选址或接驳方案。', sourceName:'', sourceUrl:'', hot:true, promotionRevision:1 },
    { id:'demo-rail-travel', title:'返乡前，怎样核对车站和换乘时间？（演示）', discussionType:'返乡出行', content:'这是一条演示经验帖。实际出行请在12306核对日期、车站全名和可售车次，给接驳和进站预留时间。此帖不提供淮新高铁开通日期或虚构车次。', sourceName:'铁路12306（出行查询入口）', sourceUrl:'https://www.12306.cn/' }
  ];
  state.topics ||= [];for (const sample of samples) if (!state.topics.some(row => row.id === sample.id)) state.topics.push({ ...common, ...sample });
  state.forumRestrictions ||= [];state.memberBlocks ||= [];state.railwayForumVersion = 1;return state;
}
export function createDemoState() {
  const profile = { status: 'approved', enabled: true, hometown: '江苏沭阳', district: '苏州吴中', industry: '社区服务', bio: '这是虚构的演示资料。', volunteer: true, directoryVisible: true, phoneVisible: false, mustChangePassword: false, forumBoards: [], createdAt: now() };
  return upgradeDemoState({
    schema: demoSchema,
    users: [{ ...profile, id: 'demo-member', username: 'demo', name: '演示会员', phone: '13800000001', memberNo: 'DEMO001', role: 'member' }, { ...profile, id: 'demo-admin', username: 'admin', name: '演示管理员', phone: '13800000002', memberNo: 'DEMO002', role: 'superadmin' }, { ...profile, id: 'demo-pending', username: 'new', name: '待审核演示会员', phone: '13800000003', memberNo: '', role: 'member', status: 'pending' }],
    events: [{ id: 'demo-event', title: '周末老乡交流会（演示）', category: '乡情聚会', location: '演示社区活动室', content: '这是一场虚构活动，用于体验报名、取消报名和管理名单。请勿据此实际前往。', description: '认识身边的老乡，分享生活经验。此活动仅用于演示。', startsAt: date(7), endsAt: date(7.1), capacity: 30, hours: 2, registered: 0, status: 'published', createdAt: now() }, { id: 'demo-volunteer', title: '社区清洁志愿活动（演示）', category: '公益志愿', location: '演示社区广场', content: '用于体验公益活动报名与志愿时长记录。此活动不实际举办。', description: '一起体验志愿活动报名。', startsAt: date(10), endsAt: date(10.1), capacity: 20, hours: 2, registered: 0, status: 'published', createdAt: now() }],
    signups: [],
    posts: [{ id: 'demo-help', authorId: 'demo-admin', authorName: '演示管理员', title: '初到苏州，欢迎分享生活经验', category: '生活互助', content: '演示互助信息：可以发布一条求助，再切换管理员体验审核。所有内容只保存在此浏览器。', district: '苏州吴中', status: 'approved', progressState: 'open', validDays: 30, expiresAt: date(30), createdAt: now(), revision: 1 }],
    notices: [{ id: 'demo-notice', title: '欢迎体验沭阳之家', category: '平台公告', content: '顶部可切换演示会员、管理员或游客。试试换肤、活动报名、论坛拍照、相册和聊天；点击重置可以恢复初始样例。', status: 'published', createdAt: now() }],
    topics: [{ id: 'demo-topic', authorId: 'demo-admin', authorName: '演示管理员', title: '第一次来，先和老乡打个招呼', category: '乡情闲聊', content: '这是演示话题，可以试试发帖、上传照片和回复。演示内容只保存在当前浏览器。', photos: [], audio: null, status: 'approved', pinned: true, hot: true, promotionRevision: 1, replyCount: 0, locked: false, createdAt: now() }, { id: 'demo-topic-life', authorId: 'demo-member', authorName: '演示会员', title: '在苏州生活，你有哪些小经验？', category: '苏州生活', content: '分享通勤、周末活动和生活经验。可以试试回复、热帖筛选和管理审核。', photos: [], audio: null, status: 'approved', pinned: false, hot: true, promotionRevision: 0, replyCount: 0, locked: false, createdAt: now() }],
    replies: [],
    albums: [{ id: 'demo-album', title: '乡情记忆（演示相册）', date: new Date().toISOString().slice(0, 10), location: '演示活动', description: '切换管理员后，可以拍摄照片并添加到相册。', status: 'published', count: 0 }], photos: [],
    products: [{ id: 'demo-product', title: '家乡风味礼盒（演示）', category: '家乡美食', specification: '演示礼盒一份', origin: '江苏沭阳', seller: '演示供货商', sellerContact: '仅供演示，无实际销售', priceCents: 3900, shippingCents: 0, stock: 20, images: [], status: 'published', description: '体验下单与管理员确认流程，不会产生真实订单或付款。', afterSales: '此商品仅为虚构样例，不实际销售或发货。', createdAt: now() }], orders: [],
    rooms: [{ id: 'demo-room', type: 'group', title: '老乡体验群', ownerId: 'demo-admin', description: '仅限本机体验，不与其他访客联机', status: 'active', memberCount: 2, joined: true, sequence: 1, unread: 0, lastRead: 0, peerAvailable: true, updatedAt: now() }],
    messages: [{ id: 'demo-message', roomId: 'demo-room', senderId: 'demo-admin', senderName: '演示管理员', content: '欢迎！试试发送文字、表情或拍照。这些内容只留在你的浏览器中。', sequence: 1, createdAt: now(), recalled: false }],
    broadcasts: [{ id: 'demo-broadcast', title: '在线体验版', content: '这是独立演示环境。样例资料与操作仅保存在当前浏览器，可随时重置。', status: 'published', startsAt: date(-1), endsAt: date(365), revision: 1, audio: null, createdAt: now() }],
    media: {}, polls: [], resources: [], audit: []
  });
}
const pick = (rows, key) => rows.find(row => row.id === key) || fail('演示记录不存在，请刷新或重置演示数据');
export const stickerPacks = [{ id: 'demo', name: '乡情问候', stickers: [{ id: 'demo-hello', label: '老乡好' }, { id: 'demo-great', label: '赞一个' }, { id: 'demo-cheer', label: '加油' }] }];
const mediaView = row => row ? { id: row.id, name: row.name, size: row.size, contentType: row.type, type: row.type.startsWith('image/') ? 'image' : row.type.startsWith('audio/') ? 'audio' : row.type.startsWith('video/') ? 'video' : 'file' } : null;
const broadcastView = row => ({ ...row, state: row.status !== 'published' ? row.status : Date.parse(row.endsAt) <= Date.now() ? 'expired' : Date.parse(row.startsAt) > Date.now() ? 'scheduled' : 'active' });

/** Return the same JSON data shapes as the application, with isolated local state. */
export async function demoRequest(state, request) {
  const url = new URL(request.url), path = url.pathname.replace(/^\/api/, ''), method = request.method, read = method === 'GET';
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, ''), actor = state.users.find(row => row.id === token);
  const member = () => actor?.enabled && actor.status === 'approved' ? actor : fail('请在顶部选择演示会员或管理员');
  const admin = () => actor?.role === 'superadmin' ? actor : fail('请切换到演示管理员体验此操作');
  const mine = rows => rows.filter(row => row.userId === actor?.id || row.authorId === actor?.id || row.buyerId === actor?.id);
  const eventView = row => ({ ...row, registered: state.signups.filter(s => s.eventId === row.id && s.status !== 'cancelled').length, mySignup: state.signups.find(s => s.eventId === row.id && s.userId === actor?.id && s.status !== 'cancelled') || null });
  const photoRefs = ids => (ids || []).map(key => mediaView(state.media[key])).filter(Boolean);
  const author = () => ({ authorId: member().id, authorName: actor.name, createdAt: now() });
  const moderates = board => !!actor?.enabled && actor.status === 'approved' && (['superadmin','admin','organizer'].includes(actor.role) || actor.role === 'moderator' && actor.forumBoards?.includes(board));
  const requireModerator = board => { if (!moderates(board)) fail('你没有该板块的管理权限'); };
  const restrictions = () => state.forumRestrictions || [];
  const blocks = () => state.memberBlocks || [];
  const canRead = board => !restrictions().some(r => r.active && r.userId === actor?.id && r.board === board && r.action === 'kick');
  const participate = (board, write) => { if (restrictions().some(r => r.active && r.userId === actor?.id && r.board === board && (write || r.action === 'kick'))) fail(write ? '你在该板块暂时不能发言，请联系管理员' : '你已被移出该板块，请联系管理员'); };
  const hiddenAuthor = authorId => blocks().some(r => r.active && r.ownerId === actor?.id && r.targetId === authorId);
  const blocked = authorId => blocks().some(r => r.active && (r.ownerId === actor?.id && r.targetId === authorId || r.targetId === actor?.id && r.ownerId === authorId));
  const forumVisible = (row, board = row.category) => row.status === 'approved' || row.authorId === actor?.id || moderates(board);
  const publicForumRow = (row, management) => {
    const view = { ...row };
    const staff = actor?.enabled && actor.status === 'approved' && ['superadmin','admin','organizer'].includes(actor.role);
    if (!management && !staff && actor?.id !== row.authorId) { delete view.reviewNote; delete view.reviewedBy; }
    return view;
  };
  const topicView = (row, management = false) => {
    const result = { ...publicForumRow(row, management), canModerate:moderates(row.category), replyCount:state.replies.filter(r => r.topicId === row.id && r.status === 'approved' && !hiddenAuthor(r.authorId)).length, pinned:row.status === 'approved' && !!row.pinned, hot:row.status === 'approved' && !!row.hot };
    if (row.status === 'deleted') { for (const key of ['discussionType','sourceName','sourceUrl','forwardedTopicId','audio','photos']) delete result[key];return result; }
    if (row.forwardedTopicId) {
      const source = state.topics.find(r => r.id === row.forwardedTopicId && r.status === 'approved' && canRead(r.category) && !hiddenAuthor(r.authorId));
      result.forwarded = source ? Object.fromEntries(['id','title','content','authorName','audio','photos','category','discussionType','sourceName','sourceUrl'].filter(key => key in source).map(key => [key,source[key]])) : { unavailable:true };
    }
    return result;
  };
  const replyView = (row, topic, management = false) => {
    const result = { ...publicForumRow(row, management), category:topic.category, canModerate:moderates(topic.category) };
    if (row.parentId) { const parent = state.replies.find(r => r.id === row.parentId && r.topicId === topic.id && r.status === 'approved' && !hiddenAuthor(r.authorId));result.quoted = parent ? Object.fromEntries(['floor','content','authorName','audio','photos'].filter(key => key in parent).map(key => [key,parent[key]])) : { unavailable:true }; }
    return result;
  };
  const workItems = manage => {
    const rows = [], add = (row, kind, kindLabel, title, stateLabel, section) => rows.push({ id: row.id, kind, kindLabel, title, state: stateLabel, section, createdAt: row.createdAt, updatedAt: row.createdAt, waitingSince: row.createdAt });
    if (manage && !demoForumBoards.some(moderates)) fail('你没有管理待办权限');
    if (manage && actor.role === 'superadmin') {
      state.users.filter(u => u.status === 'pending').forEach(u => add(u, 'user', '入会申请', u.name + '的入会申请', '待审核', 'action'));
    }
    const forumStates = {pending:'待审核', approved:'已通过', rejected:'已退回', hidden:'已下架', deleted:'已删除'};
    function addForumItem(row, topic, kind) {
      if (!topic) return;
      if (manage) {
        if (row.status !== 'pending' || !moderates(topic.category)) return;
      } else if (row.authorId !== actor?.id || !canRead(topic.category)) return;
      const isReply = kind === 'forum_reply';
      const section = manage ? 'action' : row.status === 'pending' ? 'waiting' : 'done';
      add(row, kind, isReply ? '论坛回帖' : '论坛主题', isReply ? '回帖：' + topic.title : topic.title, forumStates[row.status], section);
    }
    const topics = new Map(state.topics.map(t => [t.id, t]));
    for (const topic of state.topics) addForumItem(topic, topic, 'forum_topic');
    for (const reply of state.replies) addForumItem(reply, topics.get(reply.topicId), 'forum_reply');
    const orders = manage ? (['admin', 'superadmin'].includes(actor.role) ? state.orders : []) : mine(state.orders);
    for (const row of orders) {
      const work = orderWork(row, manage);
      if (work) add(row, 'order', '特产订单', row.title || row.productTitle, work.state, work.section);
    }
    if (!manage) for (const signup of mine(state.signups)) {
      const event = pick(state.events, signup.eventId);
      const ended = Date.parse(event.endsAt) <= Date.now();
      let label = '已报名';
      if (signup.status === 'checked_in') label = '已签到';
      else if (signup.status === 'cancelled' || event.status === 'cancelled') label = '已取消';
      else if (ended) label = '活动已结束';
      add(signup, 'signup', '活动报名', event.title, label, label === '已报名' ? 'upcoming' : 'done');
    }
    return rows;
  };
  const body = read || path === '/media/upload' ? {} : await request.json().catch(() => ({}));
  if (path === '/ai/status' && read) { member();return { available: true, demo: true, message: '本机示例已就绪，不连接真实模型', maxInput: 2000 }; }
  if (path === '/ai/messages' && method === 'POST') {
    member();
    if (body.consent !== true) fail('请先确认本机示例体验');
    const rows = body.messages;
    if (!Array.isArray(rows) || !rows.length || rows.length > 9 || rows.length % 2 === 0) fail('对话过长或顺序无效，请新建对话');
    let total = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i], role = i % 2 === 0 ? 'user' : 'assistant';
      if (!row || row.role !== role || typeof row.content !== 'string' || !row.content.trim() || row.content.trim().length > (role === 'user' ? 2000 : 6000)) fail('对话格式或长度无效');
      total += row.content.trim().length;
    }
    if (total > 16000) fail('对话内容过长，请新建对话');
    const question = rows[rows.length - 1].content;
    let content = '这是本机固定示例，未调用真实 AI。可以体验活动报名指引、活动邀请模板、拍照与表情说明、互助信息草稿。完整部署配置模型服务后，才能回答自由问题。';
    if (/报名|进度/.test(question)) content = '示例指引：进入「乡情活动」查看活动详情，选择报名；在「我的事项」查看报名状态。若需取消，请在活动开始前操作并核对结果。本助手没有读取你的实际报名记录。';
    else if (/邀请/.test(question)) content = '活动邀请示例（请核实后发布）：\n亲爱的老乡们，欢迎参加【活动名称】！\n时间：【日期与时间】\n地点：【地点】\n安排：【活动内容】\n费用：【费用说明】\n报名方式：【报名入口与截止日期】\n期待与大家相聚，共叙乡情。';
    else if (/照片|拍照|表情/.test(question)) content = '示例指引：在论坛、聊天或有管理权限的相册中点击「拍照」，允许摄像头访问，预览并确认后上传。聊天中打开表情面板选择表情，再点击发送。照片上传后仍需确认发帖、发送或添加到相册。';
    else if (/互助|草稿/.test(question)) content = '互助信息示例：\n标题：【简明说明需求】\n所在区域：【大致区域】\n需要的帮助：【具体需求】\n有效时间：【期限】\n补充说明：【已尝试的办法】\n请勿在公开内容中填写身份证、密码或详细住址。核实后到「老乡互助」自行提交审核。';
    return { content, demo: true, truncated: false };
  }
  const extra = demoExtensions(state, { path, method, body: read ? { query: url.searchParams } : body, actor, member, admin });
  if (extra !== undefined) return extra;
  if (path === '/demo/reset' && method === 'POST') return { reset: true };
  if (path === '/membership/card-code' && method === 'POST') {
    const user=member();if(!user.memberNo)fail('会员编号尚未生成');
    const code='SYH-MEMBER:'+Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0').toUpperCase()).join('');
    state.memberCards ||= {};state.memberCards[user.id]={code,expiresAt:new Date(Date.now()+600000).toISOString()};
    return {...state.memberCards[user.id],serverNow:now(),demo:true};
  }
  if (path === '/membership/verify-card' && method === 'POST') {
    admin();if(typeof body.code!=='string'||!/^SYH-MEMBER:[A-F0-9]{48}$/.test(body.code))fail('请扫描沭阳之家电子会员卡二维码');
    const pair=Object.entries(state.memberCards||{}).find(([,card])=>card.code===body.code&&Date.parse(card.expiresAt)>Date.now());
    const user=pair&&state.users.find(u=>u.id===pair[0]);if(!user||user.status!=='approved'||!user.enabled||user.mustChangePassword)fail('会员码已失效，请刷新后重试');
    return {name:user.name,memberNo:user.memberNo,status:user.status,verifiedAt:now(),demo:true};
  }
  if (path === '/auth/me') return actor || fail('请在顶部选择演示身份');
  if (path === '/auth/logout') return {};
  if (path === '/auth/login') {
    const user = state.users.find(row => row.username === body.username || row.phone === body.username);
    if (!user || body.password !== 'Demo12345678') fail('演示账号为 demo 或 admin，密码 Demo12345678；也可直接使用顶部身份切换。');
    return { token: user.id, user };
  }
  if (path === '/profile' && method === 'PUT') { member();for (const key of ['name', 'hometown', 'district', 'industry', 'bio', 'volunteer', 'directoryVisible', 'phoneVisible']) if (key in body) actor[key] = body[key];return actor; }
  if (path === '/home') return { members: state.users.filter(u => u.status === 'approved').length, events: state.events.length, volunteerHours: 12 };
  if (path === '/members') { member();return state.users.filter(u => u.status === 'approved' && u.directoryVisible); }
  if (path === '/admin/members') { admin();return state.users; }
  if (path === '/admin/audit') { admin();return state.audit; }
  let match;
  if ((match = path.match(/^\/admin\/members\/([^/]+)\/review$/)) && !read) { admin();const row = pick(state.users, match[1]);row.status = body.status;row.note = body.note || '';return row; }
  if (path === '/events' && read) return state.events.filter(e => e.status !== 'draft' || actor?.role === 'superadmin').map(eventView);
  if ((path === '/events' || /^\/events\/[^/]+$/.test(path)) && !read) {
    admin();
    const create = path === '/events';
    const row = create ? { id: id('event'), createdAt: now() } : pick(state.events, path.split('/')[2]);
    const active = state.signups.filter(s => s.eventId === row.id && s.status !== 'cancelled');
    if (body.capacity !== undefined && Number(body.capacity) < active.length) fail('人数上限不能少于已报名人数');
    if (active.length && (body.status === 'draft' || ['startsAt','endsAt'].some(key => key in body && Date.parse(body[key]) !== Date.parse(row[key])) || ('category' in body && body.category !== row.category))) {
      fail('已有报名的活动不能修改时间、类型或转为草稿');
    }
    if (body.status === 'cancelled' && active.some(s => s.status === 'checked_in')) fail('已有签到记录的活动不能取消');
    Object.assign(row, body, { id: row.id });
    if (create) state.events.push(row);
    if (row.status === 'cancelled') for (const signup of active) signup.status = 'cancelled';
    return eventView(row);
  }
  if ((match = path.match(/^\/events\/([^/]+)$/)) && read) {
    const event = pick(state.events, match[1]);
    if (event.status === 'draft') admin();
    return eventView(event);
  }
  if ((match = path.match(/^\/events\/([^/]+)\/(signup|cancel-signup|participants)$/))) {
    const event = pick(state.events, match[1]);
    member();
    const existing = state.signups.find(s => s.eventId === event.id && s.userId === actor.id);
    if (match[2] === 'participants') {
      admin();
      return state.signups.filter(s => s.eventId === event.id && s.status !== 'cancelled').map(s => {
        const user = pick(state.users, s.userId);
        return { ...s, name: user.name, phone: user.phone };
      });
    }
    if (method !== 'POST') fail('请使用页面按钮完成此操作');
    const started = Date.parse(event.startsAt) <= Date.now();
    if (match[2] === 'cancel-signup') {
      if (!existing) fail('未找到这次活动报名');
      if (existing.status === 'cancelled') return existing;
      if (started || existing.status === 'checked_in') fail('已签到或已开始的活动无法取消报名，请联系组织者');
      existing.status = 'cancelled';
      return existing;
    }
    if (existing && existing.status !== 'cancelled') return existing;
    if (event.status !== 'published' || started) fail('活动已开始或已关闭报名');
    if (eventView(event).registered >= event.capacity) fail('活动已满员');
    const row = { id: existing?.id || id('signup'), eventId: event.id, userId: actor.id, status: 'registered', hours: 0, createdAt: now() };
    if (existing) state.signups[state.signups.indexOf(existing)] = row;
    else state.signups.push(row);
    return row;
  }
  if (path === '/my/signups') return mine(state.signups).map(row => ({ ...row, event: eventView(pick(state.events, row.eventId)) }));
  if (['/posts', '/my/posts', '/admin/posts'].includes(path) && read) return path === '/my/posts' ? mine(state.posts) : path === '/admin/posts' ? (admin(), state.posts) : state.posts.filter(p => p.status === 'approved');
  if (path === '/posts' && !read) { const row = { ...body, ...author(), id: id('post'), status: 'pending', progressState: 'open', revision: 1 };state.posts.unshift(row);return row; }
  if ((match = path.match(/^\/posts\/([^/]+)\/(review|close)$/)) && !read) { const row = pick(state.posts, match[1]);if (match[2] === 'review') admin();else if (row.authorId !== member().id) admin();row.status = match[2] === 'close' ? 'closed' : body.status;return row; }
  if (path === '/notices' && read) return state.notices;
  if ((path === '/notices' || /^\/notices\/[^/]+$/.test(path)) && !read) { admin();const row = { ...body, id: path.split('/')[2] || id('notice'), createdAt: now() };state.notices = [row, ...state.notices.filter(n => n.id !== row.id)];return row; }
  if (path === '/forum/topics' && read) return state.topics.filter(t => t.status === 'approved' && canRead(t.category) && !hiddenAuthor(t.authorId)).map(t => topicView(t));
  if (path === '/my/forum' && read) { member();return mine(state.topics).map(t => topicView(t)); }
  if (path === '/admin/forum' && read) { if (!demoForumBoards.some(moderates)) fail('仅版主可以查看管理队列');return { topics:state.topics.filter(t => moderates(t.category)).map(t => topicView(t,true)), replies:state.replies.filter(r => moderates(pick(state.topics,r.topicId).category)).map(r => replyView(r,pick(state.topics,r.topicId),true)) }; }
  if (path === '/forum/topics' && method === 'POST') {
    const by = author(), category = forumText(body,'category',1,40);if (!demoForumBoards.includes(category)) fail('选项无效：category');participate(category,true);
    const photos = photoRefs(body.photoIds), audio = mediaView(state.media[body.audioId]);
    const row = { ...by, id:id('topic'), title:forumText(body,'title',2,80), content:forumText(body,'content',photos.length || audio ? 0 : 10,5000), category, ...railwayMetadata({...body,category}), status:'pending', photos, audio, replyCount:0, pinned:false, hot:false, promotionRevision:0, locked:false };
    const forward=forumText(body,'forwardedTopicId',0,80);if (forward) { const source=pick(state.topics,forward);participate(source.category,false);if (source.status !== 'approved' || hiddenAuthor(source.authorId)) fail('原帖不可转发');row.forwardedTopicId=forward; }
    state.topics.unshift(row);return topicView(row);
  }
  if ((match = path.match(/^\/forum\/topics\/([^/]+)$/)) && read) {
    const topic=pick(state.topics,match[1]);participate(topic.category,false);if (topic.status === 'deleted' || !forumVisible(topic) || hiddenAuthor(topic.authorId)) fail('话题不存在或尚未公开');
    return { topic:topicView(topic), replies:state.replies.filter(r => r.topicId === topic.id && forumVisible(r,topic.category) && !hiddenAuthor(r.authorId)).sort((a,b) => a.floor-b.floor).map(r => replyView(r,topic)) };
  }
  if ((match = path.match(/^\/forum\/topics\/([^/]+)\/replies$/)) && method === 'POST') {
    const by=author(),topic=pick(state.topics,match[1]);if (topic.status !== 'approved' || topic.locked) fail('话题尚未公开或已关闭回复');participate(topic.category,true);if (blocked(topic.authorId)) fail('拉黑后不能向对方的话题回复');
    const photos=photoRefs(body.photoIds),audio=mediaView(state.media[body.audioId]),parentId=forumText(body,'parentId',0,80);
    if (parentId) {
      const parent=pick(state.replies,parentId);
      if (parent.topicId !== topic.id || parent.status !== 'approved' || hiddenAuthor(parent.authorId)) fail('引用的楼层已不可用');
      if (blocked(parent.authorId)) fail('拉黑后不能引用对方的回复');
    }
    const lastFloor=state.replies.reduce((highest,r) => r.topicId === topic.id ? Math.max(highest,r.floor) : highest,0);
    const row={...by,id:id('reply'),topicId:topic.id,content:forumText(body,'content',photos.length || audio ? 0 : 2,2000),parentId,status:'pending',photos,audio,floor:lastFloor+1};state.replies.push(row);return replyView(row,topic);
  }
  if ((match = path.match(/^\/forum\/(topics|replies)\/([^/]+)\/(review|delete|lock|promotion)$/)) && !read) {
    member();const row=pick(match[1] === 'topics' ? state.topics : state.replies,match[2]),topic=match[1] === 'topics' ? row : pick(state.topics,row.topicId),action=match[3];
    if (!['delete','lock'].includes(action) || row.authorId !== actor.id) requireModerator(topic.category);
    const result = () => match[1] === 'topics' ? topicView(row) : replyView(row,topic);
    const clearTopicPromotion = () => {
      row.pinned=false;row.hot=false;row.pinnedAt='';row.promotionRevision=(row.promotionRevision || 0)+1;
    };
    if (action === 'promotion') {
      if (match[1] !== 'topics' || row.status !== 'approved') fail('仅已公开的话题可以置顶或设为热帖');
      if (typeof body.revision !== 'number' || body.revision !== (row.promotionRevision || 0)) fail('话题推荐状态已更新，请刷新后重试');
      if (!['pinned','hot'].some(key => key in body) || ['pinned','hot'].some(key => key in body && typeof body[key] !== 'boolean')) fail('请选择有效的置顶或热帖状态');
      if (body.pinned && !row.pinned && state.topics.filter(t => t.category === row.category && t.status === 'approved' && t.pinned).length >= 3) fail('每个板块最多置顶3条话题');
      const pinned=body.pinned ?? !!row.pinned,hot=body.hot ?? !!row.hot;
      if (pinned !== !!row.pinned || hot !== !!row.hot) { row.pinnedAt=pinned ? row.pinnedAt || now() : '';row.pinned=pinned;row.hot=hot;row.promotionRevision=(row.promotionRevision || 0)+1; }
    } else if (action === 'lock') { if (match[1] !== 'topics') fail('只能关闭话题回复');row.locked=true; }
    else if (action === 'delete') {
      const note=forumText(body,'note',2,300);
      if(row.status === 'deleted') {
        if(row.reviewedBy === actor.id && row.reviewNote === note) return result();
        fail('内容已被删除，请刷新列表');
      }
      row.status='deleted';row.content='';row.reviewedBy=actor.id;row.reviewNote=note;
      for (const key of ['sourceName','sourceUrl','discussionType','forwardedTopicId','audio','photos']) delete row[key];
      if (match[1] === 'topics') { row.title='已删除的话题';row.locked=true;clearTopicPromotion(); }
    } else {
      if (!['approved','rejected','hidden'].includes(body.status)) fail('请选择有效的审核状态');
      const note=forumText(body,'note',body.status === 'approved' ? 0 : 2,300);
      if (row.status === body.status && row.reviewedBy === actor.id && row.reviewNote === note) return result();
      if ('expectedStatus' in body && row.status !== body.expectedStatus) fail('内容状态已变化，请刷新后重新审核');
      if (!(row.status === 'pending' && ['approved','rejected'].includes(body.status) || row.status === 'approved' && body.status === 'hidden' || row.status === 'hidden' && body.status === 'approved')) fail('内容已被处理，请刷新列表');
      row.reviewNote=note;row.status=body.status;row.reviewedBy=actor.id;
      if(match[1] === 'topics' && body.status === 'hidden') clearTopicPromotion();
    }
    return result();
  }
  if (path === '/forum/restrictions') {
    member();if (read) { if (!demoForumBoards.some(moderates)) fail('仅版主可查看');return restrictions().filter(r => r.active && moderates(r.board)); }
    const board=forumText(body,'board',1,40);if (!demoForumBoards.includes(board)) fail('板块无效');requireModerator(board);const target=pick(state.users,body.userId);
    if (target.id === actor.id || ['superadmin','admin','organizer'].includes(target.role) || target.role === 'moderator' && target.forumBoards?.includes(board)) fail('不能通过板块限制处理自己或管理人员');
    if (!['mute','kick','restore'].includes(body.action)) fail('板块操作无效');
    const row={id:target.id+':'+board,userId:target.id,name:target.name,board,action:body.action,active:body.action !== 'restore',reason:forumText(body,'reason',2,300)};state.forumRestrictions=[...restrictions().filter(r => r.id !== row.id),row];return row;
  }
  if (path === '/my/blocks' && read) { member();return blocks().filter(r => r.active && r.ownerId === actor.id).map(r => ({id:r.targetId,name:pick(state.users,r.targetId).name})); }
  if ((match=path.match(/^\/members\/([^/]+)\/block$/)) && method === 'POST') { member();pick(state.users,match[1]);if (match[1] === actor.id || typeof body.active !== 'boolean') fail('拉黑操作无效');const row={id:actor.id+':'+match[1],ownerId:actor.id,targetId:match[1],active:body.active};state.memberBlocks=[...blocks().filter(r => r.id !== row.id),row];return true; }
  if (path === '/albums' && read) return { albums: state.albums.map(a => ({ ...a, count: state.photos.filter(p => p.albumId === a.id).length })), source: { title: '在线演示相册', url: '#gallery' } };
  if ((match = path.match(/^\/albums\/([^/]+)$/)) && read) return { album: pick(state.albums, match[1]), photos: state.photos.filter(p => p.albumId === match[1]) };
  if (path === '/albums' && !read) { admin();const row = { ...body, id: body.id || id('album'), count: 0 };state.albums = [row, ...state.albums.filter(a => a.id !== row.id)];return row; }
  if ((match = path.match(/^\/albums\/([^/]+)\/photos$/)) && !read) { admin();pick(state.albums, match[1]);const row = { ...body, id: id('photo'), albumId: match[1] };state.photos.push(row);return row; }
  if ((match = path.match(/^\/album-photos\/([^/]+)$/)) && !read) { admin();const row = pick(state.photos, match[1]);Object.assign(row, body);return row; }
  const shopResult = demoShop(state, {path, method, body, actor, member, query: url.searchParams});
  if (shopResult !== undefined) return shopResult;
  if (path === '/media/upload' && !read) {
    member();const form = await request.formData(), file = form.get('file');
    const display = form.get('scope') === 'display';
    if (display) admin();
    const limit = display ? (file?.type === 'video/mp4' ? 15 : 8) : 10;
    if (!(file instanceof Blob) || !file.size || file.size > limit * 1024 * 1024) fail('请选择不超过' + limit + 'MB的演示文件');
    const accepted = display ? ['image/jpeg', 'image/png', 'video/mp4'] : ['image/jpeg', 'image/png', 'audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/x-m4a', 'application/pdf', 'text/plain'];
    if (!accepted.includes(file.type)) fail(display ? '大屏支持 JPG、PNG 和 MP4' : '体验版支持 JPG、PNG、MP3、WAV、M4A、PDF 和 TXT');
    if (Object.values(state.media).reduce((n, m) => n + m.size, 0) + file.size > 50 * 1024 * 1024) fail('演示附件已达50MB，请重置演示数据后继续');
    const row = { id: id('media'), name: file.name || '演示附件', size: file.size, type: file.type, blob: file, scope: form.get('scope'), ownerId: actor.id, linked: false };state.media[row.id] = row;return mediaView(row);
  }
  if ((match = path.match(/^\/media\/([^/]+)$/)) && read) {
    const media = state.media[match[1]];
    if (media?.scope === 'display' && !state.displaySlides.some(s => s.mediaId === media.id && s.status === 'published') && actor?.id !== media.ownerId && actor?.role !== 'superadmin') fail('素材尚未公开展示');
    return media?.blob || fail('本机演示附件不存在');
  }
  if (path === '/chat/unread') return { count: 0 };
  if (path === '/chat/sticker-packs') return stickerPacks;
  if (['/chat/conversations', '/chat/groups'].includes(path) && read) { member();return state.rooms; }
  if (['/chat/groups', '/chat/direct'].includes(path) && !read) { member();const row = { ...state.rooms[0], id: id('room'), title: body.title || '演示私聊', type: path.endsWith('direct') ? 'direct' : 'group', ownerId: actor.id, sequence: 0, updatedAt: now() };state.rooms.push(row);return row; }
  if ((match = path.match(/^\/chat\/conversations\/([^/]+)$/)) && read) { member();return { ...pick(state.rooms, match[1]), messages: state.messages.filter(m => m.roomId === match[1]), recalledIds: [], hasMore: false }; }
  if ((match = path.match(/^\/chat\/conversations\/([^/]+)\/messages$/)) && !read) {
    member();const room = pick(state.rooms, match[1]);const existing = state.messages.find(m => m.requestId === body.requestId && m.senderId === actor.id);if (existing) return existing;
    const row = { id: id('message'), roomId: room.id, senderId: actor.id, senderName: actor.name, content: body.content, attachment: mediaView(state.media[body.attachmentId]), sticker: stickerPacks[0].stickers.find(s => s.id === body.stickerId), sequence: ++room.sequence, requestId: body.requestId, createdAt: now(), recalled: false };state.messages.push(row);room.preview = body.content || '演示附件';return row;
  }
  if (/^\/chat\/conversations\/[^/]+\/read$/.test(path) && !read) return { read: true };
  if ((match = path.match(/^\/chat\/messages\/([^/]+)\/recall$/)) && !read) { const row = pick(state.messages, match[1]);if (row.senderId !== member().id) fail('只能撤回自己的演示消息');row.recalled = true;return row; }
  if (path === '/broadcasts') return { serverTime: now(), items: state.broadcasts.map(broadcastView).filter(b => b.state === 'active') };
  if (path === '/admin/broadcasts' && read) { admin();return state.broadcasts.map(broadcastView); }
  if ((path === '/admin/broadcasts' || /^\/admin\/broadcasts\/[^/]+$/.test(path)) && !read) { admin();const row = { ...body, id: path.split('/')[3] || id('broadcast'), revision: (body.revision || 0) + 1, startsAt: body.startsAt || now(), createdAt: now(), audio: mediaView(state.media[body.audioId]) };state.broadcasts = [row, ...state.broadcasts.filter(b => b.id !== row.id)];return broadcastView(row); }
  if ((match = path.match(/^\/admin\/broadcasts\/([^/]+)\/withdraw$/)) && !read) { admin();const row = pick(state.broadcasts, match[1]);row.status = 'withdrawn';return row; }
  if (path === '/work/summary') { const own = workItems(false);return { action: own.filter(i => i.section === 'action').length, waiting: own.filter(i => i.section === 'waiting').length, upcoming: own.filter(i => i.section === 'upcoming').length, done: own.filter(i => i.section === 'done').length, unread: 0, pending: demoForumBoards.some(moderates) ? workItems(true).length : 0 }; }
  if (path === '/work/items') { member();const rows = workItems(url.searchParams.get('manage') === 'true'), kind = url.searchParams.get('kind'), filter = url.searchParams.get('filter');const items = rows.filter(r => (!kind || kind === 'all' || r.kind === kind) && (!filter || filter === 'all' || r.section === filter));return { items, total: items.length, page: 1, pages: 1, counts: {}, through: 0 }; }
  if (path === '/work/target') {
    member();const manage = url.searchParams.get('manage') === 'true', kind = url.searchParams.get('kind'), key = url.searchParams.get('id'), item = workItems(manage).find(r => r.id === key && r.kind === kind);
    if (!item) fail('该演示事项已处理，请刷新列表');
    const actions = [];
    if (manage && kind === 'user') actions.push({ label: '通过入会申请', url: '/admin/members/' + key + '/review', body: { status: 'approved' } });
    if (kind === 'forum_reply' || kind === 'forum_topic') {
      const isReply = kind === 'forum_reply', row = pick(isReply ? state.replies : state.topics, key);
      const fields = [{label:'当前状态', value:item.state}];
      if (row.content && row.status !== 'deleted') fields.push({label:'内容', value:row.content});
      if (row.reviewNote) fields.push({label:'审核说明', value:row.reviewNote});
      return {...item, fields, actions, navigate:'forum', ...(isReply ? {topicId:row.topicId} : {})};
    }
    if (kind === 'order') actions.push(...orderWorkActions(pick(state.orders, key), manage));
    if (!manage && kind === 'signup' && item.section === 'upcoming') {
      const event = pick(state.events, pick(state.signups, key).eventId);
      if (event.status === 'published' && Date.parse(event.startsAt) > Date.now()) actions.push({ label: '取消报名', url: '/events/' + event.id + '/cancel-signup', body: {} });
    }
    return { ...item, fields: [{ label: '当前状态', value: item.state }, { label: '演示说明', value: '此记录仅保存在当前浏览器。' }], actions };
  }
  if (path === '/work/notices') return { items: [], total: 0, page: 1, pages: 1, counts: {}, through: 0 };
  if (path === '/admin/resources') return { resources: [], exchanges: [] };
  if (path === '/data-files/options') { admin();return { kinds: [], events: [] }; }
  if (read && ['/ads', '/my/ads', '/admin/ads', '/polls', '/resources', '/my/resources', '/my/exchanges', '/my/blocks', '/forum/restrictions', '/crowdfunding', '/my/crowdfunding', '/admin/crowdfunding', '/my/pledges', '/my/contact-exchanges', '/my/event-proposals', '/admin/event-proposals'].includes(path)) return [];
  if (path.startsWith('/weather')) fail('体验版不请求实时天气或定位。');
  fail('此操作未纳入在线体验范围，请在完整部署版本中使用。');
}
