import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Clock, Loader2, MapPinOff, MessageCircle, RefreshCw, Send, Share2, Snowflake, Users } from 'lucide-react';
import { Avatar } from '../components/Avatar';
import { TagChips } from '../components/TagChips';
import { NearbySkeleton } from '../components/Skeleton';
import { IntentBar } from '../components/IntentBar';
import { StudentCard, activityLabel as freshnessLabel, ctaBase, proximityLabel } from '../components/StudentCard';
import { BottomSheet } from '../components/BottomSheet';
import { LocationConsentCard } from '../components/PrivacyNotice';
import { ActivityPills } from '../components/ActivityPills';
import { AppQrButton } from '../components/AppQrSheet';
import { SpaceHeader } from '../components/SpaceHeader';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { activeActivity, activityLabel, type ActivityKey } from '../lib/activity';
import { FEW_PEOPLE, RADIUS_M } from '../hooks/useNearby';
import { toast } from '../lib/notify';
import { intentIcebreaker } from '../lib/intent';
import { matchesFilter, rankNearby, splitTiers, type NearbyFilter, type Ranked } from '../lib/ranking';
import { MESSAGE_REQUEST_MAX, findMessageRequest, messageRequestFailureText } from '../lib/requests';
import { inviteNearby } from '../lib/social';
import type { GeoStatus } from '../hooks/usePresence';
import type { Inbox } from '../hooks/useInbox';
import type { GroupsData } from '../hooks/useGroups';
import type { NearbyUser } from '../lib/types';

interface Props {
  myId: string;
  visible: boolean;
  /** Frozen = hidden and blind: this screen is locked until the person thaws (visible is then false). */
  frozen?: boolean;
  onThaw?: () => void;
  /** "פתוח לפעילות": my own pill and how to change it. */
  myActivity?: ActivityKey | null;
  myActivityUntil?: string | null;
  onSetActivity?: (key: ActivityKey | null) => Promise<void>;
  /** The space I am in (a room joined with a code), or null for the campus, and what to call the campus. */
  activeSpace?: { id: string; name: string } | null;
  campusName?: string | null;
  onClearSpace?: () => void;
  onEnterCode?: () => void;
  /** When my position was last read (it is read on open and on refresh, not in the background). */
  lastFixAt?: number | null;
  geo: GeoStatus;
  users: NearbyUser[];
  /** First scan finished (skeleton cards until then). */
  scanned: boolean;
  campusCount: number | null;
  inbox: Inbox;
  groups: GroupsData;
  /** The location notice was acknowledged on this device (nothing starts before). */
  privacyAck: boolean;
  onPrivacyAck: () => void;
  /** After a denied / failed location request: try again (also re-checks the permission). */
  onRetryGeo: () => void;
  /** My own live status (null = none / expired) and how to change it. */
  myIntent: string | null;
  onSaveIntent: (value: string | null) => Promise<boolean>;
  onOpenChat: (chatId: string) => void;
}

