// Isolated sample content for the public demo; never included in production data.
const fail = message => { throw new Error(message); };
const now = () => new Date().toISOString();
const publicFields = 'id kind name title organization industry city hometown summary content achievements services website contact coverId source status revision createdAt updatedAt'.split(' ');
const view = (row, manage = false) => Object.fromEntries([...publicFields, ...(manage ? ['consent'] : [])].map(key => [key, row[key]]));
export function prepareShowcases(state) {
  if (state.showcases) return;
  state.showcases = ['talent', 'business'].map(kind => ({
    id: 'demo-showcase-' + kind, kind, name: kind === 'talent' ? '人才介绍示例' : '创业者介绍示例',
    title: kind === 'talent' ? '专业领域与职务示例' : '企业创始人（示例）', organization: kind === 'talent' ? '示例工作单位' : '示例企业（非真实企业）',
    industry: kind === 'talent' ? '教育科研' : '制造业', city: '苏州', hometown: '江苏沭阳',
    summary: kind === 'talent' ? '了解人物的专业方向、成长经历与代表成果。此卡片用于演示栏目，不对应真实人物。' : '展示沭阳在外创业者与企业业务。此卡片用于演示栏目，不对应真实企业。',
    content: '这是一条栏目演示资料，不代表真实人物、企业或合作推荐。管理员可以在工作台新建介绍，填写经核实的经历、业务与来源，并在获得公开展示授权后发布。',
    achievements: '', services: kind === 'business' ? '企业产品、服务及合作方向可在此填写。' : '', website: '', contact: '', coverId: '', source: '平台虚构演示资料', consent: true,
    status: 'published', revision: 1, createdAt: now(), updatedAt: now()
  }));
}
export const canManageShowcases = actor => !!actor?.enabled && actor.status === 'approved' && ['admin', 'superadmin'].includes(actor.role);
export function demoShowcases(state, { path, method, body, actor, query }) {
  if (!/^\/(admin\/)?showcases(?:\/|$)/.test(path)) return;
  prepareShowcases(state);
  const read = method === 'GET', managed = path.startsWith('/admin/');
  if (managed && !canManageShowcases(actor)) fail('仅管理员可以管理栏目介绍');
  const text = (key, min = 0, max = 10000, input = body) => {
    if (input[key] != null && typeof input[key] !== 'string') fail('字段格式错误：' + key);
    const value = (input[key] || '').trim();if (value.length < min || value.length > max) fail('请检查字段长度：' + key);return value;
  };
  const kind = value => ['talent', 'business'].includes(value) ? value : fail('请选择有效栏目');
  const rows = selectedKind => state.showcases.filter(row => row.kind === selectedKind && (managed || row.status === 'published')).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id));
  if (read && ['/showcases', '/admin/showcases'].includes(path)) {
    const all = rows(kind(query.get('kind')));if (managed) return all.map(row => view(row, true));
    const q = text('q', 0, 100, Object.fromEntries(query)).toLowerCase();
    const industry = text('industry', 0, 50, Object.fromEntries(query)), city = text('city', 0, 60, Object.fromEntries(query));
    return { items: all.filter(row => (!industry || row.industry === industry) && (!city || row.city === city) && (!q || ['name','title','organization','summary','industry','city','hometown','services','achievements'].some(key => row[key]?.toLowerCase().includes(q)))).map(row => view(row)), industries: [...new Set(all.map(row => row.industry).filter(Boolean))].sort(), cities: [...new Set(all.map(row => row.city).filter(Boolean))].sort() };
  }
  const match = path.match(/^\/(?:admin\/)?showcases\/([^/]+)(\/withdraw)?$/);
  const previous = match ? state.showcases.find(row => row.id === match[1]) : null;
  if (match && !previous) fail('介绍不存在');
  if (read && !managed && match && !match[2]) { if (previous.status !== 'published') fail('这篇介绍尚未公开或已下架');return view(previous); }
  if (!managed || !(path === '/admin/showcases' && method === 'POST' || match && !match[2] && method === 'PUT' || match?.[2] && method === 'POST')) fail('不支持此操作');
  if (previous && (!Number.isInteger(body.revision) || body.revision !== previous.revision)) fail('介绍已被其他管理员修改，请刷新后重新编辑');
  if (match?.[2]) { Object.assign(previous, { status: 'withdrawn', revision: previous.revision + 1, updatedAt: now() });return view(previous, true); }
  if (!previous) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(body.requestId || '')) fail('提交编号无效');
    const replay = state.showcases.find(row => row.requestId === body.requestId && row.createdBy === actor.id);
    if (replay) { if (JSON.stringify(replay.requestPayload) !== JSON.stringify(body)) fail('该次提交已保存，请刷新后编辑原介绍');return view(replay, true); }
  }
  const selectedKind = kind(body.kind), published = body.status === 'published';
  if (previous && previous.kind !== selectedKind) fail('不能变更介绍所属栏目');
  if (!previous && state.showcases.filter(row => row.kind === selectedKind).length >= 500) fail('本栏目已达到500篇介绍');
  if (!['draft','published','withdrawn'].includes(body.status) || typeof body.consent !== 'boolean') fail('请检查状态和授权确认');
  if (published && !body.consent) fail('请先确认人物、企业及图片已获公开展示授权');
  const fields = { name: [published ? 2 : 0, 50], title: [published ? 2 : 0, 100], organization: [published && selectedKind === 'business' ? 2 : 0, 150], industry: [published ? 2 : 0, 50], city: [published ? 2 : 0, 60], hometown: [0,80], summary: [published ? 10 : 0,300], content: [published ? 20 : 0,10000], achievements: [0,3000], services: [0,3000], website: [0,500], contact: [0,200], source: [published ? 2 : 0,500], coverId: [0,80] };
  const values = Object.fromEntries(Object.entries(fields).map(([key, limits]) => [key, text(key, ...limits)]));
  if (values.website) { try { const url = new URL(values.website);if (!/^https?:\/\//.test(values.website) || !url.hostname || url.username || url.password || /[\s\\<>]/.test(values.website)) throw Error(); } catch { fail('网站链接须为完整的 http 或 https 地址'); } }
  const rowId = previous?.id || crypto.randomUUID(), photo = values.coverId ? state.media[values.coverId] : null;
  if (values.coverId && values.coverId !== previous?.coverId && (!photo || photo.scope !== 'showcase' || !photo.type.startsWith('image/') || photo.ownerId !== actor.id || photo.linked)) fail('请上传当前管理员的栏目图片');
  const row = { ...(previous || { id: rowId, createdBy: actor.id, requestId: body.requestId, requestPayload: structuredClone(body), createdAt: now() }), ...values, kind: selectedKind, status: body.status, consent: body.consent, revision: (previous?.revision || 0) + 1, updatedAt: now() };
  if (previous?.coverId && previous.coverId !== values.coverId) {
    const oldPhoto = state.media[previous.coverId];
    if (oldPhoto?.showcaseId === previous.id) { oldPhoto.linked = false;delete oldPhoto.showcaseId; }
  }
  if (photo) { photo.linked = true;photo.showcaseId = row.id; }
  state.showcases = [row, ...state.showcases.filter(item => item.id !== row.id)];return view(row, true);
}
