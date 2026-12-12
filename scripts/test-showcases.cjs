const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const frontend = path.resolve(__dirname, '../frontend'), vue = require(path.join(frontend, 'node_modules/vue')), ts = require(path.join(frontend, 'node_modules/typescript'));
const tests = [], test = (name, run) => tests.push({ name, run });
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const flush = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); await vue.nextTick(); };
const person = (id, kind = 'talent') => ({ id, kind, name: '测试人物', content: '栏目详细介绍内容', revision: 1, status: 'draft' });
const listing = (...items) => ({ items, industries: ['教育科研'], cities: ['苏州'] });
const authorized = () => ({ id: 'admin-a', role: 'admin', status: 'approved', enabled: true });
function harness(manage = false, custom = () => undefined) {
  const cache = new Map(), unmounts = [], calls = [], user = vue.ref(authorized()), kind = vue.ref('talent');
  function load(file) {
    file = path.resolve(file); if (cache.has(file)) return cache.get(file);
    const exports = {}; cache.set(file, exports);
    const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
    vm.runInNewContext(source, { exports, console, URL, Intl, crypto: globalThis.crypto, Date, Math, Error, encodeURIComponent,
      require: name => name === 'vue' ? { ...vue, onMounted() {}, onUnmounted: fn => unmounts.push(fn) } : load(path.resolve(path.dirname(file), name + '.ts')) });
    return exports;
  }
  const api = async (url, method, body) => {
    calls.push({ url, method, body }); const result = custom(url, method, body);
    return result === undefined ? manage ? [] : listing() : result;
  };
  const effect = vue.effectScope(); let state, helpers;
  effect.run(() => { helpers = load(path.join(frontend, 'shared/useShowcases.ts'));state = helpers[manage ? 'useShowcaseManager' : 'useShowcases'](() => kind.value, () => user.value, api); });
  return { state, helpers, calls, user, kind, dispose() { unmounts.forEach(fn => fn());effect.stop(); } };
}

