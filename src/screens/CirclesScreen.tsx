import { useEffect, useState } from 'react';
import { BookOpen, CalendarDays, GraduationCap, Loader2, MapPin, Plus, Rocket, Snowflake, Sparkles, Users, type LucideIcon } from 'lucide-react';
import { CreateGroupSheet, type GroupCandidate } from '../components/CreateGroupSheet';
import { toast } from '../lib/notify';
import type { GroupsData, OpenCircle } from '../hooks/useGroups';

interface Props {
  myId: string;
  groups: GroupsData;
  candidates: GroupCandidate[];
  onOpenGroup: (groupId: string) => void;
  /** Frozen: discovering new circles is locked until the person thaws. */
  frozen: boolean;
  onThaw: () => void;
}

const KIND_LABEL: Record<string, string> = { university: 'אוניברסיטה', faculty: 'פקולטה', club: 'מועדון', interest: 'תחום עניין', event: 'אירוע', room: 'חדר' };
const KIND_ICON: Record<string, LucideIcon> = { university: GraduationCap, faculty: BookOpen, club: Rocket, interest: Sparkles, event: CalendarDays, room: Users };

export const kindLabel = (k: string | undefined) => KIND_LABEL[k ?? 'room'] ?? 'חדר';
const KindIcon = ({ kind, size = 20 }: { kind: string | undefined; size?: number }) => {
  const I = KIND_ICON[kind ?? 'room'] ?? Users;
  return <I size={size} />;
};

/**
 * "מעגלים": my circles as a row of cards, then circles to discover and join (the university, faculties, clubs),
 * and a way to open a new room. Inside a circle: the forum and the member list.
 */
