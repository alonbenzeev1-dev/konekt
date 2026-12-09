import { DEMO_UID } from '../lib/demo';
import { AVATAR_KEYS, photoOverrides, portrait } from './avatars';
import { demoEmit } from './channel';

/**
 * Sample data for ?demo=1 and a tiny PostgREST / RPC look-alike that serves it. No request ever leaves the browser.
 * Loaded lazily by the Supabase client's fetch (see src/lib/supabase.ts).
 */

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const li = (slug: string) => `https://www.linkedin.com/in/${slug}`;

// ---- portraits: generated, unless a real photo sits in public/demo-avatars/<key>.jpg
const AV: Record<string, string> = Object.fromEntries(AVATAR_KEYS.map((k) => [k, portrait(k)]));
let avatarsReady: Promise<void> | null = null;
const ensureAvatars = () =>
  (avatarsReady ??= photoOverrides(AVATAR_KEYS).then((o) => {
    Object.assign(AV, o);
    me.avatar_url = AV.alon;
  }));

// ---- me: the live status starts empty, the recording types it in
const me = {
  id: DEMO_UID,
  first_name: 'אלון',
  headline: 'כלכלה ומנהל עסקים · אוניברסיטת תל אביב',
  avatar_url: AV.alon as string | null,
  tags: ['יזמות', 'VC', 'נטוורקינג'],
  current_intent: null as string | null,
  current_intent_at: null as string | null,
  has_seen_guide: true,
  is_visible: true,
  linkedin_url: li('alon-ben-zeev'),
  instagram_handle: null as string | null,
  lat: 32.1133,
  lng: 34.8044,
  last_seen_at: minutesAgo(0),
};

// ---- the four people on the radar (distance_m / active_minutes drive the labels and the ranking)
interface Near { key: string; id: string; first_name: string; headline: string; current_intent: string; tags: string[]; has_linkedin: boolean; has_instagram: boolean; distance_m: number; active_minutes: number; slug: string }
const NEAR: Near[] = [
  { key: 'noa', id: id(11), first_name: 'נועה', headline: 'מדעי המחשב שנה ב׳ · אוניברסיטת ת״א', current_intent: 'מחפשת שותפים להאקתון הקרוב', tags: ['Full-Stack', 'AI', 'האקתון'], has_linkedin: true, has_instagram: false, distance_m: 15, active_minutes: 0, slug: 'noa-levy-tau' },
  { key: 'omer', id: id(12), first_name: 'עומר', headline: 'הנדסת תעשייה וניהול · שנה ג׳', current_intent: 'לומד בספרייה — פתוח לקפה וסיעור מוחות', tags: ['Product', 'סטארטאפים'], has_linkedin: true, has_instagram: true, distance_m: 35, active_minutes: 2, slug: 'omer-katz-tau' },
  { key: 'maya', id: id(13), first_name: 'מאיה', headline: 'משפטים וכלכלה · אוניברסיטת ת״א', current_intent: 'מתעניינת בעולמות הון סיכון ופינטק', tags: ['VC', 'FinTech'], has_linkedin: true, has_instagram: false, distance_m: 80, active_minutes: 3, slug: 'maya-shani-tau' },
  { key: 'itay', id: id(14), first_name: 'איתי', headline: 'הנדסת חשמל ומדעי המחשב', current_intent: 'עובד על פרויקט גמר ב-Computer Vision', tags: ['DeepTech', 'יזמות'], has_linkedin: true, has_instagram: false, distance_m: 140, active_minutes: 8, slug: 'itay-bar-tau' },
];
const NOA = NEAR[0];
const nearRow = (n: Near) => ({
  id: n.id, first_name: n.first_name, headline: n.headline, avatar_url: AV[n.key], tags: n.tags, current_intent: n.current_intent,
  has_linkedin: n.has_linkedin, has_instagram: n.has_instagram, distance_m: n.distance_m, active_minutes: n.active_minutes,
});

