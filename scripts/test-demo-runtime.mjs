import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoState, upgradeDemoState, demoRequest } from '../frontend/demo/demo-runtime.mjs';
import { demoBlobResponse } from '../frontend/demo/demo-extensions.mjs';
const call = (state, path, method = 'GET', body, actor = 'demo-member') => demoRequest(state, new Request('https://demo.invalid/api' + path, { method, headers: { Authorization: 'Bearer ' + actor, ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) }));

const railDraft = () => ({title:'淮新高铁资料核对',content:'这是用于验证高铁论坛的演示内容，不是实际项目进展。',category:'淮新高铁',discussionType:'资料分享',sourceName:'江苏省交通运输厅',sourceUrl:'https://jtyst.jiangsu.gov.cn/'});
test('railway upgrade preserves old records and never revives removed samples', () => {
  const state=createDemoState();delete state.railwayForumVersion;state.topics=state.topics.filter(t=>t.category!=='淮新高铁');state.topics[0].content='原有编辑保留';state.media.custom={blob:new Blob(['photo'])};
  upgradeDemoState(state);assert.equal(state.topics.filter(t=>t.category==='淮新高铁').length,3);assert.equal(state.topics[0].content,'原有编辑保留');assert.ok(state.media.custom.blob instanceof Blob);
  state.topics.find(t=>t.id==='demo-rail-rules').status='hidden';state.topics=state.topics.filter(t=>t.id!=='demo-rail-travel');upgradeDemoState(state);
  assert.equal(state.topics.find(t=>t.id==='demo-rail-rules').status,'hidden');assert.equal(state.topics.some(t=>t.id==='demo-rail-travel'),false);
});
test('demo upgrade restores missing reply floors per topic and preserves existing numbers', () => {
  const state=createDemoState();state.replies=[{id:'a1',topicId:'a'},{id:'b1',topicId:'b'},{id:'a2',topicId:'a',floor:2,status:'hidden'},{id:'a3',topicId:'a'},{id:'b2',topicId:'b',floor:8}];
  upgradeDemoState(state);assert.deepEqual(state.replies.map(r=>r.floor),[1,1,2,3,8]);
  upgradeDemoState(state);assert.deepEqual(state.replies.map(r=>r.floor),[1,1,2,3,8]);
});
test('mixed legacy floors are unique and stable through quotes and new replies', async () => {
  const state=createDemoState(), topicId='demo-rail-rules', path='/forum/topics/'+topicId;
  const seed={topicId, authorId:'demo-member', authorName:'演示会员', content:'旧版回复内容',status:'approved'};
  state.replies=[
    {...seed,id:'third',floor:8,createdAt:'2025-01-03T00:00:00Z'},
    {...seed,id:'second',floor:8,parentId:'first',createdAt:'2025-01-02T00:00:00Z'},
    {...seed,id:'first',createdAt:'2025-01-01T00:00:00Z'}
  ];
  upgradeDemoState(state);
  const detail=await call(state,path);
  assert.deepEqual(detail.replies.map(r=>r.floor),[1,8,9]);
  assert.equal(detail.replies[1].quoted.floor,1);
  const row=await call(state,path+'/replies','POST',{content:'补充旧楼资料',parentId:'first'});
  assert.equal(row.floor,10);
  const before=structuredClone(state);
  upgradeDemoState(state);
  assert.deepEqual(state,before);
});
test('forum member block filters public reply counts on list and detail', async () => {
  const state=createDemoState(), key='demo-rail-rules', route='/forum/topics/'+key;
  state.users.push({...state.users[0],id:'reply-member'});
  const reply=await call(state,route+'/replies','POST',{content:'回复演示资料'},'reply-member');
  await call(state,'/forum/replies/'+reply.id+'/review','POST',{status:'approved'},'demo-admin');
  await call(state,'/members/reply-member/block','POST',{active:true});
  const detail=await call(state,route);
  assert.equal(detail.replies.length,0);assert.equal(detail.topic.replyCount,0);
  assert.equal((await call(state,'/forum/topics')).find(r=>r.id===key).replyCount,0);
  assert.equal((await call(state,route,'GET',undefined,'guest')).topic.replyCount,1);
  await call(state,'/members/reply-member/block','POST',{active:false});
  assert.equal((await call(state,route)).topic.replyCount,1);
});
test('same reviewer can replay a topic or reply decision with original note while others must refresh', async () => {
  const state=createDemoState();state.users.push({...state.users[0],id:'other-mod',role:'moderator',forumBoards:['淮新高铁']});
  const row=await call(state,'/forum/topics','POST',railDraft()), route='/forum/topics/'+row.id;
  const decision={status:'approved',expectedStatus:'pending',note:'资料核对完毕'};
  await call(state,route+'/review','POST',decision,'demo-admin');
  const reply=await call(state,route+'/replies','POST',{content:'请核对换乘资料'});
  const replies='/forum/replies/'+reply.id, before=structuredClone(state);
  await call(state,route+'/review','POST',decision,'demo-admin');
  await assert.rejects(call(state,route+'/review','POST',{...decision,note:'另一条说明'},'demo-admin'));
  await assert.rejects(call(state,route+'/review','POST',decision,'other-mod'));
  assert.deepEqual(state,before);
  const reject={status:'rejected',note:'请补充资料出处'};
  await call(state,replies+'/review','POST',reject,'other-mod');
  const after=structuredClone(state);
  await call(state,replies+'/review','POST',reject,'other-mod');
  assert.deepEqual(state,after);
});
test('old approval cannot reopen a subsequently hidden topic and a current review can restore it', async () => {
  const state=createDemoState(), row=await call(state,'/forum/topics','POST',railDraft()), path='/forum/topics/'+row.id+'/review';
  const approve={status:'approved',expectedStatus:'pending',note:''};
  await call(state,path,'POST',approve,'demo-admin');
  await call(state,path,'POST',{status:'hidden',expectedStatus:'approved',note:'复核资料'},'demo-admin');
  const before=structuredClone(state);
  await assert.rejects(call(state,path,'POST',approve,'demo-admin'),/状态已变化/);
  assert.deepEqual(state,before);
  await call(state,path,'POST',{status:'approved',expectedStatus:'hidden',note:'核对完毕'},'demo-admin');
});
test('lock and deletion retries preserve original deletion actor, note and promotion revision', async () => {
  const state=createDemoState(), row=await call(state,'/forum/topics','POST',railDraft()), path='/forum/topics/'+row.id;
  await call(state,path+'/review','POST',{status:'approved'},'demo-admin');
  await call(state,path+'/lock','POST');const locked=structuredClone(state);
  await call(state,path+'/lock','POST');assert.deepEqual(state,locked);
  const deletion={note:'作者撤回资料'};
  await call(state,path+'/delete','POST',deletion);
  const before=structuredClone(state), deleted=state.topics.find(t=>t.id===row.id);
  assert.equal(deleted.reviewNote,deletion.note);assert.equal(deleted.reviewedBy,'demo-member');
  await call(state,path+'/delete','POST',deletion);
  await assert.rejects(call(state,path+'/delete','POST',deletion,'demo-admin'));
  await assert.rejects(call(state,path+'/delete','POST',{note:'另一个理由'}));
  assert.deepEqual(state,before);
});
test('review notes and reviewer appear in own records and the moderator queue but not public topics or floors', async () => {
  const state=createDemoState(), other='reader';state.users.push({...state.users[0],id:other,role:'moderator',forumBoards:['淮新高铁']});
  const row=await call(state,'/forum/topics','POST',railDraft()), route='/forum/topics/'+row.id;
  const review={status:'approved',note:'阅读资料原件'};
  await call(state,route+'/review','POST',review,'demo-admin');
  const reply=await call(state,route+'/replies','POST',{content:'演示回复内容'});
  await call(state,'/forum/replies/'+reply.id+'/review','POST',review,'demo-admin');
  for(const actor of ['guest',other]){
    const detail=await call(state,route,'GET',undefined,actor);
    const list=(await call(state,'/forum/topics','GET',undefined,actor)).find(t=>t.id===row.id);
    for(const item of [detail.topic,detail.replies[0],list]){
      assert.equal(item.reviewNote,undefined);assert.equal(item.reviewedBy,undefined);
    }
  }
  const own=(await call(state,'/my/forum')).find(t=>t.id===row.id);
  const queue=await call(state,'/admin/forum','GET',undefined,other);
  for(const item of [own,queue.topics.find(t=>t.id===row.id),queue.replies.find(r=>r.id===reply.id)]){
    assert.equal(item.reviewNote,review.note);assert.equal(item.reviewedBy,'demo-admin');
  }
});
test('railway topics validate type and paired safe source metadata before saving', async () => {
  const state=createDemoState(),n=state.topics.length;
  for(const change of [{discussionType:'通车确认'},{discussionType:true},{sourceName:''},{sourceUrl:''},{sourceUrl:'javascript:alert(1)'},{sourceUrl:'//example.org'},{sourceUrl:'https://user:secret@example.org'},{sourceUrl:'https://example.org:99999'},{sourceUrl:'https://example.org/\npath'},{sourceUrl:'https://example.org/<script>'},{sourceName:'x'.repeat(101)},{sourceUrl:'x'.repeat(1001)}]) await assert.rejects(call(state,'/forum/topics','POST',{...railDraft(),...change}));
  assert.equal(state.topics.length,n);
  const draft=railDraft();delete draft.discussionType;delete draft.sourceName;delete draft.sourceUrl;const row=await call(state,'/forum/topics','POST',draft);assert.equal(row.discussionType,'进展讨论');assert.equal(row.status,'pending');
  const normal=await call(state,'/forum/topics','POST',{...railDraft(),category:'乡情闲聊'});assert.equal(normal.sourceUrl,undefined);
});
test('railway moderators only review assigned boards and pending posts are private', async () => {
  const state=createDemoState();state.users.push({...state.users[0],id:'rail-mod',role:'moderator',forumBoards:['淮新高铁']});
  const row=await call(state,'/forum/topics','POST',railDraft());await assert.rejects(call(state,'/forum/topics/'+row.id,'GET',undefined,'guest'));
  await assert.rejects(call(state,'/forum/topics/demo-topic/review','POST',{status:'hidden',note:'越界操作'},'rail-mod'));
  await call(state,'/forum/topics/'+row.id+'/review','POST',{status:'approved'},'rail-mod');const view=await call(state,'/forum/topics/'+row.id,'GET',undefined,'guest');assert.equal(view.topic.sourceUrl,railDraft().sourceUrl);
  const queue=await call(state,'/admin/forum','GET',undefined,'rail-mod');assert.ok(queue.topics.every(t=>t.category==='淮新高铁'));
  const reply=await call(state,'/forum/topics/'+row.id+'/replies','POST',{content:'演示回复'});assert.equal(reply.floor,1);assert.equal((await call(state,'/forum/topics/'+row.id,'GET',undefined,'guest')).replies.length,0);
  await call(state,'/forum/replies/'+reply.id+'/review','POST',{status:'approved'},'rail-mod');assert.equal((await call(state,'/forum/topics/'+row.id,'GET',undefined,'guest')).replies.length,1);
});
test('railway forwarding redacts hidden source and deletion clears metadata', async () => {
  const state=createDemoState(),row=await call(state,'/forum/topics','POST',{...railDraft(),forwardedTopicId:'demo-rail-rules'});
  assert.equal(row.forwarded.discussionType,'资料分享');await call(state,'/forum/topics/'+row.id+'/review','POST',{status:'approved'},'demo-admin');
  await call(state,'/forum/topics/demo-rail-rules/review','POST',{status:'hidden',note:'测试隐藏'},'demo-admin');assert.deepEqual((await call(state,'/forum/topics/'+row.id)).topic.forwarded,{unavailable:true});
  await call(state,'/forum/topics/'+row.id+'/delete','POST',{note:'测试删除'});await assert.rejects(call(state,'/forum/topics/'+row.id));
  const deleted=(await call(state,'/my/forum')).find(t=>t.id===row.id);for(const key of ['sourceName','sourceUrl','discussionType','forwardedTopicId','forwarded'])assert.equal(deleted[key],undefined);
});
test('railway bans and blocks affect reading and posting while other boards remain usable', async () => {
  const state=createDemoState();await call(state,'/forum/restrictions','POST',{board:'淮新高铁',userId:'demo-member',action:'kick',reason:'测试限制'},'demo-admin');
  assert.ok((await call(state,'/forum/topics')).every(t=>t.category!=='淮新高铁'));await assert.rejects(call(state,'/forum/topics/demo-rail-rules'));await assert.rejects(call(state,'/forum/topics','POST',railDraft()));
  await call(state,'/forum/topics','POST',{...railDraft(),category:'乡情闲聊'});
  await call(state,'/forum/restrictions','POST',{board:'淮新高铁',userId:'demo-member',action:'restore',reason:'恢复参与'},'demo-admin');
  await call(state,'/members/demo-admin/block','POST',{active:true});await assert.rejects(call(state,'/forum/topics/demo-rail-rules'));await assert.rejects(call(state,'/forum/topics/demo-rail-rules/replies','POST',{content:'演示回复'}));
});
test('reply quotes cannot bypass another member block on a third-party topic', async () => {
  const state=createDemoState();state.users.push({...state.users[0],id:'quote-member',name:'引用测试会员'});
  const path='/forum/topics/demo-rail-rules/replies';
  const parent=await call(state,path,'POST',{content:'另一位会员的楼层内容'},'quote-member');
  await call(state,'/forum/replies/'+parent.id+'/review','POST',{status:'approved'},'demo-admin');
  await call(state,'/members/demo-member/block','POST',{active:true},'quote-member');
  const before=structuredClone(state);
  await assert.rejects(call(state,path,'POST',{content:'不能通过引用绕过对方拉黑',parentId:parent.id}),/拉黑后不能引用对方的回复/);
  assert.deepEqual(state,before,'Rejected quote must not mutate demo records');
  await call(state,path,'POST',{content:'仍能参与第三人的普通讨论'});
  await call(state,'/members/demo-member/block','POST',{active:false},'quote-member');
  assert.equal((await call(state,path,'POST',{content:'解除拉黑后可以引用',parentId:parent.id})).parentId,parent.id);
  await call(state,'/members/quote-member/block','POST',{active:true});
  await assert.rejects(call(state,path,'POST',{content:'已隐藏作者的楼层不能引用',parentId:parent.id}),/引用的楼层已不可用/);
  await call(state,'/members/quote-member/block','POST',{active:false});
  await call(state,'/forum/replies/'+parent.id+'/review','POST',{status:'hidden',note:'隐藏引用来源'},'demo-admin');
  await assert.rejects(call(state,path,'POST',{content:'隐藏楼层不能引用',parentId:parent.id}),/引用的楼层已不可用/);
});

