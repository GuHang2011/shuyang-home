const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../frontend'),vue=require(path.join(root,'node_modules/vue')),ts=require(path.join(root,'node_modules/typescript'));
const tests=[],test=(name,fn)=>tests.push({name,fn});
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve();await vue.nextTick();};
const item={id:'post-1',kind:'post',title:'会员互助'},action={label:'审核通过',url:'/posts/post-1/review',body:{status:'approved',editRevision:1},field:'note',hint:'审核说明',min:0,max:300};
const detail={...item,fields:[{label:'内容',value:'待审核内容'}],actions:[action],editForm:{title:'互助标题',content:'用于测试的完整互助说明内容',category:'生活互助',validDays:30,editRevision:1}};
const listing={items:[item],total:1,page:1,pages:1,counts:{all:1},through:8};
function harness(custom=()=>undefined,mode='mine'){
  const callbacks=[],mounts=[],timers=[],calls=[],cache=new Map(),user=vue.ref({id:'a',role:'member',status:'approved'}),selectedMode=vue.ref(mode),visible=vue.ref(true),document={hidden:false};let updates=0;
  function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file);const exports={};cache.set(file,exports);vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{exports,console,Set,Map,Date,Math,JSON,document,setInterval:fn=>{timers.push(fn);return 1;},clearInterval:()=>{},require:name=>name==='vue'?{...vue,onUnmounted:fn=>callbacks.push(fn),onMounted:fn=>mounts.push(fn)}:load(path.resolve(path.dirname(file),name+'.ts'))});return exports;}
  const api=async(p,m,b)=>{calls.push({p,m,b});const customResult=custom(p,m,b);if(customResult!==undefined)return customResult;if(p==='/work/summary')return {action:1,unread:2,canManage:false,pending:0};if(p.startsWith('/work/target'))return {...detail};if(p.startsWith('/work/items')||p.startsWith('/work/notices?'))return {...listing,items:listing.items.map(r=>({...r}))};return true;};
  const effect=vue.effectScope();let work,summary;effect.run(()=>{const module=load('shared/useWorkCenter.ts');work=module.useWorkCenter(()=>user.value,()=>selectedMode.value,api,()=>updates++);summary=module.useWorkSummary(()=>user.value,api,()=>visible.value);});mounts.forEach(fn=>fn());
  return {work,summary,user,mode:selectedMode,visible,document,timers,calls,load,updates:()=>updates,dispose(){callbacks.forEach(fn=>fn());effect.stop();}};
}
test('late private list is discarded immediately on logout',async()=>{const d=deferred(),h=harness(p=>p.startsWith('/work/items')?d.promise:undefined);try{h.user.value=null;d.resolve(listing);await flush();assert.equal(h.work.rows.value.length,0);assert.equal(h.work.total.value,0);}finally{h.dispose();}});
test('older filters cannot overwrite a newer result',async()=>{let slow=false;const d=deferred(),h=harness(p=>p.startsWith('/work/items')&&slow?d.promise:undefined);try{await flush();slow=true;const task=h.work.load();slow=false;h.work.selectFilter('done');await flush();d.resolve({...listing,items:[{id:'obsolete'}]});await task;assert.equal(h.work.rows.value[0].id,'post-1');assert.ok(h.calls.some(c=>c.p.includes('filter=done')));}finally{h.dispose();}});
test('role and board revocation clears private detail and discards its response',async()=>{const d=deferred(),h=harness(p=>p.startsWith('/work/target')?d.promise:undefined,'manage');try{await flush();const pending=h.work.open(item);h.user.value={...h.user.value,role:'member',forumBoards:[]};h.user.value={...h.user.value,role:'moderator',forumBoards:['乡情闲聊']};d.resolve(detail);await pending;assert.equal(h.work.selected.value,null);assert.equal(h.work.target.value,null);}finally{h.dispose();}});
test('switching selected item rejects an earlier detail',async()=>{const d=deferred(),h=harness(p=>p.includes('id=old')?d.promise:undefined);try{await flush();const old=h.work.open({...item,id:'old'});await h.work.open(item);d.resolve({...detail,id:'old'});await old;assert.equal(h.work.selected.value.id,'post-1');}finally{h.dispose();}});
test('unmounted page cannot mark notification read after delayed detail',async()=>{const d=deferred(),h=harness(p=>p.startsWith('/work/target')?d.promise:undefined,'notices');await flush();const task=h.work.open({...item,targetId:'post-1'});h.dispose();d.resolve(detail);await task;assert.equal(h.calls.filter(c=>c.m==='POST').length,0);});
test('unavailable target does not silently mark the notification read',async()=>{const h=harness(p=>p.startsWith('/work/target')?Promise.reject(Error('事项已不可用')):undefined,'notices');try{await flush();await h.work.open({...item,targetId:'post-1'});assert.match(h.work.detailError.value,/不可用/);assert.equal(h.calls.filter(c=>c.m==='POST').length,0);h.work.clearDetail();await h.work.markRead({id:'notice-1'});assert.ok(h.calls.some(c=>c.p==='/work/notices/notice-1/read'));}finally{h.dispose();}});
test('opening valid notice reads it only after current target is checked',async()=>{const h=harness(undefined,'notices');try{await flush();const row={id:'notice-1',kind:'post',targetId:'post-1',read:false};await h.work.open(row);assert.equal(row.read,true);assert.ok(h.calls.findIndex(c=>c.p.startsWith('/work/target'))<h.calls.findIndex(c=>c.p.endsWith('/read')));}finally{h.dispose();}});
test('batch read sends the last fetched snapshot boundary',async()=>{const h=harness(undefined,'notices');try{await flush();await h.work.markRead();assert.equal(h.calls.find(c=>c.p.endsWith('/read-through')).b.through,8);}finally{h.dispose();}});
test('malformed and failed lists stay distinguishable from an empty inbox',async()=>{let fail=true;const h=harness(p=>p.startsWith('/work/items')&&fail?{}:undefined);try{await flush();assert.ok(h.work.error.value);assert.equal(h.work.loading.value,false);fail=false;await h.work.load();assert.equal(h.work.error.value,'');assert.equal(h.work.rows.value.length,1);}finally{h.dispose();}});
test('double submit sends only one business mutation',async()=>{const d=deferred(),h=harness((p,m)=>m==='POST'?d.promise:undefined);try{await flush();await h.work.open(item);h.work.choose(action);const task=h.work.submit();await h.work.submit();assert.equal(h.calls.filter(c=>c.m==='POST').length,1);d.resolve(true);await task;assert.equal(h.work.busy.value,false);}finally{h.dispose();}});
test('failed operation preserves its text and revision for retry',async()=>{let fail=true;const h=harness((p,m)=>m==='POST'&&fail?Promise.reject(Error('网络暂不可用')):undefined);try{await flush();await h.work.open(item);h.work.choose(action);h.work.form.value.note='请补充具体活动地址';await h.work.submit();assert.equal(h.work.form.value.note,'请补充具体活动地址');assert.equal(h.work.form.value.editRevision,1);assert.ok(h.work.pending.value);fail=false;await h.work.submit();assert.equal(h.work.pending.value,null);}finally{h.dispose();}});
test('failed edit preserves all input and does not claim success',async()=>{const h=harness((p,m)=>m==='PUT'?Promise.reject(Error('版本已变化')):undefined);try{await flush();await h.work.open(item);h.work.edit();h.work.editForm.value.title='新的互助标题';await h.work.submit();assert.equal(h.work.editing.value,true);assert.equal(h.work.editForm.value.title,'新的互助标题');assert.equal(h.work.message.value,'');assert.equal(h.updates(),0);}finally{h.dispose();}});
test('account switch during mutation cannot reopen the old task',async()=>{const d=deferred(),h=harness((p,m)=>m==='POST'?d.promise:undefined);try{await flush();await h.work.open(item);h.work.choose(action);const task=h.work.submit();h.user.value={id:'b',role:'member',status:'approved'};d.resolve(true);await task;assert.equal(h.work.selected.value,null);assert.equal(h.updates(),0);}finally{h.dispose();}});
test('required reasons and invalid help edit never send a mutation',async()=>{const h=harness();try{await flush();await h.work.open(item);h.work.choose({...action,min:5});await h.work.submit();h.work.edit();h.work.editForm.value.title='';await h.work.submit();assert.equal(h.calls.filter(c=>c.m).length,0);}finally{h.dispose();}});
test('summary requests pause in background and preserve last count on failure',async()=>{let fail=false;const h=harness(p=>p==='/work/summary'&&fail?Promise.reject(Error('offline')):undefined);try{await flush();h.visible.value=false;await vue.nextTick();const count=h.calls.length;await h.timers[0]();assert.equal(h.calls.length,count);h.visible.value=true;await flush();h.document.hidden=true;const hidden=h.calls.length;await h.timers[0]();assert.equal(h.calls.length,hidden);h.document.hidden=false;fail=true;await h.summary.refreshSummary();assert.equal(h.summary.summary.value.unread,2);assert.equal(h.summary.summaryError.value,true);}finally{h.dispose();}});
test('summary from previous account cannot replace the current badge',async()=>{let slow=false;const d=deferred(),h=harness(p=>p==='/work/summary'&&slow?d.promise:undefined);try{await flush();slow=true;const task=h.summary.refreshSummary();h.user.value=null;d.resolve({unread:99});await task;assert.equal(h.summary.summary.value,null);}finally{h.dispose();}});
test('help discovery combines normalized query, area and progress without changing source',()=>{const h=harness();try{const source=[{title:'Vue 求助',content:'同行交流',category:'生活互助',district:'苏州吴中',progressState:'open'},{title:'Vue 已办结',content:'同行交流',category:'生活互助',district:'苏州吴中',progressState:'resolved'}];const discovery=h.load('shared/useWorkCenter.ts').useHelpDiscovery(()=>source,()=> '生活互助',()=> ' VUE ');assert.equal(discovery.rows.value.length,1);discovery.progress.value='resolved';discovery.district.value=' 吴中 ';assert.equal(discovery.rows.value[0].progressState,'resolved');discovery.district.value='园区';assert.equal(discovery.rows.value.length,0);assert.equal(source.length,2);}finally{h.dispose();}});
const notice = {id:'notice-1',kind:'post',targetId:'post-1',read:false};
function inbox(waitForRead) {
  let read = false;
  return harness((p, m) => {
    if (p === '/work/notices/notice-1/read' && m === 'POST') {
      return Promise.resolve(waitForRead).then(() => { read = true; });
    }
    if (p.startsWith('/work/notices?')) {
      const items = read && p.includes('unread=true') ? [] : [{...notice, read}];
      return {...listing, items, total: items.length};
    }
  }, 'notices');
}