// ---- the room: 13 members plus me, six of them have shared their LinkedIn there
interface Mem { n: number; key: string; name: string; headline: string; slug: string; shared: boolean }
const MEMBERS: Mem[] = [
  { n: 21, key: 'dana', name: 'דנה', headline: 'מייסדת · פינטק בשלבי רעיון', slug: 'dana-avraham-tlv', shared: true },
  { n: 22, key: 'nadav', name: 'נדב', headline: 'CTO לשעבר · מחפש רעיון להצטרף אליו', slug: 'nadav-mizrahi-cto', shared: true },
  { n: 23, key: 'shira', name: 'שירה', headline: 'כלכלה ומדעי המחשב · שנה ג׳', slug: 'shira-golan-tau', shared: true },
  { n: 24, key: 'yuval', name: 'יובל', headline: 'שותף בקרן הון סיכון', slug: 'yuval-peretz-vc', shared: true },
  { n: 25, key: 'tamar', name: 'תמר', headline: 'עיצוב מוצר · UX', slug: 'tamar-cohen-ux', shared: true },
  { n: 26, key: 'ron', name: 'רון', headline: 'הנדסת תעשייה וניהול', slug: 'ron-segal', shared: false },
  { n: 27, key: 'michal', name: 'מיכל', headline: 'מנהלת קהילה · סטארטאפים', slug: 'michal-ben-ami', shared: false },
  { n: 28, key: 'uri', name: 'אורי', headline: 'מדעי המחשב · Backend', slug: 'uri-tal-dev', shared: false },
  { n: 29, key: 'gal', name: 'גל', headline: 'שיווק דיגיטלי · Growth', slug: 'gal-hadad-growth', shared: false },
  { n: 30, key: 'hila', name: 'הילה', headline: 'משפטים · הייטק וקניין רוחני', slug: 'hila-oren-law', shared: false },
  { n: 31, key: 'amir', name: 'אמיר', headline: 'הנדסת חשמל · חומרה', slug: 'amir-levi-hw', shared: false },
  { n: 32, key: 'inbar', name: 'ענבר', headline: 'פסיכולוגיה · התנהגות צרכנים', slug: 'inbar-shalev', shared: false },
  { n: 33, key: 'tal', name: 'טל', headline: 'מנהל מוצר · Fintech', slug: 'tal-weiss-pm', shared: false },
];
const memberRow = (m: Mem) => ({
  member_id: id(m.n), first_name: m.name, headline: m.headline, avatar_url: AV[m.key], current_intent: null,
  share_socials: m.shared, share_instagram: false, linkedin_url: m.shared ? li(m.slug) : null, instagram_handle: null,
});
const myMemberRow = () => ({
  member_id: DEMO_UID, first_name: me.first_name, headline: me.headline, avatar_url: me.avatar_url, current_intent: me.current_intent,
  share_socials: true, share_instagram: false, linkedin_url: me.linkedin_url, instagram_handle: null,
});
const GROUP_ID = id(100);
const mem = (n: number) => id(n);

const group = {
  id: GROUP_ID,
  name: 'מועדון יזמות ת״א — מפגש שבועי',
  description: 'חדר נטוורקינג למשתתפי המפגש — סרקו והתחברו',
  location_tag: 'בניין רקנאטי · אולם 101',
  created_by: mem(21),
  created_at: minutesAgo(60 * 48),
  invite_code: 'tau2026',
  invites_locked: false,
  pinned_message_id: null as string | null,
};

let seq = 0;
const gm = (sender: string, content: string, ago: number, kind: 'text' | 'linkedin' = 'text') => ({
  id: id(200 + seq++), group_id: GROUP_ID, sender_id: sender, content, kind, poll_id: null, created_at: minutesAgo(ago),
});
const groupMessages = [
  gm(mem(21), 'ברוכים הבאים למפגש השבועי! 👋 תציגו את עצמכם בשורה אחת', 42),
  gm(mem(22), 'נדב. עבדתי כ-CTO בסטארטאפ AI, מחפש רעיון חזק לחבר אליו', 38),
  gm(mem(22), 'שיתף/ה את ה-LinkedIn', 38, 'linkedin'),
  gm(mem(23), 'מי כאן מעולם ה-FinTech? אשמח לקפה אחרי המפגש ☕', 31),
  gm(mem(21), 'שיתף/ה את ה-LinkedIn', 27, 'linkedin'),
  gm(mem(24), 'יש לי משקיע שמחפש צוותי Deep Tech בשלב מוקדם. תכתבו לי 🙌', 19),
  gm(mem(24), 'שיתף/ה את ה-LinkedIn', 19, 'linkedin'),
  gm(DEMO_UID, 'אלון, כלכלה ומנהל עסקים. מחפש שותף טכנולוגי למיזם בקמפוס', 11),
  gm(mem(23), 'שיתף/ה את ה-LinkedIn', 6, 'linkedin'),
];
const reactions = [
  { id: id(300), message_id: null, group_message_id: groupMessages[5].id, user_id: mem(22), emoji: '🔥' },
  { id: id(301), message_id: null, group_message_id: groupMessages[5].id, user_id: mem(23), emoji: '🙌' },
  { id: id(302), message_id: null, group_message_id: groupMessages[5].id, user_id: mem(26), emoji: '🔥' },
  { id: id(303), message_id: null, group_message_id: groupMessages[7].id, user_id: mem(21), emoji: '👍' },
];