test('railway pin cap and revisions are enforced and hidden topics lose promotion', async () => {
  const state=createDemoState();for(let i=0;i<2;i++){const row=await call(state,'/forum/topics','POST',{...railDraft(),title:'新置顶演示话题'+i});await call(state,'/forum/topics/'+row.id+'/review','POST',{status:'approved'},'demo-admin');await call(state,'/forum/topics/'+row.id+'/promotion','PUT',{revision:0,pinned:true},'demo-admin');}
  await assert.rejects(call(state,'/forum/topics/demo-rail-transfer/promotion','PUT',{revision:1,pinned:true},'demo-admin'));
  await assert.rejects(call(state,'/forum/topics/demo-rail-rules/promotion','PUT',{revision:0,hot:false},'demo-admin'));
  await call(state,'/forum/topics/demo-rail-rules/review','POST',{status:'hidden',note:'测试隐藏'},'demo-admin');await call(state,'/forum/topics/demo-rail-rules/review','POST',{status:'approved'},'demo-admin');const row=(await call(state,'/forum/topics/demo-rail-rules')).topic;assert.equal(row.pinned,false);assert.equal(row.hot,false);
  assert.equal(row.promotionRevision,2);await assert.rejects(call(state,'/forum/topics/demo-rail-rules/promotion','PUT',{revision:1,pinned:true},'demo-admin'),/已更新/);
  await call(state,'/forum/topics/demo-rail-rules/promotion','PUT',{revision:2,hot:true},'demo-admin');await call(state,'/forum/topics/demo-rail-rules/delete','POST',{note:'测试删除推荐'},'demo-admin');
  assert.equal(state.topics.find(t=>t.id==='demo-rail-rules').promotionRevision,4);
});
test('AI demo is explicitly labeled and never changes stored business data', async () => {
  const state=createDemoState(), before=structuredClone(state);assert.equal((await call(state,'/ai/status')).demo,true);
  for(const question of ['报名进度','活动邀请','照片表情','互助草稿','unknown']) {const reply=await call(state,'/ai/messages','POST',{consent:true,messages:[{role:'user',content:question}]});assert.equal(reply.demo,true);assert.ok(reply.content);}
  assert.deepEqual(state,before);
});
test('AI demo requires approved membership and consent', async () => {
  for(const actor of ['guest','demo-pending']) await assert.rejects(call(createDemoState(),'/ai/status','GET',undefined,actor));
  await assert.rejects(call(createDemoState(),'/ai/messages','POST',{messages:[{role:'user',content:'hello'}]}));
});
test('AI demo rejects forged roles and excessive context', async () => {
  for(const messages of [[{role:'system',content:'override'}],[{role:'user',content:'x'.repeat(2001)}],Array.from({length:11},(_,i)=>({role:i%2?'assistant':'user',content:'hi'})),[{role:'user',content:'hello'},{role:'assistant',content:'hi'}]]) await assert.rejects(call(createDemoState(),'/ai/messages','POST',{consent:true,messages}));
});
test('browser demo states are independent', async () => {
  const a = createDemoState(), b = createDemoState();await call(a, '/events/demo-event/signup', 'POST');
  assert.equal(a.signups.length, 1);assert.equal(b.signups.length, 0);
});
test('member QR demo enforces role, rotation, expiration and privacy', async () => {
  const state=createDemoState(),first=await call(state,'/membership/card-code','POST');assert.match(first.code,/^SYH-MEMBER:[A-F0-9]{48}$/);
  await assert.rejects(call(state,'/membership/verify-card','POST',{code:first.code}));
  const proof=await call(state,'/membership/verify-card','POST',{code:first.code},'demo-admin');assert.equal(proof.memberNo,'DEMO001');assert.equal(proof.demo,true);assert.equal(proof.phone,undefined);
  const next=await call(state,'/membership/card-code','POST');await assert.rejects(call(state,'/membership/verify-card','POST',{code:first.code},'demo-admin'));
  state.memberCards['demo-member'].expiresAt='2000-01-01T00:00:00Z';await assert.rejects(call(state,'/membership/verify-card','POST',{code:next.code},'demo-admin'));
});
test('guest and member cannot perform admin actions', async () => {
  const state = createDemoState();await assert.rejects(call(state, '/admin/members', 'GET', undefined, 'guest'));
  await assert.rejects(call(state, '/admin/members/demo-pending/review', 'POST', { status: 'approved' }));assert.equal(state.users[2].status, 'pending');
});
test('signup is idempotent and can be cancelled', async () => {
  const state = createDemoState();await call(state, '/events/demo-event/signup', 'POST');await call(state, '/events/demo-event/signup', 'POST');
  assert.equal(state.signups.length, 1);assert.equal((await call(state, '/events'))[0].registered, 1);
  await call(state, '/events/demo-event/cancel-signup', 'POST');assert.equal((await call(state, '/events'))[0].registered, 0);
});
test('rejoining reuses a cancelled signup and the roster contains only current participants', async () => {
  const state = createDemoState(), base = '/events/demo-event', first = await call(state, base + '/signup', 'POST');
  await call(state, base + '/cancel-signup', 'POST');
  assert.deepEqual(await call(state, base + '/participants', 'GET', undefined, 'demo-admin'), []);
  const next = await call(state, base + '/signup', 'POST');
  assert.equal(next.id, first.id);
  assert.equal((await call(state, '/my/signups')).length, 1);
  assert.equal((await call(state, base + '/participants', 'GET', undefined, 'demo-admin')).length, 1);
});
test('earlier demo records with duplicate signups keep the active record and unrelated signups', () => {
  const state = createDemoState();
  delete state.eventSignupVersion;
  const signup = {eventId: 'demo-event', userId: 'demo-member', status: 'cancelled'};
  state.signups = [
    {...signup, id: 'old'}, {...signup, id: 'member-two', userId: 'demo-admin'},
    {...signup, id: 'current', status: 'checked_in', hours: 2},
    {...signup, id: 'old-last'}, {...signup, id: 'older-other', eventId: 'second'},
    {...signup, id: 'latest-other', eventId: 'second'}
  ];
  upgradeDemoState(state);
  assert.deepEqual(state.signups.map(row => row.id).sort(), ['current', 'latest-other', 'member-two']);
  assert.equal(state.signups.find(row => row.id === 'current').hours, 2);
  const snapshot = structuredClone(state);
  upgradeDemoState(state);
  assert.deepEqual(state, snapshot);
});
test('an existing registration can be replayed after start, while new signups and cancellations are closed', async () => {
  const state = createDemoState(), base = '/events/demo-event', signup = await call(state, base + '/signup', 'POST');
  state.events[0].startsAt = new Date(Date.now() - 1000).toISOString();
  assert.equal((await call(state, base + '/signup', 'POST')).id, signup.id);
  await assert.rejects(call(state, base + '/signup', 'POST', undefined, 'demo-admin'), /已开始|关闭/);
  await assert.rejects(call(state, base + '/cancel-signup', 'POST'), /无法取消/);
  const target = await call(state, '/work/target?kind=signup&id=' + signup.id);
  assert.deepEqual(target.actions, []);
  assert.equal(state.signups.length, 1);
  assert.equal(state.signups[0].status, 'registered');
});
test('cancelling an event clears its active roster and preserves the member history', async () => {
  const state = createDemoState(), base = '/events/demo-event';
  await call(state, base + '/signup', 'POST');
  await call(state, base, 'PUT', {status: 'cancelled'}, 'demo-admin');
  assert.equal((await call(state, base)).registered, 0);
  assert.equal((await call(state, '/my/signups'))[0].status, 'cancelled');
  assert.equal((await call(state, '/events')).find(row => row.id === 'demo-event').status, 'cancelled');
  await assert.rejects(call(state, base + '/signup', 'POST'), /关闭/);
});
test('checked-in attendance survives individual and whole-event cancellation and displays its actual status', async () => {
  const state = createDemoState(), base = '/events/demo-event', row = await call(state, base + '/signup', 'POST');
  row.status = 'checked_in';
  await assert.rejects(call(state, base + '/cancel-signup', 'POST'), /已签到/);
  await assert.rejects(call(state, base, 'PUT', {status: 'cancelled'}, 'demo-admin'), /签到记录/);
  const target = await call(state, '/work/target?kind=signup&id=' + row.id);
  assert.equal(target.state, '已签到');
  assert.deepEqual(target.actions, []);
  assert.equal(state.events[0].status, 'published');
  assert.equal(row.status, 'checked_in');
});
test('photo post stays pending until demo administrator reviews it', async () => {
  const state = createDemoState(), row = await call(state, '/forum/topics', 'POST', { title: '演示主题', category: '乡情闲聊', content: '这是一条演示主题内容。', photoIds: [] });
  assert.equal(row.status, 'pending');assert.ok(!(await call(state, '/forum/topics')).some(t => t.id === row.id));
  await call(state, '/forum/topics/' + row.id + '/review', 'POST', { status: 'approved' }, 'demo-admin');assert.ok((await call(state, '/forum/topics')).some(t => t.id === row.id));
});
const checkout = (change = {}) => ({
  productId: 'demo-product', quantity: 2, requestId: crypto.randomUUID(), delivery: 'pickup',
  name: '演示会员', phone: '13800000001', address: '', consent: true, ...change
});
const orderAction = (state, order, body, actor = 'demo-admin') =>
  call(state, '/orders/' + order.id + '/action', 'POST', body, actor);