export function CirclesScreen({ groups, candidates, onOpenGroup, frozen, onThaw }: Props) {
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<OpenCircle[] | null | 'loading'>('loading');
  const [joining, setJoining] = useState<string | null>(null);

  const { listOpenCircles, joinCircle } = groups;
  useEffect(() => {
    let live = true;
    void listOpenCircles().then((r) => live && setOpen(r));
    return () => {
      live = false;
    };
  }, [listOpenCircles, frozen]);

  const createGroup = async (name: string, ids: string[], extras: { description: string; location: string }) => {
    const { error, id } = await groups.create(name, ids, extras);
    if (!error && id) {
      setCreating(false);
      onOpenGroup(id);
    }
    return { error };
  };

  const join = async (c: OpenCircle) => {
    setJoining(c.id);
    const { error, id } = await joinCircle(c.id);
    setJoining(null);
    if (error || !id) {
      toast(error?.includes('frozen') ? 'הגילוי נעול בזמן הקפאה' : error?.includes('too many') ? 'המעגל מלא' : error?.includes('locked') ? 'המעגל סגור להצטרפות חדשה' : 'לא הצלחנו להצטרף. נסו שוב.', 'error');
      return;
    }
    setOpen((prev) => (Array.isArray(prev) ? prev.map((x) => (x.id === c.id ? { ...x, is_member: true, member_count: x.member_count + 1 } : x)) : prev));
    toast(`הצטרפת ל${c.name}`, 'success');
    onOpenGroup(id);
  };

  const mine = groups.summaries;
  const discover = Array.isArray(open) ? open.filter((c) => !c.is_member) : [];

  return (
    <div className="space-y-6 px-4 pt-2 pb-6">
      <section aria-labelledby="mine-title">
        <div className="mb-2 flex items-center justify-between">
          <h2 id="mine-title" className="text-sm font-extrabold text-ink">המעגלים שלי</h2>
          <button onClick={() => setCreating(true)} className="flex min-h-[44px] items-center gap-1.5 px-1 text-sm font-bold text-cta-press">
            <Plus size={16} /> מעגל חדש
          </button>
        </div>
        {mine.length === 0 ? (
          <p className="rounded-2xl border border-line bg-card px-4 py-5 text-center text-sm leading-relaxed text-ink/70">עוד לא הצטרפתם למעגל. הצטרפו לאחד מהמעגלים למטה, או פתחו חדר משלכם.</p>
        ) : (
          <div className="-mx-4 snap-x overflow-x-auto [scrollbar-width:none]">
          <ul className="flex w-max gap-3 px-4 pb-1">
            {mine.map(({ group }) => {
              const unread = groups.unread[group.id] ?? 0;
              const count = groups.counts[group.id] ?? groups.members[group.id]?.length;
              return (
                <li key={group.id} className="snap-start">
                  <button
                    onClick={() => onOpenGroup(group.id)}
                    className="card flex min-h-[132px] w-[150px] flex-col items-start rounded-2xl p-3 text-start transition-transform active:scale-[0.97]"
                  >
                    <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-primary-soft text-cta">
                      <KindIcon kind={group.kind} />
                      {unread > 0 && (
                        <span dir="ltr" className="absolute -top-1 -end-1 min-w-[18px] rounded-full bg-cta px-1 text-center text-[10px] leading-[18px] font-bold text-white tabular-nums ring-2 ring-card">
                          {unread > 9 ? '9+' : unread}
                        </span>
                      )}
                    </span>
                    <span dir="auto" className="mt-2.5 line-clamp-2 min-h-[2.5rem] text-start text-[15px] leading-snug font-bold text-ink">{group.name}</span>
                    <span className="mt-auto text-[11px] text-muted tabular-nums">
                      {kindLabel(group.kind)}{count ? ` · ${count.toLocaleString('he-IL')}` : ''}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          </div>
        )}
      </section>

      <section aria-labelledby="discover-title">
        <h2 id="discover-title" className="text-sm font-extrabold text-ink">גלו מעגלים</h2>
        <p className="mt-0.5 mb-2.5 text-xs text-muted">כשמצטרפים, חברי המעגל רואים את השם והתמונה שלכם.</p>
        {frozen ? (
          <div className="rounded-2xl border border-line bg-card p-4 text-center">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-primary-soft text-cta"><Snowflake size={20} /></span>
            <p className="mt-2 font-bold text-ink">הגילוי נעול כי הקפאתם את החשבון</p>
            <p className="mt-0.5 text-sm text-muted">שיחות קיימות ממשיכות כרגיל. כדי לגלות מעגלים חדשים, הפשירו.</p>
            <button onClick={onThaw} className="btn-primary mt-3 min-h-[44px] px-6">הפשר עכשיו</button>
          </div>
        ) : open === 'loading' ? (
          <div className="space-y-2.5" aria-busy>
            {[0, 1, 2].map((i) => <div key={i} className="h-[76px] animate-pulse rounded-2xl bg-line/60" />)}
          </div>
        ) : open === null ? (
          <p className="rounded-2xl border border-line bg-card px-4 py-5 text-center text-sm text-muted">גילוי מעגלים עוד לא זמין.</p>
        ) : discover.length === 0 ? (
          <p className="rounded-2xl border border-line bg-card px-4 py-5 text-center text-sm text-muted">הצטרפתם לכל המעגלים הפתוחים.</p>
        ) : (
          <ul className="space-y-2.5">
            {discover.map((c) => (
              <li key={c.id} className="card flex min-h-[76px] items-center gap-3 rounded-2xl p-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-cta"><KindIcon kind={c.kind} /></span>
                <span className="min-w-0 flex-1">
                  <span dir="auto" className="block truncate text-start font-bold text-ink">{c.name}</span>
                  <span className="flex items-center gap-1 text-[11px] text-muted">
                    {c.kind === 'university' && <MapPin size={11} className="shrink-0" />}
                    <span className="truncate">{kindLabel(c.kind)} · <span className="tabular-nums">{c.member_count.toLocaleString('he-IL')}</span> חברים</span>
                  </span>
                  {c.description && <span dir="auto" className="line-clamp-1 block text-start text-xs text-ink/70">{c.description}</span>}
                </span>
                <button
                  onClick={() => void join(c)}
                  disabled={joining !== null}
                  className="btn-primary flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 px-4 text-sm disabled:opacity-60"
                >
                  {joining === c.id && <Loader2 size={15} className="animate-spin" />}
                  הצטרף
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CreateGroupSheet open={creating} onClose={() => setCreating(false)} candidates={candidates} onCreate={createGroup} />
    </div>
  );
}