export function Radar({ myId, visible, frozen = false, onThaw = () => undefined, myActivity = null, myActivityUntil = null, onSetActivity = async () => undefined, activeSpace = null, campusName = null, onClearSpace = () => undefined, onEnterCode = () => undefined, lastFixAt = null, geo, users, scanned, campusCount, inbox, groups, privacyAck, onPrivacyAck, onRetryGeo, myIntent, onSaveIntent, onOpenChat }: Props) {
  const [selected, setSelected] = useState<NearbyUser | null>(null);
  const [filter, setFilter] = useState<NearbyFilter>('all');
  const [activityBusy, setActivityBusy] = useState(false);

  // people who share at least one of my rooms
  const sharedIds = useMemo(() => {
    const s = new Set<string>();
    for (const g of groups.groups) for (const m of groups.members[g.id] ?? []) if (m.member_id !== myId) s.add(m.member_id);
    return s;
  }, [groups.groups, groups.members, myId]);
  // members of the room I am in right now (the active space): the "בחדר" filter
  const spaceIds = useMemo(() => {
    const s = new Set<string>();
    if (activeSpace) for (const m of groups.members[activeSpace.id] ?? []) if (m.member_id !== myId) s.add(m.member_id);
    return s;
  }, [activeSpace, groups.members, myId]);
  useEffect(() => setFilter(activeSpace ? 'space' : 'all'), [activeSpace]);
  const ranked = useMemo(() => rankNearby(users, { myIntent, sharedIds }), [users, myIntent, sharedIds]);
  const counts = useMemo(
    () => ({
      all: ranked.length,
      intent: ranked.filter((r) => matchesFilter(r, 'intent')).length,
      room: ranked.filter((r) => matchesFilter(r, 'room')).length,
      close: ranked.filter((r) => matchesFilter(r, 'close')).length,
      space: ranked.filter((r) => matchesFilter(r, 'space', spaceIds)).length,
    }),
    [ranked, spaceIds],
  );
  const { spotlight, rest } = useMemo(() => splitTiers(ranked.filter((r) => matchesFilter(r, filter, spaceIds))), [ranked, filter, spaceIds]);
  const live = visible && geo === 'ok';
  const locating = visible && (geo === 'idle' || geo === 'locating');
  const pull = usePullToRefresh(onRetryGeo, visible && privacyAck);
  const myPill = activeActivity({ open_activity: myActivity, open_activity_until: myActivityUntil });
  const pick = async (k: ActivityKey | null) => {
    setActivityBusy(true);
    await onSetActivity(k);
    setActivityBusy(false);
  };

  return (
    <div className="px-4 pt-4 pb-6">
      {pull > 0 && (
        <div aria-hidden className="pointer-events-none flex justify-center pb-2" style={{ opacity: pull }}>
          <RefreshCw size={18} className="text-cta" style={{ transform: `rotate(${Math.round(pull * 270)}deg)` }} />
        </div>
      )}
      <SpaceHeader
        label={activeSpace ? activeSpace.name : campusName ? `סביבת ${campusName}` : 'סביבי'}
        isRoom={!!activeSpace}
        onClear={onClearSpace}
        onRefresh={onRetryGeo}
        onEnterCode={onEnterCode}
        lastFixAt={visible ? lastFixAt : null}
      />
      <LiveStatusCard live={live} locating={locating} scanned={scanned} nearby={users.length} campusCount={campusCount} />
      {visible && <IntentBar saved={myIntent} onSave={onSaveIntent} />}
      {visible && privacyAck && <ActivityPills current={myPill} until={myActivityUntil} busy={activityBusy} onPick={(k) => void pick(k)} />}

      {visible && !privacyAck ? (
        <LocationConsentCard onAck={onPrivacyAck} />
      ) : !visible ? (
        <StateCard
          icon={<Snowflake size={24} />}
          title={frozen ? 'החשבון מוקפא' : 'הסביבה כבויה'}
          body="אף אחד לא רואה אותך בסביבי, וגם את/ה לא רואה אחרים. שיחות קיימות ממשיכות כרגיל, בלי בקשות חדשות."
          action={<button onClick={onThaw} className="btn-primary mt-4 min-h-[44px] px-6 py-3">הפשר עכשיו</button>}
        />
      ) : geo === 'denied' ? (
        <StateCard
          icon={<MapPinOff size={24} />}
          title="אין הרשאת מיקום"
          body="כדי לראות מי סביבך צריך לאשר מיקום: הגדרות הדפדפן ← הרשאות אתר ← מיקום ← אפשר. אחר כך חזרו לכאן ולחצו ״נסו שוב״."
          action={<button onClick={onRetryGeo} className="btn-primary mt-4 min-h-[44px] px-6 py-3">נסו שוב</button>}
        />
      ) : geo === 'unavailable' ? (
        <StateCard
          icon={<MapPinOff size={24} />}
          title="לא מצליחים לאתר מיקום"
          body="בדקו שה-GPS פעיל ושאין מצב חיסכון סוללה קיצוני."
          action={<button onClick={onRetryGeo} className="btn-primary mt-4 min-h-[44px] px-6 py-3">נסו שוב</button>}
        />
      ) : geo !== 'ok' || !scanned ? (
        <NearbySkeleton />
      ) : (
        <>
          {users.length > 0 && (
            <>
              {spotlight.length > 0 && (
                <section aria-label="במוקד עכשיו">
                  <h2 className="mb-2 flex items-center gap-2 text-sm font-extrabold text-ink">
                    <span className="h-2 w-2 rounded-full bg-live" /> במוקד עכשיו
                  </h2>
                  <ul className="space-y-3">
                    {spotlight.map((r, i) => (
                      <li key={r.user.id} className="anim-card" style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}>
                        {r.shared && (
                          <p className="mb-1 flex w-fit items-center gap-1 rounded-full border border-line bg-card px-2.5 py-0.5 text-[11px] font-bold text-cta-press">
                            <Users size={11} /> חדר משותף
                          </p>
                        )}
                        <NearbyCard user={r.user} myId={myId} inbox={inbox} onOpen={() => setSelected(r.user)} onOpenChat={onOpenChat} />
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <FilterBar value={filter} onChange={setFilter} counts={counts} withSpace={!!activeSpace} />

              {rest.length > 0 && (
                <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card" aria-label="בקמפוס">
                  {rest.map((r) => (
                    <li key={r.user.id}>
                      <CompactRow ranked={r} onOpen={() => setSelected(r.user)} />
                    </li>
                  ))}
                </ul>
              )}
              {spotlight.length === 0 && rest.length === 0 && (
                <div className="rounded-2xl border border-line bg-card px-4 py-6 text-center">
                  <p className="text-sm font-bold text-ink">אף אחד לא מתאים לסינון הזה</p>
                  <button onClick={() => setFilter('all')} className="btn-ghost mt-3 min-h-[44px] px-5 text-sm font-bold">הצג הכל</button>
                </div>
              )}
              <p className="mt-4 px-3 text-center text-[11px] leading-relaxed text-muted">
                פרטי קשר (LinkedIn, אינסטגרם, טלפון) משותפים רק בתוך שיחה שאושרה, ורק מה שבחרתם.
              </p>
            </>
          )}
          {users.length === 0 && <EmptyRadar campusCount={campusCount} />}
          {users.length > 0 && users.length < FEW_PEOPLE && (
            <button
              onClick={() => void inviteNearby(toast)}
              className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-primary/20 bg-primary-soft/60 text-sm font-bold text-cta-press transition-transform active:scale-[0.98]"
            >
              <Share2 size={16} /> הזמן חברים לידך
            </button>
          )}
        </>
      )}

      <BottomSheet open={!!selected} onClose={() => setSelected(null)}>
        {selected && (
          <PersonSheet
            myId={myId}
            user={selected}
            inbox={inbox}
            onOpenChat={(id) => {
              setSelected(null);
              onOpenChat(id);
            }}
            onBlocked={() => setSelected(null)}
          />
        )}
      </BottomSheet>
    </div>
  );
}

/** The radar header: is this phone discoverable right now, how many people are around, one tap to invite. */
function LiveStatusCard({
  live,
  locating,
  scanned,
  nearby,
  campusCount,
}: {
  live: boolean;
  locating: boolean;
  scanned: boolean;
  nearby: number;
  campusCount: number | null;
}) {
  const num = (n: number) => <span dir="ltr" className="tabular-nums">{n}</span>;
  const title = live ? (
    scanned ? <>פעיל בסביבה · {num(RADIUS_M)} מ׳</> : 'סורקים את הסביבה…'
  ) : locating ? (
    'מאתרים מיקום…'
  ) : (
    'לא פעיל כרגע'
  );
  return (
    <section aria-live="polite" className="card card-elevated mb-4 rounded-2xl p-4">
      <div className="flex items-center gap-3">
        <span className="relative flex h-3.5 w-3.5 shrink-0 items-center justify-center">
          {live && <span className="absolute -inset-1.5 rounded-full bg-live/30 anim-ping" />}
          <span className={`relative h-3.5 w-3.5 rounded-full ${live ? 'bg-live shadow-[0_0_0_4px_rgb(16_185_129/0.18)]' : 'bg-muted/40'}`} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-base leading-tight font-extrabold text-ink">{title}</p>
          <p className="mt-0.5 text-[13px] leading-snug text-muted">
            {live && scanned ? (
              <>
                <span className="whitespace-nowrap">{nearby > 0 ? <>{num(nearby)} לידך</> : 'אף אחד לא לידך כרגע'}</span>
                {campusCount != null && campusCount > 0 && (
                  <>
                    {' · '}
                    <span className="whitespace-nowrap">{num(campusCount)} קצת יותר רחוק</span>
                  </>
                )}
              </>
            ) : live || locating ? (
              'רגע, מחפשים סטודנטים קרובים'
            ) : (
              'החשבון פעיל: אנשים לידך רואים אותך ואתה רואה אותם'
            )}
          </p>
        </div>
        {live && (
          <button
            onClick={() => void inviteNearby(toast)}
            aria-label="הזמנת חבר שיושב לידך"
            className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-primary/25 bg-primary-soft px-3 text-sm font-bold text-cta-press transition-transform active:scale-[0.97]"
          >
            <Share2 size={16} />
            הזמן
          </button>
        )}
      </div>
      {live && (
        <div className="mt-3 flex items-center gap-3 border-t border-line pt-2">
          <p className="min-w-0 flex-1 text-[11px] leading-snug text-muted">השאר מיקום פעיל כדי שחברים בקמפוס יראו אותך</p>
          <AppQrButton />
        </div>
      )}
    </section>
  );
}

/** A student in the feed: identity (tap for details) + one clear action. */
const FILTERS: { key: NearbyFilter; label: string }[] = [
  // ("בחדר" is added in front while I am in a room)
  { key: 'all', label: 'הכל' },
  { key: 'intent', label: 'עם סטטוס' },
  { key: 'room', label: 'מחדר משותף' },
  { key: 'close', label: 'ממש לידך' },
];

/** One-tap filters: a horizontal row (44px tall hit areas, the visible pill is slimmer). */
function FilterBar({ value, onChange, counts, withSpace }: { value: NearbyFilter; onChange: (f: NearbyFilter) => void; counts: Record<NearbyFilter, number>; withSpace: boolean }) {
  return (
    <div role="group" aria-label="סינון" className="-mx-4 mt-3 mb-1 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]">
      {[...(withSpace ? [{ key: 'space' as NearbyFilter, label: 'בחדר' }] : []), ...FILTERS].map((f) => {
        const on = value === f.key;
        return (
          <button
            key={f.key}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(f.key)}
            className="flex h-11 shrink-0 items-center active:scale-[0.97]"
          >
            <span className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-bold transition-colors ${on ? 'border-cta bg-cta text-white' : 'border-line bg-card text-ink/80'}`}>
              {f.label}
              <span dir="ltr" className={`tabular-nums ${on ? 'text-white/80' : 'text-muted'}`}>{counts[f.key]}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** A scannable row: avatar, name, one line of headline (or their status), proximity. Tap for the full sheet. */
function CompactRow({ ranked, onOpen }: { ranked: Ranked; onOpen: () => void }) {
  const u = ranked.user;
  const pill = activityLabel(u.open_activity);
  const line = pill ? `פתוח/ה: ${pill}` : u.headline?.trim() || 'סטודנט/ית בקמפוס';
  return (
    <button onClick={onOpen} className="flex min-h-[64px] w-full items-center gap-3 px-3 py-2 text-start transition-colors active:bg-bg">
      <Avatar url={u.avatar_url} name={u.first_name} size={44} live={(u.active_minutes ?? 99) <= 10} />
      <span className="min-w-0 flex-1">
        <span dir="auto" className="block truncate text-[15px] leading-snug font-bold text-ink">{u.first_name}</span>
        <span dir="auto" className="block truncate text-[13px] leading-snug text-muted">{line}</span>
      </span>
      <span className="shrink-0 rounded-full bg-primary-soft px-2.5 py-1 text-[11px] leading-none font-bold whitespace-nowrap text-cta-press">{proximityLabel(u.distance_m)}</span>
    </button>
  );
}

function NearbyCard({ user, myId, inbox, onOpen, onOpenChat }: { user: NearbyUser; myId: string; inbox: Inbox; onOpen: () => void; onOpenChat: (chatId: string) => void }) {
  return (
    <StudentCard
      name={user.first_name}
      headline={user.headline}
      avatarUrl={user.avatar_url}
      tags={user.tags}
      intent={user.current_intent}
      distanceM={user.distance_m}
      activeMinutes={user.active_minutes}
      activity={activityLabel(user.open_activity)}
      live
      onOpen={onOpen}
      cta={<ConnectCta user={user} myId={myId} inbox={inbox} onOpen={onOpen} onOpenChat={onOpenChat} />}
    />
  );
}

/** The one action under a card: ask to talk. It turns into "waiting" once asked and "open the chat" once approved. */
function ConnectCta({ user, myId, inbox, onOpen, onOpenChat }: { user: NearbyUser; myId: string; inbox: Inbox; onOpen: () => void; onOpenChat: (chatId: string) => void }) {
  const now = Date.now();
  const openChat = inbox.threads.find((t) => t.partnerId === user.id && new Date(t.chat.expires_at).getTime() > now);
  if (openChat) {
    return (
      <button onClick={() => onOpenChat(openChat.chat.id)} className={`${ctaBase} bg-cta text-white active:scale-[0.98]`}>
        <MessageCircle size={17} /> פתיחת השיחה
      </button>
    );
  }
  if (findMessageRequest(inbox.requests, myId, user.id, now)) {
    return (
      <div className={`${ctaBase} border border-line bg-bg text-muted`}>
        <Clock size={16} /> הבקשה נשלחה · ממתין
      </div>
    );
  }
  return (
    <button onClick={onOpen} className={`${ctaBase} bg-cta text-white active:scale-[0.98]`}>
      <Send size={16} /> שלח בקשת שיחה
    </button>
  );
}

/** Quiet radar rings with a pulse and three empty seats: this is where people will show up. */
function RadarRings() {
  return (
    <svg viewBox="0 0 160 160" className="mx-auto h-40 w-40" aria-hidden focusable="false">
      <circle cx="80" cy="80" r="70" fill="none" stroke="#00AEEF" strokeOpacity=".10" strokeWidth="1.5" />
      <circle cx="80" cy="80" r="50" fill="none" stroke="#00AEEF" strokeOpacity=".18" strokeWidth="1.5" />
      <circle cx="80" cy="80" r="30" fill="none" stroke="#00AEEF" strokeOpacity=".30" strokeWidth="1.5" />
      <circle cx="80" cy="80" r="62" fill="none" stroke="#00AEEF" strokeWidth="2" className="anim-ping" style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />
      <circle cx="118" cy="50" r="9" fill="#fff" stroke="#00AEEF" strokeOpacity=".55" strokeWidth="1.5" strokeDasharray="3 3" />
      <circle cx="42" cy="104" r="8" fill="#fff" stroke="#00AEEF" strokeOpacity=".45" strokeWidth="1.5" strokeDasharray="3 3" />
      <circle cx="116" cy="112" r="7" fill="#fff" stroke="#00AEEF" strokeOpacity=".35" strokeWidth="1.5" strokeDasharray="3 3" />
      <circle cx="80" cy="80" r="10" fill="#0284C7" />
      <circle cx="80" cy="80" r="4" fill="#fff" />
    </svg>
  );
}

/** Nobody within 400m: set the scene, then make inviting one tap (native share sheet on a phone). */
function EmptyRadar({ campusCount }: { campusCount: number | null }) {
  return (
    <div className="card card-elevated rounded-3xl px-5 pt-6 pb-5 text-center anim-card">
      <RadarRings />
      <h3 className="mt-1 text-xl font-extrabold text-ink">אף אחד לא לידך. עדיין.</h3>
      <p className="mx-auto mt-1.5 max-w-[290px] text-sm leading-relaxed text-ink/70">
        היו הראשונים בסביבה. הזמינו את מי שיושב לידכם, ותראו זה את זה כאן ברגע שיצטרף.
      </p>
      {campusCount != null && campusCount > 0 && (
        <p className="mt-2 text-xs text-muted">
          בינתיים, <span dir="ltr" className="font-bold tabular-nums text-ink">{campusCount}</span> פעילים קצת יותר רחוק (עד 2 ק״מ).
        </p>
      )}
      <button onClick={() => void inviteNearby(toast)} className="btn-primary mt-5 flex w-full items-center justify-center gap-2 py-3.5 text-base">
        <Share2 size={18} />
        הזמן חברים לידך
      </button>
    </div>
  );
}

function PersonSheet({
  myId,
  user,
  inbox,
  onOpenChat,
  onBlocked,
}: {
  myId: string;
  user: NearbyUser;
  inbox: Inbox;
  onOpenChat: (chatId: string) => void;
  onBlocked: () => void;
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const now = Date.now();
  const openChat = inbox.threads.find((t) => t.partnerId === user.id && new Date(t.chat.expires_at).getTime() > now);
  const asked = findMessageRequest(inbox.requests, myId, user.id, now);

  const send = async () => {
    const msg = text.trim();
    if (!msg || sending) return;
    setSending(true);
    const { error } = await inbox.sendMessageRequest(user.id, msg);
    setSending(false);
    if (error) return toast(messageRequestFailureText(error, user.first_name), 'error');
    try { navigator.vibrate?.(30); } catch { /* noop */ }
    setText('');
    toast(`הבקשה נשלחה ל${user.first_name}`, 'success');
  };

  const block = async () => {
    const { error } = await inbox.block(user.id);
    if (error) return toast('לא הצלחנו לחסום', 'error');
    toast(`${user.first_name} הוסתר/ה. לא תראו זה את זה יותר.`, 'info');
    onBlocked();
  };

  return (
    <div>
      <div className="flex flex-col items-center text-center">
        <Avatar url={user.avatar_url} name={user.first_name} size={92} ring live />
        <h3 className="mt-3 text-2xl font-extrabold text-ink">{user.first_name}</h3>
        {user.headline && <p className="mt-0.5 max-w-[300px] text-sm text-muted">{user.headline}</p>}
        {user.current_intent && (
          <p dir="auto" className="mt-2 max-w-[300px] rounded-xl bg-bg px-3 py-1.5 text-[13px] leading-snug text-ink/80">
            <span className="font-bold text-ink">כרגע: </span>
            {user.current_intent}
          </p>
        )}
        <TagChips tags={user.tags} className="mt-2 justify-center" />
        {user.shared_circles && user.shared_circles.length > 0 && (
          <p className="mt-2 flex max-w-[300px] flex-wrap items-center justify-center gap-1.5">
            <Users size={13} aria-hidden className="text-cta" />
            {user.shared_circles.map((c) => (
              <span key={c} dir="auto" className="rounded-full border border-line bg-card px-2 py-0.5 text-[11px] font-bold text-cta-press">{c}</span>
            ))}
          </p>
        )}
        <p className="mt-1.5 text-xs font-bold text-primary">{proximityLabel(user.distance_m)}{freshnessLabel(user.active_minutes) ? ` · ${freshnessLabel(user.active_minutes)}` : ''}</p>
      </div>

      <div className="mt-5">
        {openChat ? (
          <button onClick={() => onOpenChat(openChat.chat.id)} className="btn-primary flex w-full items-center justify-center gap-2 py-3.5">
            <MessageCircle size={19} /> פתיחת השיחה
          </button>
        ) : asked ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-bg py-3.5 text-sm font-bold text-muted">
            <Clock size={16} /> הבקשה נשלחה. {user.first_name} יראה/תראה אותה ויחליט/תחליט.
          </div>
        ) : (
          <div className="space-y-2">
            {user.current_intent && (
              <button
                type="button"
                onClick={() => setText(intentIcebreaker(user.current_intent as string).slice(0, MESSAGE_REQUEST_MAX))}
                className="w-full rounded-xl border border-primary/30 bg-primary-soft px-3 py-2 text-start text-[13px] leading-snug font-semibold text-cta-press active:scale-[0.99]"
              >
                {intentIcebreaker(user.current_intent).slice(0, MESSAGE_REQUEST_MAX)}
              </button>
            )}
            <textarea
              rows={2}
              maxLength={MESSAGE_REQUEST_MAX}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`הודעה ראשונה ל${user.first_name}…`}
              className="field resize-none"
            />
            <div className="flex items-center justify-between gap-3 text-[11px] text-muted">
              <span>הודעה אחת בלבד, עד שתאושר.</span>
              <span dir="ltr" className="tabular-nums">{text.length}/{MESSAGE_REQUEST_MAX}</span>
            </div>
            <button onClick={() => void send()} disabled={!text.trim() || sending} className="btn-primary flex min-h-[44px] w-full items-center justify-center gap-2 py-3">
              {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={17} />}
              שלח בקשת שיחה
            </button>
          </div>
        )}
      </div>

      <p className="mt-4 text-center text-[11px] text-muted">פרטי קשר (LinkedIn, אינסטגרם, טלפון) אפשר לשתף רק בתוך שיחה שאושרה.</p>

      <button onClick={block} className="mx-auto mt-3 block text-xs text-muted underline-offset-2 hover:text-danger hover:underline">
        חסימה (הדדית וקבועה)
      </button>
    </div>
  );
}

function StateCard({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center rounded-3xl px-6 py-8 text-center anim-card">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">{icon}</div>
      <h3 className="text-base font-bold text-ink">{title}</h3>
      <p className="mt-1.5 max-w-[300px] text-sm leading-relaxed text-muted">{body}</p>
      {action}
    </div>
  );
}