test('opening the last unread notice reconciles the unread filter and total', async () => {
  const h = inbox();
  try {
    h.work.selectFilter('unread');
    await flush();
    await h.work.open(h.work.rows.value[0]);
    assert.equal(h.work.selected.value.id, notice.targetId);
    h.work.clearDetail();
    assert.equal(h.work.total.value, 0);
    assert.equal(h.work.rows.value.length, 0);
    h.work.selectFilter('all');
    await flush();
    assert.equal(h.work.rows.value[0].read, true);
  } finally { h.dispose(); }
});

test('a read confirmed after returning to the list refreshes the badge and current filter', async () => {
  const delayedRead = deferred(), h = inbox(delayedRead.promise);
  try {
    await flush();
    const reading = h.work.open(h.work.rows.value[0]);
    await flush();
    assert.ok(h.calls.some(c => c.p === '/work/notices/notice-1/read'));
    h.work.clearDetail();
    h.work.selectFilter('unread');
    await flush();
    delayedRead.resolve();
    await reading;
    assert.equal(h.work.target.value, null);
    assert.equal(h.updates(), 1);
    assert.equal(h.work.total.value, 0);
  } finally { h.dispose(); }
});

test('acknowledging a read for a previous account cannot refresh the new account', async () => {
  const delayedRead = deferred(), h = inbox(delayedRead.promise);
  try {
    await flush();
    const reading = h.work.open(h.work.rows.value[0]);
    await flush();
    h.user.value = {...h.user.value, id:'b'};
    await flush();
    const requestCount = h.calls.length;
    delayedRead.resolve();
    await reading;
    assert.equal(h.updates(), 0);
    assert.equal(h.work.selected.value, null);
    assert.equal(h.calls.length, requestCount);
  } finally { h.dispose(); }
});