for (const failure of [false, true]) test(`public latest filters win over an older ${failure ? 'error' : 'result'}`, async () => {
  const a = deferred(), b = deferred();let n = 0;
  const h = harness(false, () => ++n === 1 ? a.promise : b.promise);
  try {
    h.state.query.value = '旧查询';const first = h.state.search();h.state.query.value = '最新查询';const second = h.state.search();
    b.resolve(listing(person('latest')));await second;
    failure ? a.reject(Error('旧查询错误')) : a.resolve(listing(person('old')));await first;
    assert.equal(h.state.rows.value[0].id, 'latest');assert.equal(h.state.error.value, '');assert.equal(h.state.loading.value, false);
  } finally { h.dispose(); }
});
test('search encodes punctuation and sends exact industry and city filters', async () => {
  const h = harness();try {
    h.state.query.value = ' 创业 & AI? ';h.state.industry.value = '信息/技术';h.state.city.value = '苏州';await h.state.search();
    const query = new URL(h.calls[0].url, 'https://test.invalid').searchParams;
    assert.equal(query.get('kind'), 'talent');assert.equal(query.get('q'), '创业 & AI?');assert.equal(query.get('industry'), '信息/技术');assert.equal(query.get('city'), '苏州');
    await h.state.resetFilters();assert.equal(h.state.query.value, '');assert.equal(h.state.industry.value, '');assert.equal(h.state.city.value, '');
  } finally { h.dispose(); }
});
test('opening another detail and returning to list both invalidate pending detail responses', async () => {
  const a = deferred(), b = deferred(), h = harness(false, url => url.endsWith('/a') ? a.promise : b.promise);
  try {
    const first = h.state.detail(person('a')), second = h.state.detail(person('b'));
    b.resolve(person('b'));await second;a.resolve(person('a'));await first;assert.equal(h.state.selected.value.id, 'b');
    const c = deferred(), other = harness(false, () => c.promise);
    try { const task = other.state.detail(person('c'));other.state.back();c.reject(Error('已返回的错误'));await task;assert.equal(other.state.selected.value, null);assert.equal(other.state.detailLoading.value, false);assert.equal(other.state.error.value, ''); } finally { other.dispose(); }
  } finally { h.dispose(); }
});
test('switching between talent and business ignores old lists and details', async () => {
  const list = deferred(), detail = deferred(), h = harness(false, url => url.startsWith('/showcases/') ? detail.promise : url.includes('kind=talent') ? list.promise : listing(person('company', 'business')));
  try {
    const first = h.state.load(), second = h.state.detail(person('old'));
    h.kind.value = 'business';await flush();assert.equal(h.state.rows.value[0].id, 'company');
    list.resolve(listing(person('old')));detail.resolve(person('old'));await Promise.all([first, second]);
    assert.equal(h.state.rows.value[0].kind, 'business');assert.equal(h.state.selected.value, null);assert.equal(h.state.error.value, '');
  } finally { h.dispose(); }
});
test('identity changes and unmount discard pending public results', async () => {
  const old = deferred(), h = harness(false, () => old.promise);
  try { const task = h.state.load();h.user.value = null;h.dispose();old.resolve(listing(person('old')));await task;await flush();assert.equal(h.state.rows.value.length, 0);assert.equal(h.state.selected.value, null); } finally { /* disposed above */ }
});
test('malformed responses produce a readable error and never expose another column', async () => {
  const h = harness(false, () => listing(person('wrong', 'business')));
  try { await h.state.load();assert.equal(h.state.rows.value.length, 0);assert.match(h.state.error.value, /栏目数据暂不可用/); } finally { h.dispose(); }
});
test('disabling an administrator clears private data and refuses new manager operations', async () => {
  const late = deferred(), h = harness(true, () => late.promise);
  try {
    h.state.rows.value = [person('private')];h.state.edit(person('private'));h.state.withdrawing.value = person('private');const pending = h.state.load();
    h.user.value.enabled = false;
    assert.equal(h.state.allowed.value, false);assert.equal(h.state.rows.value.length, 0);assert.equal(h.state.form.value, null);assert.equal(h.state.withdrawing.value, null);
    const before = h.calls.length;h.state.edit();await h.state.save('draft');await h.state.withdraw();await h.state.load();assert.equal(h.calls.length, before);
    late.resolve([person('old-private')]);await pending;assert.equal(h.state.rows.value.length, 0);assert.equal(h.state.loading.value, false);
  } finally { h.dispose(); }
});
test('revoking the admin role invalidates a pending save and keeps the new view clean', async () => {
  const late = deferred(), h = harness(true, (_url, method) => method === 'POST' ? late.promise : []);
  try {
    h.state.edit();h.state.form.value.name = '旧管理员草稿';const pending = h.state.save('draft');h.user.value.role = 'member';
    late.resolve(person('saved'));assert.equal(await pending, false);assert.equal(h.state.allowed.value, false);assert.equal(h.state.form.value, null);assert.equal(h.state.message.value, '');assert.equal(h.state.busy.value, false);
  } finally { h.dispose(); }
});
test('manager save locks duplicate submits and preserves a draft after a current error', async () => {
  const late = deferred(), h = harness(true, (_url, method) => method === 'POST' ? late.promise : []);
  try {
    h.state.edit();h.state.form.value.name = '保留草稿';const requestId = h.state.form.value.requestId;
    const pending = h.state.save('draft');assert.equal(await h.state.save('draft'), false);assert.equal(h.calls.filter(c => c.method === 'POST').length, 1);
    h.state.cancel();assert.equal(h.state.form.value.name, '保留草稿');late.reject(Error('请检查网络'));assert.equal(await pending, false);
    assert.equal(h.state.form.value.name, '保留草稿');assert.equal(h.state.form.value.requestId, requestId);assert.equal(h.state.error.value, '请检查网络');assert.equal(h.state.busy.value, false);
  } finally { h.dispose(); }
});
test('withdraw revision conflicts preserve the selection and allow refreshing without repeating the write', async () => {
  const h = harness(true, (_url, method) => method === 'POST' ? Promise.reject(Error('介绍已被其他管理员修改，请刷新后重新编辑')) : [person('current')]);
  try {
    h.state.withdrawing.value = person('current');await h.state.withdraw();
    assert.equal(h.state.withdrawing.value.id, 'current');assert.match(h.state.error.value, /刷新后重新编辑/);assert.equal(h.state.busy.value, false);
    assert.equal(h.calls[0].body.revision, 1);await h.state.load();assert.equal(h.state.rows.value[0].id, 'current');
    assert.equal(h.calls.filter(call => call.method === 'POST').length, 1);
  } finally { h.dispose(); }
});
test('latest management list wins and a business switch discards a pending talent save', async () => {
  const a = deferred(), b = deferred(), write = deferred();let reads = 0;
  const h = harness(true, (url, method) => method === 'POST' ? write.promise : url.includes('business') ? [person('business', 'business')] : ++reads === 1 ? a.promise : b.promise);
  try {
    const first = h.state.load(), second = h.state.load();b.resolve([person('latest')]);await second;a.resolve([person('stale')]);await first;
    assert.equal(h.state.rows.value[0].id, 'latest');h.state.edit();const pending = h.state.save('draft');h.kind.value = 'business';await flush();
    write.resolve(person('saved'));assert.equal(await pending, false);assert.equal(h.state.form.value, null);assert.equal(h.state.rows.value[0].id, 'business');assert.equal(h.state.message.value, '');
  } finally { h.dispose(); }
});
test('publication validates authorization and unsafe website before sending a write', async () => {
  const h = harness(true);try {
    h.state.edit();Object.assign(h.state.form.value, { name: '测试人物', title: '专业职务', industry: '教育科研', city: '苏州', summary: '这是用于回归验证的人物简介。', content: '这是用于回归验证的人物经历介绍，资料仅用于自动测试。', source: '本人授权提供' });
    assert.equal(await h.state.save('published'), false);assert.match(h.state.error.value, /展示授权/);assert.equal(h.calls.length, 0);
    h.state.form.value.consent = true;h.state.form.value.website = 'javascript:alert(1)';assert.equal(await h.state.save('published'), false);assert.match(h.state.error.value, /官网地址/);assert.equal(h.calls.length, 0);
    h.state.form.value.website = 'https://example.org/about';assert.equal(await h.state.save('published'), true);assert.equal(h.calls[0].body.status, 'published');assert.equal(h.calls[0].body.consent, true);assert.equal(h.state.form.value, null);
  } finally { h.dispose(); }
});
test('safe website helper rejects script, credentials, malformed ports and protocol-relative URLs', () => {
  const h = harness();try {
    for (const input of ['javascript:alert(1)', '//example.org', 'https://user:pass@example.org', 'https://example.org:99999', 'https://example.org/\npath', 'https://example.org/<script>']) assert.equal(h.helpers.safeShowcaseUrl(input), '', input);
    assert.equal(h.helpers.safeShowcaseUrl('https://example.org/about'), 'https://example.org/about');
  } finally { h.dispose(); }
});