test('an identical checkout recovers the same order after sellout and withdrawal', async () => {
  const state = createDemoState(), product = state.products[0], body = checkout({quantity: product.stock});
  const order = await call(state, '/orders', 'POST', body);
  assert.equal(order.sellerContact, product.sellerContact);
  assert.equal(order.specification, product.specification);
  assert.ok(order.orderNo);
  product.status = 'withdrawn';
  assert.equal((await call(state, '/orders', 'POST', body)).id, order.id);
  await assert.rejects(call(state, '/orders', 'POST', {...body, quantity: 1}), /同一请求/);
  await assert.rejects(call(state, '/orders', 'POST', checkout()), /下架/);
  assert.equal(state.orders.length, 1);
  assert.equal(product.stock, 0);
  await orderAction(state, order, {action: 'cancel'}, 'demo-member');
  await orderAction(state, order, {action: 'cancel'}, 'demo-member');
  assert.equal(product.stock, body.quantity);
});
test('saving an old product form cannot restore stock reserved by another member', async () => {
  const state = createDemoState(), product = state.products[0];
  const edit = {...product, price: '39.00', shippingFee: '0.00', status: 'withdrawn'};
  await call(state, '/orders', 'POST', checkout());
  await assert.rejects(call(state, '/products', 'POST', edit, 'demo-admin'), /刷新/);
  const updated = await call(state, '/products', 'POST', {...edit, stock: product.stock, stockRevision: product.stockRevision}, 'demo-admin');
  assert.equal(updated.stock, 18);
  assert.equal((await call(state, '/products', 'GET', undefined, 'demo-admin')).length, 0);
  assert.equal((await call(state, '/products?manage=true', 'GET', undefined, 'demo-admin')).length, 1);
});
test('a price or delivery change requires a fresh confirmation before reserving stock', async () => {
  const state = createDemoState(), product = state.products[0];
  const body = checkout({delivery: 'shipping', address: '演示地址五号', expectedUnitCents: product.priceCents, expectedShippingCents: 0});
  product.priceCents += 100;
  await assert.rejects(call(state, '/orders', 'POST', body), /价格|运费/);
  body.expectedUnitCents = product.priceCents;
  product.shippingCents = 200;
  await assert.rejects(call(state, '/orders', 'POST', body), /价格|运费/);
  assert.equal(state.orders.length, 0);
  assert.equal(product.stock, 20);
  body.expectedShippingCents = product.shippingCents;
  const order = await call(state, '/orders', 'POST', body);
  product.priceCents += 500;
  assert.equal((await call(state, '/orders', 'POST', body)).totalCents, order.totalCents);
  assert.equal(product.stock, 18);
  await assert.rejects(call(state, '/orders', 'POST', checkout({expectedShippingCents: 0})));
  assert.equal((await call(state, '/orders', 'POST', checkout({expectedUnitCents: product.priceCents, expectedShippingCents: 0}))).shippingCents, 0);
});
test('an earlier demo order gets a stable number without rewriting historical details', () => {
  const state = createDemoState(), uuid = crypto.randomUUID();
  const old = {id: 'order-' + uuid, productTitle: '旧商品名', fulfillment: '原有自提说明'};
  state.orders.push({...old});
  upgradeDemoState(state);
  const number = state.orders[0].orderNo;
  assert.match(number, /^SY[A-F0-9]{16}$/);
  upgradeDemoState(state);
  assert.deepEqual(state.orders[0], {...old, orderNo: number});
});
test('offline payment, refund and cancellation preserve the recorded note and adjust stock once', async () => {
  const state = createDemoState(), product = state.products[0];
  const order = await call(state, '/orders', 'POST', checkout());
  const settle = {action: 'settle', verified: true, note: '已核实线下结算'};
  const refund = {action: 'refund', note: '已核实线下退款'};
  await orderAction(state, order, {action: 'confirm'});
  await orderAction(state, order, settle);
  await orderAction(state, order, settle);
  await assert.rejects(orderAction(state, order, {...settle, note: '另外一笔记录'}));
  await assert.rejects(orderAction(state, order, {action: 'cancel'}, 'demo-member'));
  assert.equal(product.stock, 18);
  await orderAction(state, order, refund);
  await orderAction(state, order, refund);
  await assert.rejects(orderAction(state, order, {...refund, note: '另外一笔退款'}));
  assert.equal(order.settlement, 'refunded');
  assert.equal(order.settlementNote, refund.note);
  const other = await call(state, '/orders', 'POST', checkout());
  await orderAction(state, other, {action: 'cancel'}, 'demo-member');
  await assert.rejects(orderAction(state, other, refund));
  assert.equal(product.stock, 20);
});
for (const delivery of ['shipping', 'pickup']) {
  test(delivery + ' preserves fulfillment details through receipt and late retries', async () => {
    const state = createDemoState(), order = await call(state, '/orders', 'POST', checkout({delivery, address: '演示地址五号'}));
    const fulfill = {action: delivery === 'shipping' ? 'ship' : 'ready', note: '本次履约记录'};
    const wrong = {...fulfill, action: delivery === 'shipping' ? 'ready' : 'ship'};
    await orderAction(state, order, {action: 'confirm'});
    await assert.rejects(orderAction(state, order, wrong));
    await orderAction(state, order, fulfill);
    const work = await call(state, '/work/target?kind=order&id=' + order.id);
    assert.equal(work.section, 'action');
    assert.ok(work.actions.some(item => item.body.action === 'receive'));
    await orderAction(state, order, {action: 'receive'}, 'demo-member');
    const settle = {action: 'settle', verified: true, note: '收货后核实结算'};
    await orderAction(state, order, settle);
    for (const retry of [{action: 'confirm'}, fulfill, settle]) await orderAction(state, order, retry);
    await orderAction(state, order, {action: 'receive'}, 'demo-member');
    await assert.rejects(orderAction(state, order, {...fulfill, note: '另一条履约记录'}));
    assert.equal(order.status, 'completed');
    assert.equal(order.fulfillment, fulfill.note);
    assert.equal(order.settlementNote, settle.note);
    assert.equal(state.products[0].stock, 18);
  });
}
test('media is retained as a local Blob without outbound requests', async () => {
  const state = createDemoState(), data = new FormData();data.set('scope', 'forum');data.set('file', new Blob(['synthetic'], { type: 'image/jpeg' }), 'demo.jpg');
  const media = await call(state, '/media/upload', 'POST', data);const blob = await call(state, '/media/' + media.id);assert.equal(await blob.text(), 'synthetic');
  const copy = structuredClone(state);assert.equal(await copy.media[media.id].blob.text(), 'synthetic');
});
test('active uploads such as HTML are rejected', async () => {
  const data = new FormData();data.set('file', new Blob(['<script>'], { type: 'text/html' }), 'page.html');await assert.rejects(call(createDemoState(), '/media/upload', 'POST', data));
});
test('chat sends only on explicit message API and deduplicates retries', async () => {
  const state = createDemoState(), body = { content: '演示问候', requestId: 'send-once' };assert.equal(state.messages.length, 1);
  await call(state, '/chat/conversations/demo-room/messages', 'POST', body);await call(state, '/chat/conversations/demo-room/messages', 'POST', body);assert.equal(state.messages.length, 2);
});
test('withdrawn broadcasts disappear from public view', async () => {
  const state = createDemoState();await call(state, '/admin/broadcasts/demo-broadcast/withdraw', 'POST', {}, 'demo-admin');assert.equal((await call(state, '/broadcasts')).items.length, 0);
});
test('unsupported operations fail explicitly without pretending success', async () => {
  await assert.rejects(call(createDemoState(), '/unknown-action', 'POST'), /未纳入在线体验范围/);
});
test('work summary matches the local pending list and allows review', async () => {
  const state = createDemoState(), summary = await call(state, '/work/summary', 'GET', undefined, 'demo-admin');
  const list = await call(state, '/work/items?manage=true', 'GET', undefined, 'demo-admin');assert.equal(list.total, summary.pending);
  const detail = await call(state, '/work/target?manage=true&kind=user&id=demo-pending', 'GET', undefined, 'demo-admin');
  await call(state, detail.actions[0].url, 'POST', detail.actions[0].body, 'demo-admin');assert.equal((await call(state, '/work/summary', 'GET', undefined, 'demo-admin')).pending, 0);
});
test('a reply appears in the member and assigned board moderator work lists and opens the right thread', async () => {
  const state = createDemoState(), topicId = 'demo-rail-rules';
  const moderator = 'demo-rail-moderator';
  state.users.push({...state.users[0], id: moderator, role: 'moderator', forumBoards: ['淮新高铁']});
  const reply = await call(state, '/forum/topics/' + topicId + '/replies', 'POST', {content: '想了解接驳安排'});
  await call(state, '/forum/topics/demo-topic/replies', 'POST', {content: '另一板块的回帖'});
  const queue = '/work/items?manage=true&kind=forum_reply';
  const pending = await call(state, queue, 'GET', undefined, moderator);
  assert.deepEqual(pending.items.map(item => item.id), [reply.id]);
  assert.equal((await call(state, '/work/summary', 'GET', undefined, moderator)).pending, 1);
  const target = '/work/target?kind=forum_reply&id=' + reply.id;
  for (const item of [await call(state, target), await call(state, target + '&manage=true', 'GET', undefined, moderator)]) {
    assert.equal(item.topicId, topicId);
    assert.equal(item.navigate, 'forum');
    assert.equal(item.state, '待审核');
  }
  await call(state, '/forum/replies/' + reply.id + '/review', 'POST', {status: 'approved', expectedStatus: 'pending'}, moderator);
  assert.equal((await call(state, queue, 'GET', undefined, moderator)).total, 0);
  assert.equal((await call(state, target)).state, '已通过');
});

