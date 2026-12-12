import { computed, onMounted, ref, watch } from 'vue';
import { type Row, requestId } from './domain';
import { useRequestScope } from './useRequestScope';
import { safeForumSourceUrl } from './railwayForum';

export type ShowcaseKind = 'talent' | 'business';
type API = (path: string, method?: string, body?: unknown) => Promise<any>;
export const showcaseStates: Record<string, string> = { draft: '草稿', published: '已发布', withdrawn: '已撤下' };
export const canManageShowcases = (user: Row | null) => user?.enabled === true && user.status === 'approved' && ['superadmin', 'admin'].includes(user.role);
export const showcaseLabels = (kind: ShowcaseKind) => kind === 'business'
  ? { name: '沭商汇', person: '创业者姓名', organization: '企业名称', description: '认识在外创业的沭阳人，了解他们的企业与业务。' }
  : { name: '沭阳英才', person: '人物姓名', organization: '所在单位', description: '记录沭阳各行各业的人物、专业与成就。' };

export function safeShowcaseUrl(value: unknown): string {
  return typeof value === 'string' && value.trim().length <= 500 ? safeForumSourceUrl(value) : '';
}
function checkRows(value: unknown): value is Row[] {
  return Array.isArray(value) && value.every(row => row && typeof row.id === 'string' && typeof row.name === 'string' && ['talent', 'business'].includes(row.kind));
}
const identity = (getUser: () => Row | null) => [getUser()?.id, getUser()?.role, getUser()?.status, getUser()?.enabled];

export function useShowcases(getKind: () => ShowcaseKind, getUser: () => Row | null, api: API) {
  const rows = ref<Row[]>([]), industries = ref<string[]>([]), cities = ref<string[]>([]);
  const query = ref(''), industry = ref(''), city = ref(''), selected = ref<Row | null>(null);
  const loading = ref(false), detailLoading = ref(false), error = ref('');
  const scope = useRequestScope();let listVersion = 0, detailVersion = 0;
  async function load() {
    const valid = scope.capture(), version = ++listVersion, kind = getKind();loading.value = true;error.value = '';
    try {
      const filters = { kind, q: query.value.trim().slice(0, 100), industry: industry.value, city: city.value };
      const queryString = Object.entries(filters).map(([key, value]) => key + '=' + encodeURIComponent(value)).join('&');
      const data = await api('/showcases?' + queryString);if (!valid() || version !== listVersion) return;
      if (!data || !checkRows(data.items) || data.items.some((row: Row) => row.kind !== kind) || !Array.isArray(data.industries) || !data.industries.every((item: unknown) => typeof item === 'string') || !Array.isArray(data.cities) || !data.cities.every((item: unknown) => typeof item === 'string')) throw new Error('栏目数据暂不可用，请重试');
      rows.value = data.items;industries.value = data.industries;cities.value = data.cities;
    } catch (e) { if (valid() && version === listVersion) { rows.value = [];error.value = (e as Error).message; } }
    finally { if (valid() && version === listVersion) loading.value = false; }
  }
  function back() { ++detailVersion;selected.value = null;detailLoading.value = false;error.value = ''; }
  function search() { back();return load(); }
  function resetFilters() { query.value = '';industry.value = '';city.value = '';return search(); }
  async function detail(row: Row) {
    const valid = scope.capture(), version = ++detailVersion, kind = getKind();detailLoading.value = true;selected.value = null;error.value = '';
    try {
      const data = await api('/showcases/' + encodeURIComponent(row.id));if (!valid() || version !== detailVersion) return;
      if (!data || data.id !== row.id || data.kind !== kind || typeof data.content !== 'string') throw new Error('详情数据暂不可用，请重试');
      selected.value = data;
    } catch (e) { if (valid() && version === detailVersion) error.value = (e as Error).message; }
    finally { if (valid() && version === detailVersion) detailLoading.value = false; }
  }
  watch(() => [getKind(), ...identity(getUser)], () => {
    scope.invalidate();++listVersion;++detailVersion;rows.value = [];industries.value = [];cities.value = [];selected.value = null;
    query.value = '';industry.value = '';city.value = '';loading.value = false;detailLoading.value = false;error.value = '';void load();
  }, { flush: 'sync' });
  onMounted(load);
  return { rows, industries, cities, query, industry, city, selected, loading, detailLoading, error, load, search, resetFilters, detail, back };
}

