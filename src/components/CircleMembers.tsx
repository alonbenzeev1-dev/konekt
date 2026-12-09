import type { ReactNode } from 'react';
import { LogOut, MapPin, MessageCircle, QrCode, Send, UserPlus } from 'lucide-react';
import { Avatar } from './Avatar';
import type { Group, GroupMember } from '../lib/types';

interface Props {
  group: Group | undefined;
  members: GroupMember[];
  /** The real head-count (the list of a big circle is capped). */
  total: number;
  myId: string;
  /** People on my radar right now: marked quietly in the list. */
  nearbyIds: ReadonlySet<string>;
  /** Links this member chose to share in this circle (rendered by the room screen). */
  linksFor: (m: GroupMember) => ReactNode;
  onRequest: (m: GroupMember) => void;
  onInvite: () => void;
  onAdd: () => void;
  addLabel: string;
  addDisabled: boolean;
  onLeave: () => void;
  leaving: boolean;
}

/** "חברי המעגל": who is in, a subtle mark for who is physically near me, and a way to ask anyone to talk. */
export function CircleMembers({ group, members, total, myId, nearbyIds, linksFor, onRequest, onInvite, onAdd, addLabel, addDisabled, onLeave, leaving }: Props) {
  // people near me first, then the circle's own order
  const ordered = [...members].sort((a, b) => Number(nearbyIds.has(b.member_id)) - Number(nearbyIds.has(a.member_id)));
  const nearCount = members.filter((m) => nearbyIds.has(m.member_id)).length;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
        <span className="font-bold text-ink tabular-nums">{(total || members.length).toLocaleString('he-IL')} חברים</span>
        {nearCount > 0 && (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-live">
            <span className="h-2 w-2 rounded-full bg-live" /> {nearCount} לידך עכשיו
          </span>
        )}
        {group?.location_tag && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-cta-press">
            <MapPin size={12} /> {group.location_tag}
          </span>
        )}
      </div>
      {group?.description && <p dir="auto" className="mt-1.5 text-sm leading-relaxed text-ink/70">{group.description}</p>}
      {total > members.length && <p className="mt-1.5 text-[11px] text-muted">מוצגים {members.length} החברים האחרונים.</p>}

      <ul className="mt-3 space-y-2">
        {ordered.map((m) => {
          const mine = m.member_id === myId;
          const near = nearbyIds.has(m.member_id);
          return (
            <li key={m.member_id} className="card rounded-2xl p-3">
              <div className="flex items-center gap-3">
                <Avatar url={m.avatar_url} name={m.first_name} size={46} live={near} />
                <span className="min-w-0 flex-1">
                  <span dir="auto" className="block truncate text-right font-bold text-ink">
                    {m.first_name}
                    {mine && <span className="ms-1.5 text-xs font-medium text-muted">(את/ה)</span>}
                  </span>
                  {m.headline && <span dir="auto" className="line-clamp-1 block text-right text-xs leading-snug text-ink/70">{m.headline}</span>}
                  {near && !mine && <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-live"><MapPin size={11} /> לידך עכשיו</span>}
                </span>
                {!mine && (
                  <button
                    onClick={() => onRequest(m)}
                    aria-label={`בקשת שיחה עם ${m.first_name}`}
                    className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-line bg-card px-3 text-sm font-bold text-cta-press transition-transform active:scale-[0.97]"
                  >
                    <Send size={15} /> בקשת שיחה
                  </button>
                )}
              </div>
              {m.current_intent && (
                <p dir="auto" className="mt-2 flex items-start gap-1.5 rounded-xl bg-bg px-2.5 py-1.5 text-right text-[13px] leading-snug text-ink/80">
                  <MessageCircle size={13} aria-hidden className="mt-[3px] shrink-0 text-cta" />
                  <span>
                    <span className="font-bold text-ink">כרגע: </span>
                    {m.current_intent}
                  </span>
                </p>
              )}
              {linksFor(m)}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-center text-[11px] text-muted">כל חברי המעגל רואים שם, תמונה ותיאור. קישורים מופיעים רק למי ששיתף אותם כאן.</p>

      <div className="mt-4 space-y-2">
        <button onClick={onInvite} className="btn-ghost flex min-h-[44px] w-full items-center justify-center gap-2 text-sm font-bold">
          <QrCode size={17} /> הזמנה / QR
        </button>
        <button onClick={onAdd} disabled={addDisabled} className="btn-primary flex min-h-[44px] w-full items-center justify-center gap-2 disabled:opacity-50">
          <UserPlus size={18} />
          {addLabel}
        </button>
      </div>
      <button onClick={onLeave} disabled={leaving} className="mx-auto mt-3 flex min-h-[44px] items-center gap-1.5 px-3 text-sm font-bold text-danger disabled:opacity-50">
        <LogOut size={15} className="-scale-x-100" />
        עזוב מעגל
      </button>
      <div className="h-4" />
    </div>
  );
}