async function addDemoTests() {
  const { createDemoState, upgradeDemoState, demoRequest } = await import(pathToFileURL(path.join(frontend, 'demo/demo-runtime.mjs')).href);
  const { randomUUID } = require('node:crypto');
  const call = (state, route, method = 'GET', body, actor = 'demo-admin') => demoRequest(state, new Request('https://demo.invalid/api' + route, { method, headers: { Authorization: 'Bearer ' + actor, ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) }));
  const draft = (kind = 'talent') => ({ kind, requestId: randomUUID(), status: 'draft', consent: false, name: '回归测试人物' });
  const published = (kind = 'talent') => ({ ...draft(kind), status: 'published', consent: true, title: '专业负责人', organization: '回归测试企业', industry: '教育科研', city: '南京', hometown: '江苏沭阳', summary: '这是介绍人物或企业的自动测试资料，不是真实信息。', content: '这是一篇用于验证栏目生命周期的详细介绍，包含人物专业方向与企业业务等测试内容。', source: '自动测试资料', achievements: '成果关键词：精密检测', services: '业务关键词：智能设备', website: 'https://example.org/company', contact: '公开合作邮箱：example@example.org' });
  test('demo upgrades preserve removed samples and existing editorial changes', () => {
    const state = createDemoState();state.showcases = state.showcases.filter(row => row.kind !== 'talent');state.showcases[0].summary = '管理员已经修改的介绍';upgradeDemoState(state);
    assert.equal(state.showcases.length, 1);assert.equal(state.showcases[0].summary, '管理员已经修改的介绍');
  });
  test('demo rejects public management, moderator access and disabled administrators', async () => {
    const state = createDemoState();state.users.push({ ...state.users.find(row => row.id === 'demo-admin'), id: 'disabled-admin', enabled: false }, { ...state.users[0], id: 'mod', role: 'moderator' });
    for (const actor of ['guest', 'demo-member', 'mod', 'disabled-admin']) {
      await assert.rejects(call(state, '/admin/showcases?kind=talent', 'GET', undefined, actor));
      await assert.rejects(call(state, '/admin/showcases', 'POST', draft(), actor));
    }
  });
  for (const kind of ['talent', 'business']) test(`demo ${kind} lifecycle enforces draft privacy, authorization, revisions and withdrawal`, async () => {
    const state = createDemoState(), body = draft(kind), row = await call(state, '/admin/showcases', 'POST', body), route = '/admin/showcases/' + row.id;
    assert.equal(row.status, 'draft');assert.equal(row.revision, 1);
    await assert.rejects(call(state, '/showcases/' + row.id, 'GET', undefined, 'guest'));
    assert.equal((await call(state, '/showcases?kind=' + kind, 'GET', undefined, 'guest')).items.some(item => item.id === row.id), false);
    const ready = { ...published(kind), revision: row.revision };
    await assert.rejects(call(state, route, 'PUT', { ...ready, consent: false }), /授权/);
    await assert.rejects(call(state, route, 'PUT', { ...ready, source: '' }), /source/);
    const saved = await call(state, route, 'PUT', ready);assert.equal(saved.revision, 2);
    const detail = await call(state, '/showcases/' + row.id, 'GET', undefined, 'guest');assert.equal(detail.name, ready.name);assert.equal(detail.source, ready.source);assert.equal(detail.consent, undefined);assert.equal(detail.createdBy, undefined);assert.equal(detail.requestPayload, undefined);
    await assert.rejects(call(state, route, 'PUT', ready), /已被其他管理员修改/);
    const beforeWithdrawal = structuredClone(state);await assert.rejects(call(state, route + '/withdraw', 'POST', { revision: row.revision }), /已被其他管理员修改/);assert.deepEqual(state, beforeWithdrawal);
    const removed = await call(state, route + '/withdraw', 'POST', { revision: saved.revision });assert.equal(removed.status, 'withdrawn');assert.equal(removed.revision, 3);
    await assert.rejects(call(state, '/showcases/' + row.id, 'GET', undefined, 'guest'));
    assert.equal((await call(state, '/admin/showcases?kind=' + kind)).find(item => item.id === row.id).status, 'withdrawn');
  });
  test('demo search includes professional achievements and business services with exact city and industry facets', async () => {
    const state = createDemoState(), row = await call(state, '/admin/showcases', 'POST', published('business'));
    for (const q of ['精密检测', '智能设备']) {
      const result = await call(state, '/showcases?kind=business&q=' + encodeURIComponent(q) + '&city=' + encodeURIComponent('南京') + '&industry=' + encodeURIComponent('教育科研'), 'GET', undefined, 'guest');
      assert.deepEqual(result.items.map(item => item.id), [row.id]);assert.ok(result.cities.includes('苏州'));assert.ok(result.cities.includes('南京'));
    }
    assert.equal((await call(state, '/showcases?kind=business&q=' + encodeURIComponent('智能设备') + '&city=' + encodeURIComponent('苏州'), 'GET', undefined, 'guest')).items.length, 0);
  });
  test('demo creation retries return the original row and reject a changed payload', async () => {
    const state = createDemoState(), body = draft(), row = await call(state, '/admin/showcases', 'POST', body), snapshot = structuredClone(state);
    assert.equal((await call(state, '/admin/showcases', 'POST', body)).id, row.id);assert.deepEqual(state, snapshot);
    await assert.rejects(call(state, '/admin/showcases', 'POST', { ...body, name: '另一个人物' }), /该次提交已保存/);assert.deepEqual(state, snapshot);
  });
  test('demo validates website safety, business name and immutable column before mutation', async () => {
    const state = createDemoState(), row = await call(state, '/admin/showcases', 'POST', draft()), before = structuredClone(state);
    for (const value of ['javascript:alert(1)', '//example.org', 'https://user:pass@example.org', 'https://example.org:99999', 'https://example.org/<script>']) await assert.rejects(call(state, '/admin/showcases', 'POST', { ...published(), website: value }), /网站链接/);
    await assert.rejects(call(state, '/admin/showcases', 'POST', { ...published('business'), organization: '' }), /organization/);
    await assert.rejects(call(state, '/admin/showcases/' + row.id, 'PUT', { ...published('business'), revision: 1 }), /所属栏目/);assert.deepEqual(state, before);
  });
  test('demo draft images become public only while attached to a published introduction', async () => {
    const state = createDemoState();
    const upload = async (actor = 'demo-admin') => { const form = new FormData();form.set('scope', 'showcase');form.set('file', new Blob(['test-image-content'], { type: 'image/png' }), 'portrait.png');return call(state, '/media/upload', 'POST', form, actor); };
    await assert.rejects(upload('demo-member'), /管理员/);const photo = await upload();
    const row = await call(state, '/admin/showcases', 'POST', { ...draft(), coverId: photo.id });
    for (const actor of ['guest', 'demo-member']) await assert.rejects(call(state, '/media/' + photo.id, 'GET', undefined, actor), /尚未公开/);
    const ready = await call(state, '/admin/showcases/' + row.id, 'PUT', { ...published(), coverId: photo.id, revision: row.revision });
    assert.ok(await call(state, '/media/' + photo.id, 'GET', undefined, 'guest') instanceof Blob);
    await assert.rejects(call(state, '/admin/showcases', 'POST', { ...published(), coverId: photo.id }), /当前管理员的栏目图片/);
    const replacement = await upload(), changed = await call(state, '/admin/showcases/' + row.id, 'PUT', { ...published(), coverId: replacement.id, revision: ready.revision });
    assert.equal(state.media[photo.id].linked, false);assert.equal(state.media[photo.id].showcaseId, undefined);
    await assert.rejects(call(state, '/media/' + photo.id, 'GET', undefined, 'guest'), /尚未公开/);
    const cleared = await call(state, '/admin/showcases/' + row.id, 'PUT', { ...published(), coverId: '', revision: changed.revision });
    assert.equal(state.media[replacement.id].linked, false);assert.equal(state.media[replacement.id].showcaseId, undefined);
    assert.equal(cleared.coverId, '');
    await call(state, '/admin/showcases/' + row.id + '/withdraw', 'POST', { revision: cleared.revision });
    await assert.rejects(call(state, '/media/' + photo.id, 'GET', undefined, 'guest'), /尚未公开/);assert.ok(await call(state, '/media/' + photo.id) instanceof Blob);
  });
}

(async () => {
  await addDemoTests();let passed = 0;
  for (const { name, run } of tests) { try { await run();passed++;console.log('PASS:', name); } catch (error) { console.error('FAIL:', name, error.stack || error.message); } }
  console.log(`${passed}/${tests.length} showcase regressions passed`);process.exitCode = passed === tests.length ? 0 : 1;
})().catch(error => { console.error(error);process.exitCode = 1; });