// ---- everyone the app may ask about by id
const publicProfile = (uid: string) => {
  const n = NEAR.find((x) => x.id === uid);
  if (n) return { id: n.id, first_name: n.first_name, headline: n.headline, avatar_url: AV[n.key], tags: n.tags, current_intent: n.current_intent };
  const m = MEMBERS.find((x) => id(x.n) === uid);
  if (m) return { id: uid, first_name: m.name, headline: m.headline, avatar_url: AV[m.key] };
  return null;
};
const slugOf = (uid: string) => NEAR.find((x) => x.id === uid)?.slug ?? MEMBERS.find((x) => id(x.n) === uid)?.slug ?? 'konekt-demo';

// ---- what changes while the demo runs: requests, and (once a chat request is approved) a chat
interface Req { id: string; sender_id: string; receiver_id: string; kind: string; message: string | null; status: string; created_at: string; expires_at: string }
const requests: Req[] = [];
const chats: Record<string, unknown>[] = [];
const messages: Record<string, unknown>[] = [];

const newReq = (sender: string, receiver: string, kind: string, status: string, message: string | null = null): Req => ({
  id: `req-demo-${requests.length + 1}-${kind}`, sender_id: sender, receiver_id: receiver, kind, message, status, created_at: minutesAgo(0), expires_at: minutesAgo(-120),
});

/** Recording hook: Noa asks for Alon's LinkedIn (the "1" badge on בקשות appears). */
function incoming() {
  const r = newReq(NOA.id, DEMO_UID, 'linkedin', 'pending');
  requests.unshift(r);
  demoEmit('connection_requests', 'INSERT', r);
}

/** Recording hook: Noa approves the chat request; the chat opens with Alon's first message and her answer. */
function chatAccepted() {
  const r = requests.find((x) => x.kind === 'chat' && x.sender_id === DEMO_UID && x.status === 'pending');
  if (!r) return;
  r.status = 'accepted';
  const chat = { id: id(400), user_a: DEMO_UID, user_b: NOA.id, created_at: minutesAgo(0), expires_at: minutesAgo(-24 * 60) };
  chats.push(chat);
  messages.push({ id: id(401), chat_id: chat.id, sender_id: DEMO_UID, receiver_id: NOA.id, content: r.message ?? '', created_at: minutesAgo(1) });
  demoEmit('connection_requests', 'UPDATE', r);
  const reply = { id: id(402), chat_id: chat.id, sender_id: NOA.id, receiver_id: DEMO_UID, content: 'היי אלון! כן, בשמחה ☕ ב-4 בקפה של הפקולטה?', created_at: minutesAgo(0) };
  setTimeout(() => {
    messages.push(reply);
    demoEmit('messages', 'INSERT', reply);
  }, 700);
}
const w = window as unknown as { __demoIncoming?: () => void; __demoChatAccepted?: () => void };
w.__demoIncoming = incoming;
w.__demoChatAccepted = chatAccepted;

// ---- a small PostgREST look-alike
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
const empty = (status = 204) => new Response(null, { status });

type Row = Record<string, unknown>;
const TABLES: Record<string, () => Row[]> = {
  profiles: () => [me],
  connection_requests: () => requests as unknown as Row[],
  chats: () => chats,
  messages: () => messages,
  chat_reads: () => [],
  groups: () => [group],
  group_messages: () => groupMessages as unknown as Row[],
  group_members: () => [{ group_id: GROUP_ID, user_id: DEMO_UID, last_read_at: minutesAgo(0) }],
  message_reactions: () => reactions as unknown as Row[],
  group_polls: () => [],
  group_poll_votes: () => [],
};

/** eq / in / is / not.<op> / gt(e) / lt(e): enough for every query the app makes. */
function matches(value: unknown, expr: string): boolean {
  const neg = expr.startsWith('not.');
  const e = neg ? expr.slice(4) : expr;
  const dot = e.indexOf('.');
  const op = e.slice(0, dot);
  const arg = e.slice(dot + 1);
  let r: boolean;
  if (op === 'eq') r = String(value) === arg;
  else if (op === 'neq') r = String(value) !== arg;
  else if (op === 'is') r = arg === 'null' ? value == null : String(value) === arg;
  else if (op === 'in') r = arg.replace(/^\(|\)$/g, '').split(',').includes(String(value));
  else if (op === 'gte') r = String(value) >= arg;
  else if (op === 'gt') r = String(value) > arg;
  else if (op === 'lte') r = String(value) <= arg;
  else if (op === 'lt') r = String(value) < arg;
  else r = true;
  return neg ? !r : r;
}

