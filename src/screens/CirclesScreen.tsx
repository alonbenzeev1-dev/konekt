import { useState } from 'react';
import { MapPin, Plus, Users } from 'lucide-react';
import { CreateGroupSheet, type GroupCandidate } from '../components/CreateGroupSheet';
import { messagePreview } from '../lib/chatText';
import { formatClock } from '../lib/time';
import type { GroupsData } from '../hooks/useGroups';

interface Props {
  myId: string;
  groups: GroupsData;
  candidates: GroupCandidate[];
  onOpenGroup: (groupId: string) => void;
}

/** "מעגלים": the rooms and communities I am in. (Open circles, forum and members tabs come in the next step.) */
export function CirclesScreen({ myId, groups, candidates, onOpenGroup }: Props) {
  const [creating, setCreating] = useState(false);

  const createGroup = async (name: string, ids: string[], extras: { description: string; location: string }) => {
    const { error, id } = await groups.create(name, ids, extras);
    if (!error && id) {
      setCreating(false);
      onOpenGroup(id);
    }
    return { error };
  };

  return (
    <div className="space-y-4 px-4 pt-2 pb-6">
      <button onClick={() => setCreating(true)} className="btn-primary flex w-full items-center justify-center gap-2 text-base">
        <Plus size={18} /> מעגל / חדר חדש
      </button>

      {groups.summaries.length === 0 ? (
        <div className="card mt-1 rounded-3xl px-6 py-10 text-center anim-card">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-cta">
            <Users size={22} />
          </div>
          <h3 className="font-bold text-ink">עוד אין מעגלים</h3>
          <p className="mx-auto mt-1.5 max-w-[290px] text-sm leading-relaxed text-muted">
            פתחו חדר לקורס, לאירוע או לשולחן בספרייה, והזמינו אליו בקוד QR. מי שמצטרף רואה את כולם.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {groups.summaries.map(({ group, last }) => {
            const count = groups.members[group.id]?.length;
            const unread = groups.unread[group.id] ?? 0;
            const who = last
              ? last.sender_id === myId
                ? 'את/ה'
                : groups.members[group.id]?.find((m) => m.member_id === last.sender_id)?.first_name
              : null;
            return (
              <li key={group.id}>
                <button
                  onClick={() => onOpenGroup(group.id)}
                  className="card flex min-h-[72px] w-full items-center gap-3 rounded-2xl p-3 text-start transition-transform active:scale-[0.985]"
                >
                  <span className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-full bg-primary-soft text-cta">
                    <Users size={22} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span dir="auto" className="truncate font-bold text-ink">{group.name}</span>
                      {last && <span className="shrink-0 text-[11px] text-muted tabular-nums">{formatClock(last.created_at)}</span>}
                    </span>
                    {group.location_tag && (
                      <span className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-cta-press">
                        <MapPin size={11} className="shrink-0" />
                        <span className="truncate">{group.location_tag}</span>
                      </span>
                    )}
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span className={`truncate text-sm ${unread ? 'font-semibold text-ink' : 'text-muted'}`}>
                        {last ? `${who ? who + ': ' : ''}${messagePreview(last)}` : count ? `${count} חברים · עוד אין הודעות` : 'עוד אין הודעות'}
                      </span>
                      {unread > 0 && (
                        <span dir="ltr" className="shrink-0 rounded-full bg-cta px-1.5 text-[11px] leading-5 font-bold text-white tabular-nums">{unread}</span>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <CreateGroupSheet open={creating} onClose={() => setCreating(false)} candidates={candidates} onCreate={createGroup} />
    </div>
  );
}
