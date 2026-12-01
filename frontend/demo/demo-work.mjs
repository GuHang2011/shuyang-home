// The Pages demo stores these business notifications in the recipient's local demo database.
export function notifyMember(state, recipientId, kind, targetId, message) {
  if (!recipientId) return;
  const notices = state.businessNotices ||= [];
  const sequence = (notices.at(-1)?.sequence || 0) + 1;
  notices.push({id:crypto.randomUUID(), recipientId, kind, targetId, message, sequence, read:false, createdAt:new Date().toISOString()});
}

function pageOf(rows, requested) {
  const page = Number(requested ?? 1);
  if (!Number.isInteger(page) || page < 1 || page > 100000) throw Error('页码无效');
  const pages = Math.max(1, Math.ceil(rows.length / 20));
  const actual = Math.min(page, pages), start = (actual - 1) * 20;
  return {items:rows.slice(start, start + 20), total:rows.length, page:actual, pages};
}

export function memberNotices(state, actor) {
  return (state.businessNotices || []).filter(row => row.recipientId === actor.id).reverse();
}

export function inboxRequest(rows, path, method, query, body) {
  const through = rows[0]?.sequence || 0;
  if (method === 'GET' && path === '/work/notices') {
    const filtered = query.get('unread') === 'true' ? rows.filter(n => !n.read) : rows;
    const page = pageOf(filtered, query.get('page'));
    return {...page, through, items:page.items.map(({id, message, kind, targetId, createdAt, read}) => ({id, message, kind, targetId, createdAt, read}))};
  }
  if (method === 'POST' && path === '/work/notices/read-through') {
    if (!Number.isSafeInteger(body.through) || body.through < 0 || body.through > through) throw Error('请刷新通知后重试');
    for (const row of rows) if (row.sequence <= body.through) row.read = true;
    return true;
  }
  const match = /^\/work\/notices\/([^/]+)\/read$/.exec(path);
  if (method === 'POST' && match) {
    const row = rows.find(n => n.id === match[1]);
    if (!row) throw Error('通知不存在');
    row.read = true;
    return true;
  }
  throw Error('通知操作无效');
}

const sections = ['action', 'waiting', 'upcoming', 'done'];
const kinds = ['user','signup','post','order','exchange','contact_exchange','crowd_pledge','event_proposal','forum_topic','forum_reply','resource','advertisement','crowd_project','life_entry'];
export function workPage(rows, manage, query) {
  const kind = query.get('kind') || 'all', filter = query.get('filter') || 'all';
  if (kind !== 'all' && !kinds.includes(kind)) throw Error('事项类型无效');
  if (filter !== 'all' && filter !== 'overdue' && !sections.includes(filter)) throw Error('筛选条件无效');
  const counts = {all:rows.length, action:0, waiting:0, upcoming:0, done:0};
  for (const row of rows) counts[row.section]++;
  const yesterday = Date.now() - 24 * 3600000;
  const filtered = rows.filter(row => (kind === 'all' || row.kind === kind) && (filter === 'all' || row.section === filter || filter === 'overdue' && Date.parse(row.waitingSince) < yesterday));
  filtered.sort((a, b) => {
    const difference = manage ? a.waitingSince.localeCompare(b.waitingSince)
      : sections.indexOf(a.section) - sections.indexOf(b.section) || (a.deadline || '9999').localeCompare(b.deadline || '9999') || b.updatedAt.localeCompare(a.updatedAt);
    return difference || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id);
  });
  return {...pageOf(filtered, query.get('page')), counts};
}

export function signupDetail(item, signup, event) {
  const fields = [], actions = [], result = {...item, fields, actions};
  if (!event) {
    fields.push({label:'记录说明',value:'关联活动已不可用，请联系组织者核对；其他事项可正常处理。'});
    return result;
  }
  for (const [key,label] of [['location','集合地点'],['startsAt','开始时间（北京时间）'],['endsAt','结束时间（北京时间）'],['description','活动介绍']]) {
    if (event[key]) fields.push({label,value:event[key]});
  }
  if (signup.status === 'checked_in' && event.category === '公益志愿') {
    if (signup.hoursFinalized || signup.checkinMethod !== 'location') fields.push({label:'已核定志愿时长',value:String(signup.hours ?? 0)});
    else fields.push({label:'志愿时长',value:'待核定'});
  }
  if (signup.status === 'registered' && event.status === 'published') {
    const {id,title,startsAt,endsAt,location} = event;
    result.navigate = 'checkin';
    result.event = {id,title,startsAt,endsAt,location};
    if (Date.parse(startsAt) > Date.now()) actions.push({label:'取消报名', url:'/events/'+id+'/cancel-signup',body:{}});
  }
  return result;
}