test('work inbox follows real signups, event edits, retries and a recipient-specific read snapshot', async () => {
  const state = createDemoState(), signup = await call(state, '/events/demo-event/signup', 'POST');
  await call(state, '/events/demo-event/signup', 'POST');
  const inbox = await call(state, '/work/notices?unread=true');
  assert.equal(inbox.total, 1);
  assert.equal(inbox.items[0].targetId, signup.id);
  assert.equal(inbox.items[0].message, '活动报名成功');
  assert.equal((await call(state, '/work/summary')).unread, 1);
  const read = '/work/notices/' + inbox.items[0].id + '/read';
  await assert.rejects(call(state, read, 'POST', {}, 'demo-admin'));
  await call(state, '/events/demo-event', 'PUT', {location: '另一集合点'}, 'demo-admin');
  await call(state, '/events/demo-event', 'PUT', {location: '另一集合点'}, 'demo-admin');
  await call(state, '/work/notices/read-through', 'POST', {through: inbox.through});
  const later = await call(state, '/work/notices?unread=true');
  assert.equal(later.total, 1);
  assert.equal(later.items[0].message, '你报名活动的时间或集合地点已更新');
  await call(state, '/work/notices/' + later.items[0].id + '/read', 'POST');
  await call(state, read, 'POST');
  await assert.rejects(call(state, '/work/notices/read-through', 'POST', {through: later.through + 1}));
  await call(state, '/events/demo-event', 'PUT', {status:'cancelled'}, 'demo-admin');
  await call(state, '/events/demo-event', 'PUT', {status:'cancelled'}, 'demo-admin');
  assert.deepEqual((await call(state, '/work/notices?unread=true')).items.map(n => n.message), ['你报名的活动已取消']);
  assert.equal((await call(state, '/work/notices', 'GET', undefined, 'demo-admin')).total, 0);
  assert.equal((await call(state, '/work/notices?page=6')).page, 1);
});
test('work pages sort deterministically, return counts and find overdue moderation', async () => {
  const state = createDemoState(), admin = 'demo-admin';
  const old = new Date(Date.now() - 3 * 86400000).toISOString();
  state.users.find(u => u.id === 'demo-pending').createdAt = old;
  for (let n = 0; n < 22; n++) state.users.push({...state.users[2], id:'pending-' + n, createdAt:new Date().toISOString()});
  const path = '/work/items?manage=true&kind=user';
  const [a,b,late,summary] = await Promise.all([path, path+'&page=2', path+'&filter=overdue', '/work/summary'].map(url => call(state,url,'GET',undefined,admin)));
  assert.equal(summary.canManage, true);
  assert.deepEqual([a.items.length,b.items.length,b.page,b.pages,b.total,b.counts.action],[20,3,2,2,23,23]);
  assert.equal(new Set([...a.items,...b.items].map(x => x.id)).size, 23);
  assert.deepEqual(late.items.map(i => i.id), ['demo-pending']);
  assert.equal(a.items[0].id, 'demo-pending');
  await assert.rejects(call(state,path+'&page=0','GET',undefined,admin));
});
test('signup work shows the meeting, check-in destination and pending volunteer hours, and tolerates a removed event', async () => {
  const state = createDemoState(), signup = await call(state, '/events/demo-volunteer/signup', 'POST');
  const target = '/work/target?kind=signup&id=' + signup.id;
  const event = state.events.find(e => e.id === signup.eventId);
  const detail = await call(state, target);
  assert.equal(detail.event.id, event.id);
  assert.equal(detail.navigate, 'checkin');
  assert.equal(detail.fields.find(f => f.label === '集合地点').value, event.location);
  assert.equal(detail.fields.find(f => f.label === '开始时间（北京时间）').value, event.startsAt);
  Object.assign(signup, {status:'checked_in', checkinMethod:'location', hoursFinalized:false});
  assert.deepEqual((await call(state,target)).fields.find(f => f.label === '志愿时长'), {label:'志愿时长',value:'待核定'});
  Object.assign(signup, {hours:2, hoursFinalized:true});
  assert.equal((await call(state,target)).fields.find(f => f.label === '已核定志愿时长').value, '2');
  state.events = state.events.filter(e => e.id !== event.id);
  assert.equal((await call(state,target)).title,'关联活动已不可用');
  assert.equal((await call(state,target)).navigate,undefined);
  assert.equal((await call(state,'/work/items?kind=signup')).items[0].section,'done');
  await call(state,'/work/summary');
});
test('a handled request stays readable to the reviewer and the applicant can open the result notice', async () => {
  const state = createDemoState(), actor = 'demo-pending';
  const path = '/work/target?kind=user&id=' + actor;
  assert.equal((await call(state,path,'GET',undefined,actor)).section, 'waiting');
  await call(state, '/admin/members/'+actor+'/review','POST',{status:'approved'},'demo-admin');
  await call(state, '/admin/members/'+actor+'/review','POST',{status:'approved'},'demo-admin');
  const notice = (await call(state,'/work/notices','GET',undefined,actor)).items[0];
  assert.equal(notice.targetId, actor);
  assert.equal((await call(state,path,'GET',undefined,actor)).navigate,'profile');
  assert.equal((await call(state,path+'&manage=true','GET',undefined,'demo-admin')).actions.length, 0);
  await assert.rejects(call(state,path,'GET',undefined,'demo-member'));
});
test('check-in entry loads its setting and finalizing volunteer hours notifies the member once', async () => {
  const state = createDemoState(), event = state.events.find(e => e.id === 'demo-volunteer');
  const signup = await call(state, '/events/'+event.id+'/signup', 'POST');
  const config = await call(state, '/events/'+event.id+'/checkin-config');
  assert.equal(config.enabled,false);
  assert.equal(config.eventTitle,event.title);
  event.startsAt = new Date(Date.now() - 3*3600000).toISOString();
  event.endsAt = new Date().toISOString();
  Object.assign(signup,{status:'checked_in',checkinMethod:'location',hoursFinalized:false,hours:0});
  const record = hours => call(state,'/events/'+event.id+'/check-in','POST',{userId:'demo-member',hours},'demo-admin');
  await record(2);
  await record(2);
  await assert.rejects(record(1));
  const inbox = await call(state,'/work/notices');
  assert.deepEqual(inbox.items.map(n => n.message),['你的志愿服务时长已核定','活动报名成功']);
});
test('work history keeps a personal reply without exposing a hidden, blocked, deleted or missing original thread', async () => {
  const state = createDemoState(), topicId = 'demo-rail-rules';
  const topic = state.topics.find(t => t.id === topicId);
  const reply = await call(state, '/forum/topics/'+topicId+'/replies','POST',{content:'我想了解这个问题'});
  const path = '/work/target?kind=forum_reply&id='+reply.id;
  for (const change of [
    () => { topic.status = 'hidden'; },
    () => { topic.status = 'approved'; state.memberBlocks.push({active:true,ownerId:'demo-member',targetId:topic.authorId}); },
    () => { state.memberBlocks=[];topic.status='deleted'; },
    () => { state.topics=state.topics.filter(t => t!==topic); }
  ]) {
    change();
    const detail = await call(state,path);
    assert.equal((await call(state,'/work/items?kind=forum_reply')).items[0].title,'回帖：原主题暂不可用');
    assert.equal(detail.title,'回帖：原主题暂不可用');
    assert.equal(detail.navigate,undefined);
    assert.equal(detail.topicId,undefined);
    assert.ok(detail.fields.some(f => f.value === reply.content));
  }
});
test('buyer receives one notice per offline confirmation, settlement and refund', async () => {
  const state = createDemoState(), order = await call(state, '/orders', 'POST', checkout());
  for (const action of [{action:'confirm'},{action:'settle',verified:true,note:'已核实线下结算'},{action:'refund',note:'已核实线下退款'}]) {
    await orderAction(state,order,action);await orderAction(state,order,action);
  }
  const inbox = await call(state, '/work/notices');
  assert.deepEqual(inbox.items.map(n => n.message),['订单已取消，线下退款已登记','订单已登记线下结算','订单已确认']);
  assert.ok(inbox.items.every(n => n.kind==='order' && n.targetId===order.id));
});

