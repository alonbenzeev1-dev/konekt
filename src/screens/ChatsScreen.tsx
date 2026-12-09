import { useMemo, useState } from 'react';
import { Clock, Hourglass, Loader2, MapPin, MessageCircle, Users } from 'lucide-react';
import { Avatar } from '../components/Avatar';
import { PushPromptBanner } from '../components/PushCard';
import { useNow } from '../hooks/useNow';
import { incomingMessageRequests, outgoingMessageRequests, requestSourceLabel } from '../lib/requests';
import { toast } from '../lib/notify';
import { formatClock, formatCountdown, formatHoursLeft, msLeft } from '../lib/time';
import type { Inbox as InboxData } from '../hooks/useInbox';
import type { GroupsData } from '../hooks/useGroups';
import type { ConnectionRequest } from '../lib/types';

interface Props {
  myId: string;
  inbox: InboxData;
  groups: GroupsData;
  onOpenChat: (chatId: string) => void;
}

/**
 * "צ׳אטים": people asking to talk to me (approve or ignore, quietly), the conversations that are open,
 * and the requests I am still waiting on. There are no read receipts anywhere.
 */
export function ChatsScreen({ myId, inbox, groups, onOpenChat }: Props) {
  const now = useNow(30_000);
  const { threads, people, requests } = inbox;
  const [busy, setBusy] = useState<string | null>(null);

  const incoming = useMemo(() => incomingMessageRequests(requests, myId, now), [requests, myId, now]);
  const outgoing = useMemo(() => outgoingMessageRequests(requests, myId, now), [requests, myId, now]);
  const liveThreads = useMemo(
    () =>
      threads
        .filter((t) => msLeft(t.chat.expires_at, now) > 0)
        .sort((a, b) => (b.last?.created_at ?? b.chat.created_at).localeCompare(a.last?.created_at ?? a.chat.created_at)),
    [threads, now],
  );

  const circleName = (r: ConnectionRequest) => groups.groups.find((g) => g.id === r.source_group_id)?.name ?? null;

  const approve = async (r: ConnectionRequest) => {
    setBusy(r.id);
    const { error, chatId } = await inbox.respond(r.id);
    setBusy(null);
    if (error) return toast(error.includes('already handled') ? 'הבקשה כבר לא בתוקף' : 'לא הצלחנו לאשר. בדקו חיבור ונסו שוב.', 'error');
    const name = people[r.sender_id]?.first_name ?? '';
    toast(`השיחה עם ${name} פתוחה ל-24 שעות`, 'success');
    if (chatId) onOpenChat(chatId);
  };

  const ignore = async (r: ConnectionRequest) => {
    setBusy(r.id);
    const { error } = await inbox.ignoreRequest(r.id);
    setBusy(null);
    if (error) toast('לא הצלחנו להתעלם. נסו שוב.', 'error');
  };

  const nothing = incoming.length === 0 && liveThreads.length === 0 && outgoing.length === 0;

  return (
    <div className="space-y-5 px-4 pt-2 pb-6">
      <PushPromptBanner userId={myId} hasRequests={requests.length > 0} />

      {incoming.length > 0 && (
        <section aria-labelledby="req-title" className="space-y-2.5">
          <h2 id="req-title" className="flex items-center gap-2 text-sm font-extrabold text-ink">
            בקשות שיחה
            <span dir="ltr" className="rounded-full bg-cta px-1.5 text-[11px] leading-5 font-bold text-white tabular-nums">{incoming.length}</span>
          </h2>
          <ul className="space-y-2.5">
            {incoming.map((r) => {
              const p = people[r.sender_id];
              const name = p?.first_name ?? '…';
              const left = msLeft(r.expires_at, now);
              const working = busy === r.id;
              return (
                <li key={r.id} className="card rounded-2xl p-3.5 anim-card">
                  <div className="flex items-center gap-3">
                    <Avatar url={p?.avatar_url ?? null} name={name} size={48} />
                    <div className="min-w-0 flex-1">
                      <p dir="auto" className="truncate font-bold text-ink">{name}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] font-bold text-cta-press">
                        {r.source === 'circle' ? <Users size={11} /> : <MapPin size={11} />}
                        <span className="truncate">{requestSourceLabel(r, circleName(r))}</span>
                      </p>
                    </div>
                    <span className="flex shrink-0 items-center gap-1 text-[11px] text-muted tabular-nums">
                      <Clock size={11} /> {formatCountdown(left)}
                    </span>
                  </div>
                  <p dir="auto" className="mt-2.5 rounded-xl border border-line bg-bg px-3 py-2 text-[15px] leading-snug text-ink">{r.message}</p>
                  <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
                    <button
                      onClick={() => void approve(r)}
                      disabled={working}
                      className="btn-primary flex min-h-[44px] items-center justify-center gap-2 text-sm"
                    >
                      {working ? <Loader2 size={16} className="animate-spin" /> : <MessageCircle size={16} />}
                      אשר ופתח שיחה
                    </button>
                    <button onClick={() => void ignore(r)} disabled={working} className="btn-ghost min-h-[44px] px-4 text-sm font-bold">
                      התעלם
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {liveThreads.length > 0 && (
        <section aria-labelledby="chats-title" className="space-y-2.5">
          {(incoming.length > 0 || outgoing.length > 0) && <h2 id="chats-title" className="text-sm font-extrabold text-ink">שיחות</h2>}
          <ul className="space-y-2.5">
            {liveThreads.map((t) => {
              const p = people[t.partnerId];
              const mine = t.last?.sender_id === myId;
              return (
                <li key={t.chat.id}>
                  <button
                    onClick={() => onOpenChat(t.chat.id)}
                    className="card flex min-h-[72px] w-full items-center gap-3 rounded-2xl p-3 text-start transition-transform active:scale-[0.985]"
                  >
                    <Avatar url={p?.avatar_url ?? null} name={p?.first_name ?? '…'} size={50} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span dir="auto" className="truncate font-bold text-ink">{p?.first_name ?? '…'}</span>
                        {t.last && <span className="shrink-0 text-[11px] text-muted tabular-nums">{formatClock(t.last.created_at)}</span>}
                      </span>
                      <span className="mt-0.5 flex items-center justify-between gap-2">
                        <span className={`truncate text-sm ${t.unread ? 'font-semibold text-ink' : 'text-muted'}`}>
                          {t.last ? `${mine ? 'את/ה: ' : ''}${t.last.content}` : 'השיחה נפתחה'}
                        </span>
                        {t.unread > 0 ? (
                          <span dir="ltr" className="shrink-0 rounded-full bg-cta px-1.5 text-[11px] leading-5 font-bold text-white tabular-nums">{t.unread}</span>
                        ) : (
                          <span className="flex shrink-0 items-center gap-1 text-[10px] text-muted">
                            <Hourglass size={10} />
                            {formatHoursLeft(msLeft(t.chat.expires_at, now))}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {outgoing.length > 0 && (
        <section aria-labelledby="sent-title" className="space-y-2">
          <h2 id="sent-title" className="text-sm font-extrabold text-ink">ממתינות לתשובה</h2>
          <ul className="space-y-2">
            {outgoing.map((r) => {
              const p = people[r.receiver_id];
              return (
                <li key={r.id} className="flex min-h-[56px] items-center gap-3 rounded-2xl border border-line bg-card px-3 py-2">
                  <Avatar url={p?.avatar_url ?? null} name={p?.first_name ?? '…'} size={38} />
                  <span className="min-w-0 flex-1">
                    <span dir="auto" className="block truncate text-sm font-bold text-ink">{p?.first_name ?? '…'}</span>
                    <span dir="auto" className="block truncate text-xs text-muted">{r.message}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-[11px] text-muted tabular-nums">
                    <Clock size={11} /> {formatCountdown(msLeft(r.expires_at, now))}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {nothing && (
        <div className="card mt-1 rounded-3xl px-6 py-10 text-center anim-card">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-cta">
            <MessageCircle size={22} />
          </div>
          <h3 className="font-bold text-ink">עוד אין שיחות</h3>
          <p className="mx-auto mt-1.5 max-w-[290px] text-sm leading-relaxed text-muted">
            שלחו בקשת שיחה למי שלידכם בסביבי או מהמעגלים שלכם. שיחה שאושרה נמחקת אוטומטית אחרי 24 שעות.
          </p>
        </div>
      )}
    </div>
  );
}