function readTable(table: string, params: URLSearchParams, accept: string): Response {
  let rows = (TABLES[table]?.() ?? []).slice();
  for (const [col, expr] of params) {
    if (['select', 'order', 'limit', 'offset', 'columns'].includes(col)) continue;
    rows = rows.filter((row) => matches(row[col], expr));
  }
  const order = params.get('order');
  if (order) {
    const [col, dir] = order.split('.');
    rows.sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : String(a[col]) > String(b[col]) ? 1 : 0) * (dir === 'desc' ? -1 : 1));
  }
  const limit = Number(params.get('limit'));
  if (limit > 0) rows = rows.slice(0, limit);
  if (accept.includes('pgrst.object')) return rows[0] ? json(rows[0]) : json({ code: 'PGRST116', message: 'no rows' }, 406);
  return json(rows);
}

function rpc(name: string, args: Row): unknown {
  switch (name) {
    case 'get_nearby_users':
      return NEAR.map(nearRow);
    case 'get_campus_count':
      return 6;
    case 'get_public_profiles':
      return ((args.ids as string[]) ?? []).map(publicProfile).filter(Boolean);
    case 'get_group_members':
      return [myMemberRow(), ...MEMBERS.map(memberRow)];
    case 'send_request': {
      const kind = String(args.req_kind);
      const req = newReq(DEMO_UID, String(args.target), kind, 'pending', kind === 'chat' ? String(args.first_message ?? '') : null);
      requests.unshift(req);
      return req;
    }
    case 'send_message_request': {
      const req = { ...newReq(DEMO_UID, String(args.p_target), 'chat', 'pending', String(args.p_message ?? '')), source: 'nearby' };
      requests.unshift(req);
      return req;
    }
    case 'ignore_request': {
      const i = requests.findIndex((x) => x.id === args.p_request);
      if (i >= 0) requests.splice(i, 1);
      return null;
    }
    case 'contact_share_status':
      return [{ mine: [], theirs: [] }];
    case 'respond_request': {
      const r = requests.find((x) => x.id === args.request_id);
      if (!r) return null;
      r.status = 'accepted';
      if (args.share_back === true && r.kind !== 'chat') {
        // mutual approval: my own link request to them is approved too, so I can open theirs
        const mine = requests.find((x) => x.sender_id === DEMO_UID && x.receiver_id === r.sender_id && x.kind === r.kind);
        if (mine) mine.status = 'accepted';
        else requests.unshift(newReq(DEMO_UID, r.sender_id, r.kind, 'accepted'));
      }
      return r;
    }
    case 'get_connection_link': {
      const r = requests.find((x) => x.id === args.request_id);
      return li(r ? slugOf(r.receiver_id === DEMO_UID ? r.sender_id : r.receiver_id) : 'konekt-demo');
    }
    case 'send_message': {
      const msg = { id: id(500 + seq++), chat_id: String(args.chat), sender_id: DEMO_UID, receiver_id: NOA.id, content: String(args.body ?? ''), created_at: minutesAgo(0) };
      messages.push(msg);
      return msg;
    }
    case 'send_group_message':
    case 'share_linkedin_in_group': {
      const msg = { id: id(600 + seq++), group_id: GROUP_ID, sender_id: DEMO_UID, content: name === 'send_group_message' ? String(args.body ?? '') : 'שיתפת את ה-LinkedIn שלך', kind: (name === 'send_group_message' ? 'text' : 'linkedin') as 'text' | 'linkedin', poll_id: null, created_at: minutesAgo(0) };
      groupMessages.push(msg);
      return msg;
    }
    case 'react_to_message':
      return args.p_emoji ?? null;
    default:
      return null; // mark_chat_read, mark_group_read, block_user, ...
  }
}

export async function demoFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  await ensureAvatars();
  const req = input instanceof Request ? input : null;
  const url = new URL(req ? req.url : String(input));
  const method = (init?.method ?? req?.method ?? 'GET').toUpperCase();
  const headers = new Headers(init?.headers ?? req?.headers);
  let body: Row = {};
  try {
    if (typeof init?.body === 'string') body = JSON.parse(init.body) as Row;
  } catch {
    /* not JSON */
  }

  const rpcMatch = url.pathname.match(/\/rest\/v1\/rpc\/([^/]+)/);
  if (rpcMatch) return json(rpc(rpcMatch[1], body));

  const tableMatch = url.pathname.match(/\/rest\/v1\/([^/]+)/);
  if (tableMatch) {
    const table = tableMatch[1];
    if (method === 'GET') return readTable(table, url.searchParams, headers.get('accept') ?? '');
    if (method === 'PATCH' && table === 'profiles') {
      Object.assign(me, body);
      if ('current_intent' in body) me.current_intent_at = body.current_intent ? minutesAgo(0) : null; // the server stamps it with a trigger
      return (headers.get('prefer') ?? '').includes('return=representation') ? json([me]) : empty();
    }
    return empty(method === 'POST' ? 201 : 204); // inserts / deletes elsewhere: accepted, not stored
  }
  return json([]); // auth, storage, functions: nothing to say
}