test('resubmission is locked until the refreshed task and list are both ready', async () => {
  const delayedList = deferred();
  let slow = false;
  const h = harness(p => slow && p.startsWith('/work/items?') ? delayedList.promise : undefined);
  try {
    await flush();
    await h.work.open(item);
    h.work.choose(action);
    slow = true;
    const submitting = h.work.submit();
    await flush();
    assert.equal(h.work.loading.value, true);
    h.work.choose(action);
    assert.equal(h.work.pending.value, null);
    assert.equal(h.work.busy.value, true);
    await h.work.submit();
    assert.equal(h.calls.filter(c => c.m === 'POST').length, 1);
    delayedList.resolve(listing);
    await submitting;
    assert.equal(h.work.busy.value, false);
  } finally { h.dispose(); }
});

test('disabling an account clears private data and prevents late responses restoring it', async () => {
  const delayedList = deferred(), delayedSummary = deferred();
  let slow = false;
  const h = harness(p => {
    if (slow && p.startsWith('/work/items?')) return delayedList.promise;
    if (slow && p === '/work/summary') return delayedSummary.promise;
  });
  try {
    await flush();
    await h.work.open(item);
    slow = true;
    const listingRequest = h.work.load(), summaryRequest = h.summary.refreshSummary();
    h.user.value.enabled = false;
    assert.equal(h.work.allowed.value, false);
    assert.equal(h.work.selected.value, null);
    assert.equal(h.work.total.value, 0);
    assert.equal(h.summary.summary.value, null);
    const requestCount = h.calls.length;
    delayedList.resolve(listing);
    delayedSummary.resolve({unread:50});
    await Promise.all([listingRequest, summaryRequest, h.work.load(), h.work.open(item), h.summary.refreshSummary()]);
    assert.equal(h.calls.length, requestCount);
    assert.equal(h.work.rows.value.length, 0);
    assert.equal(h.summary.summary.value, null);
    slow = false;
    h.user.value.enabled = true;
    await flush();
    assert.equal(h.work.rows.value.length, 1);
    assert.equal(h.summary.summary.value.unread, 2);
  } finally { h.dispose(); }
});
(async()=>{let failed=0;for(const {name,fn} of tests)try{await fn();console.log('PASS:',name);}catch(e){failed++;console.error('FAIL:',name,e);}console.log(`${tests.length-failed}/${tests.length} work center scenarios passed`);process.exitCode=failed?1:0;})();
