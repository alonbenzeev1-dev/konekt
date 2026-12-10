import { ACTIVITIES, type ActivityKey } from '../lib/activity';
import { formatClock } from '../lib/time';

/**
 * "פתוח/ה לפעילות": one tap, two hours. It marks me on other people's radar until it runs out (or I tap it again).
 * The visible pill is slim; the tap area is 44px tall.
 */
export function ActivityPills({ current, until, busy, onPick }: { current: ActivityKey | null; until: string | null; busy: boolean; onPick: (key: ActivityKey | null) => void }) {
  return (
    <section aria-label="פתוח לפעילות" className="card mb-4 rounded-2xl p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-ink">פתוח/ה לפעילות?</h2>
        {current && until && <span className="text-[11px] text-muted tabular-nums">מסומן/ת עד {formatClock(until)}</span>}
      </div>
      <p className="mt-0.5 text-[11px] leading-snug text-muted">לחיצה אחת, לשעתיים. אחרים רואים שאתם פתוחים לזה.</p>
      <div role="group" aria-label="בחירת פעילות" className="-mx-1 mt-1.5 flex gap-1.5 overflow-x-auto px-1 [scrollbar-width:none]">
        {ACTIVITIES.map((a) => {
          const on = current === a.key;
          return (
            <button
              key={a.key}
              type="button"
              aria-pressed={on}
              disabled={busy}
              onClick={() => onPick(on ? null : a.key)}
              className="flex h-11 shrink-0 items-center active:scale-[0.97] disabled:opacity-60"
            >
              <span className={`rounded-full border px-3.5 py-1.5 text-[13px] font-bold whitespace-nowrap transition-colors ${on ? 'border-live bg-live/10 text-live' : 'border-line bg-card text-ink/80'}`}>
                {a.label}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