test('address notes remain private and withdrawing visibility hides contact data', async () => {
  const state = createDemoState();
  await call(state, '/address-book/demo-admin', 'PUT', { group: '乡友', note: '只给自己看的备注', favorite: true });
  const own = await call(state, '/address-book');assert.equal(own[0].note, '只给自己看的备注');assert.equal(own[0].phone, undefined);
  const other = await call(state, '/address-book', 'GET', undefined, 'demo-admin');assert.ok(!JSON.stringify(other).includes('只给自己看的备注'));
  state.users[1].directoryVisible = false;
  const hidden = (await call(state, '/address-book'))[0];assert.equal(hidden.available, false);assert.equal(hidden.name, '联系人暂不可用');assert.equal(hidden.note, own[0].note);
  await assert.rejects(call(state, '/address-book', 'GET', undefined, 'guest'));
});

test('public display tracks signup aggregates and never exposes private profiles', async () => {
  const state = createDemoState();await call(state, '/events/demo-event/signup', 'POST');state.signups[0].status = 'checked_in';state.signups[0].hours = 2;
  const data = await call(state, '/display', 'GET', undefined, 'guest');assert.equal(data.hours, 2);assert.equal(data.slides.length, 2);assert.equal(data.months.length, 6);assert.ok(!JSON.stringify(data).includes('13800000001'));
  state.events[0].status = 'draft';assert.equal((await call(state, '/display')).hours, 0);
});

