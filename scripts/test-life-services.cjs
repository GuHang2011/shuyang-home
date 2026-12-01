const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),vm=require('node:vm');
const root=path.join(__dirname,'../frontend'),ts=require(path.join(root,'node_modules/typescript')),vue=require(path.join(root,'node_modules/vue')),cache=new Map();
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file);const exports={};cache.set(file,exports);vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{exports,require(name){return name==='vue'?{...vue,onMounted(){},onUnmounted(){}}:load(path.join(path.dirname(file),name+'.ts'));},console,Date,Math,Set,encodeURIComponent,crypto:require('node:crypto').webcrypto});return exports;}
const {useLife}=load(path.join(root,'shared/useLife.ts')),{calendarFile}=load(path.join(root,'shared/life.ts'));
const later=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const local=new Map(),draft={get:k=>local.get(k)||'',set:(k,v)=>local.set(k,v),remove:k=>local.delete(k)};
const person=()=>vue.ref({id:'one',role:'member',status:'approved'});
const service=(user,api)=>useLife(()=>user.value,api,draft);
async function main(){let count=0;const scope=vue.effectScope();await scope.run(async()=>{
 {const user=person(),delayed=later(),life=service(user,async p=>p==='/life/entries/private'?delayed.promise:[]);const task=life.open('private');user.value=null;delayed.resolve({id:'private',type:'job',ownerId:'one'});await task;assert.equal(life.selected.value,null);assert.equal(life.applications.value.length,0);count++;}
 {const user=person(),a=later(),b=later(),life=service(user,async p=>p.endsWith('/a')?a.promise:p.endsWith('/b')?b.promise:[]);const first=life.open('a'),second=life.open('b');b.resolve({id:'b',type:'arrival'});await second;a.resolve({id:'a',type:'arrival'});await first;assert.equal(life.selected.value.id,'b');count++;}
 {const user=person(),delayed=later(),life=service(user,async p=>p.endsWith('/credential')?delayed.promise:[]);const task=life.getCredential({id:'order'});user.value={id:'two',role:'member',status:'approved'};delayed.resolve({code:'secret'});await task;assert.equal(life.credential.value,null);assert.equal(life.message.value,'');count++;}
 {const user=person(),delayed=later(),life=service(user,async p=>p.endsWith('/checklist')?delayed.promise:[]);life.selected.value={id:'guide'};const task=life.toggleCheck('材料');user.value=null;delayed.resolve({});await task;assert.equal(life.checked.value.length,0);count++;}
 {const user=person(),life=service(user,async()=>[]);life.type.value='help';life.form.value={type:'help',title:'第一位会员的草稿',photos:['private-photo']};life.keepDraft();assert.equal(JSON.parse(draft.get('shuyang-life-draft:one:help')).photos,undefined);user.value={id:'two',role:'member',status:'approved'};life.restoreDraft();assert.equal(life.form.value.title,undefined);user.value={id:'one',role:'member',status:'approved'};life.restoreDraft();assert.equal(life.form.value.title,'第一位会员的草稿');count++;}
 {const user=person(),life=service(user,async()=>[]);life.type.value='job';life.rows.value=[{id:1,type:'job',status:'open',region:'苏州吴中',title:'招聘',salary:'面议',employment:'兼职'},{id:2,type:'job',status:'closed',region:'苏州吴中',title:'旧岗位'},{id:3,type:'job',status:'open',expired:true,region:'苏州吴中',title:'过期岗位'}];assert.equal(life.filtered.value.length,1);life.employment.value='全职';assert.equal(life.filtered.value.length,0);count++;}
 {const user=person(),life=service(user,async()=>[]);life.selected.value={id:'help',type:'help',ownerId:'one',status:'confirming'};assert.ok(life.actions.value.some(a=>a.id==='resolve'));user.value={id:'helper',role:'member',status:'approved'};life.selected.value={id:'help',type:'help',ownerId:'one',status:'confirming'};assert.ok(!life.actions.value.some(a=>a.id==='resolve'));count++;}
 {const result=calendarFile({id:'evt',title:'乡情;活动,聚会\n第二行',location:'苏州',startsAt:'2026-12-01T01:00:00Z',endsAt:'2026-12-01T03:00:00Z'});assert.ok(result.includes('DTSTART:20261201T010000Z'));assert.ok(result.includes('SUMMARY:乡情\\;活动\\,聚会\\n第二行'));assert.ok(result.endsWith('END:VCALENDAR\r\n'));count++;}
 {const user=person(),delayed=later(),life=service(user,async(p,m)=>m==='POST'?delayed.promise:[]);life.selected.value={id:'help'};life.entryAction('close','关闭');life.note.value='已处理完毕';const task=life.confirmAction();user.value=null;delayed.resolve({});await task;assert.equal(life.selected.value,null);assert.equal(life.actionPrompt.value,null);count++;}
 {const user=person(),delayed=later(),life=service(user,async p=>p==='/life/entries/service'?delayed.promise:[]);const task=life.open('service');user.value={...user.value,name:'刷新后的同一会员'};delayed.resolve({id:'service',type:'arrival'});await task;assert.equal(life.selected.value.id,'service');count++;}
 {
   const title = '中'.repeat(22) + '🎉' + '文'.repeat(38);
   const event = { id: 'long', title, location: '淮安', startsAt: '2026-12-01T01:00:00Z', endsAt: '2026-12-01T03:00:00Z' };
   const ics = calendarFile(event);
   assert.ok(ics.split('\r\n').every(line => Buffer.byteLength(line, 'utf8') <= 75));
   assert.ok(Buffer.from(ics).toString('utf8').replace(/\r\n /g, '').includes('SUMMARY:' + title + '\r\n'));
   count++;
 }
 {
   const event = { id: 'newlines', title: '第一行\r第二行\r\n第三行\n第四行', location: '东门\r集合', startsAt: '2026-12-01T01:00:00Z', endsAt: '2026-12-01T03:00:00Z' };
   const ics = calendarFile(event).replace(/\r\n /g, '');
   assert.ok(ics.includes('SUMMARY:第一行\\n第二行\\n第三行\\n第四行\r\n'));
   assert.ok(ics.includes('LOCATION:东门\\n集合\r\n'));
   count++;
 }
 {
   const event = { id: 'invalid', title: '活动', location: '沭阳', startsAt: '2026-12-01T01:00:00Z', endsAt: '2026-12-01T03:00:00Z' };
   for (const status of ['cancelled', 'draft']) assert.throws(() => calendarFile({ ...event, status }), /取消或撤下/);
   for (const fields of [{ startsAt: '' }, { endsAt: 'invalid' }, { endsAt: event.startsAt }]) assert.throws(() => calendarFile({ ...event, ...fields }), /活动时间无效/);
   assert.ok(calendarFile({ ...event, status: 'published' }).includes('DTSTART:20261201T010000Z'));
   count++;
 }
 });scope.stop();console.log(`PASS: ${count} life-service regression scenarios`);}
main().catch(error=>{console.error(error);process.exitCode=1;});