const textFields = ['name', 'title', 'organization', 'industry', 'city', 'hometown', 'summary', 'content', 'achievements', 'services', 'website', 'contact', 'coverId', 'source'] as const;
export function useShowcaseManager(getKind: () => ShowcaseKind, getUser: () => Row | null, api: API, changed: () => void = () => {}) {
  const allowed = computed(() => canManageShowcases(getUser())), rows = ref<Row[]>([]), form = ref<Row | null>(null), withdrawing = ref<Row | null>(null);
  const error = ref(''), message = ref(''), busy = ref(false), loading = ref(false), uploading = ref(false);
  const scope = useRequestScope();let listVersion = 0;
  async function load() {
    if (!allowed.value) return;const valid = scope.capture(), version = ++listVersion, kind = getKind();loading.value = true;error.value = '';
    try { const data = await api('/admin/showcases?kind=' + kind);if (!valid() || version !== listVersion) return;if (!checkRows(data) || data.some(row => row.kind !== kind)) throw new Error('栏目管理数据暂不可用，请重试');rows.value = data; }
    catch (e) { if (valid() && version === listVersion) { rows.value = [];error.value = (e as Error).message; } }
    finally { if (valid() && version === listVersion) loading.value = false; }
  }
  function edit(row?: Row) {
    if (!allowed.value || busy.value || uploading.value) return;
    error.value = '';message.value = '';withdrawing.value = null;
    form.value = row ? { ...row } : { ...Object.fromEntries(textFields.map(key => [key, ''])), kind: getKind(), consent: false, requestId: requestId(), status: 'draft' };
  }
  function cancel() { if (!busy.value && !uploading.value) { form.value = null;withdrawing.value = null;error.value = ''; } }
  async function save(status: 'draft' | 'published') {
    if (!allowed.value || !form.value || busy.value || uploading.value) return false;
    const target = form.value, valid = scope.capture();busy.value = true;error.value = '';message.value = '';
    try {
      const body: Row = { ...Object.fromEntries(textFields.map(key => [key, String(target[key] || '').trim()])), kind: getKind(), status, consent: target.consent === true, ...(target.id ? { revision: target.revision } : { requestId: target.requestId }) };
      if (body.website && !safeShowcaseUrl(body.website)) throw new Error('官网地址须为有效的 http:// 或 https:// 链接');
      if (status === 'published') {
        const required: Array<[string, number, string]> = [['name', 2, '姓名'], ['title', 2, '职务或专业头衔'], ['industry', 2, '行业'], ['city', 2, '所在城市'], ['summary', 10, '简介'], ['content', 20, '详细介绍'], ['source', 2, '资料来源']];
        if (getKind() === 'business') required.push(['organization', 2, '企业名称']);
        for (const [key, minimum, label] of required) if (body[key].length < minimum) throw new Error(label + '至少填写' + minimum + '个字');
        if (!body.consent) throw new Error('发布前请确认已取得人物、企业和图片的展示授权');
      }
      await api('/admin/showcases' + (target.id ? '/' + encodeURIComponent(target.id) : ''), target.id ? 'PUT' : 'POST', body);
      if (!valid()) return false;form.value = null;message.value = status === 'published' ? '已发布，访问者可以在栏目中查看。' : '草稿已保存，仅管理员可见。';changed();await load();return true;
    } catch (e) { if (valid()) error.value = (e as Error).message;return false; }
    finally { if (valid()) busy.value = false; }
  }
  async function withdraw() {
    if (!allowed.value || !withdrawing.value || busy.value || uploading.value) return;
    const target = withdrawing.value, valid = scope.capture();busy.value = true;error.value = '';message.value = '';
    try { await api('/admin/showcases/' + encodeURIComponent(target.id) + '/withdraw', 'POST', { revision: target.revision });if (!valid()) return;withdrawing.value = null;form.value = null;message.value = '已撤下，公开栏目不再展示。';changed();await load(); }
    catch (e) { if (valid()) error.value = (e as Error).message; }
    finally { if (valid()) busy.value = false; }
  }
  watch(() => [getKind(), ...identity(getUser)], () => { scope.invalidate();++listVersion;rows.value = [];form.value = null;withdrawing.value = null;busy.value = false;loading.value = false;uploading.value = false;error.value = '';message.value = '';void load(); }, { flush: 'sync' });
  onMounted(load);
  return { allowed, rows, form, withdrawing, error, message, busy, loading, uploading, load, edit, cancel, save, withdraw };
}