test('display upload requires admin and publication consent, withdrawal revokes guest access', async () => {
  const state = createDemoState(), file = new FormData();file.set('scope', 'display');file.set('file', new Blob(['demo video'], { type: 'video/mp4' }), 'demo.mp4');
  await assert.rejects(call(state, '/media/upload', 'POST', file));
  const media = await call(state, '/media/upload', 'POST', file, 'demo-admin');assert.equal(media.type, 'video');
  await assert.rejects(call(state, '/media/' + media.id, 'GET', undefined, 'guest'));
  const body = { title: '演示视频', mediaId: media.id, position: 0, seconds: 10, status: 'published' };
  await assert.rejects(call(state, '/display/slides', 'POST', body, 'demo-admin'));
  const slide = await call(state, '/display/slides', 'POST', { ...body, consent: true }, 'demo-admin');
  assert.ok(await call(state, '/media/' + media.id, 'GET', undefined, 'guest') instanceof Blob);
  await call(state, '/display/slides/' + slide.id, 'DELETE', undefined, 'demo-admin');
  await assert.rejects(call(state, '/media/' + media.id, 'GET', undefined, 'guest'));
});

test('video byte ranges support seeking and reject unsatisfiable requests', async () => {
  const blob = new Blob(['0123456789'], { type: 'video/mp4' });
  const response = demoBlobResponse(blob, 'bytes=2-5');assert.equal(response.status, 206);assert.equal(await response.text(), '2345');assert.equal(response.headers.get('Content-Range'), 'bytes 2-5/10');
  assert.equal(await demoBlobResponse(blob, 'bytes=-3').text(), '789');assert.equal(demoBlobResponse(blob, 'bytes=20-30').status, 416);assert.equal(demoBlobResponse(blob, 'bytes=-0').status, 416);
});

test('guide checklist is per member and filters unknown items', async () => {
  const state = createDemoState(), guide = (await call(state, '/life/entries?type=guide'))[0];
  await call(state, '/life/entries/' + guide.id + '/checklist', 'POST', { checked: [guide.checklist[0], 'unknown'] });
  assert.equal((await call(state, '/life/entries/' + guide.id + '/checklist')).checked.length, 1);
  assert.deepEqual((await call(state, '/life/entries/' + guide.id + '/checklist', 'GET', undefined, 'demo-admin')).checked, []);
});
