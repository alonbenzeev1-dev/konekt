import { RefreshCw, ScanLine } from 'lucide-react';
import { useNow } from '../hooks/useNow';

/**
 * Top of סביבי: which space I am in (the campus, or the room I joined with a code), a refresh button
 * (the position is read when the app opens or when you refresh, not in the background) and the code entry.
 */
export function SpaceHeader({
  label,
  isRoom,
  onClear,
  onRefresh,
  onEnterCode,
  lastFixAt,
}: {
  label: string;
  isRoom: boolean;
  onClear: () => void;
  onRefresh: () => void;
  onEnterCode: () => void;
  lastFixAt: number | null;
}) {
  const now = useNow(30_000);
  const mins = lastFixAt ? Math.max(0, Math.floor((now - lastFixAt) / 60_000)) : null;
  const btn = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-card text-ink/80 transition-transform active:scale-[0.95]';
  return (
    <div className="mb-3 flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-muted">המרחב הפעיל</p>
        <p dir="auto" className="truncate text-start text-[17px] leading-tight font-extrabold text-ink">{label}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
          {mins !== null && <span className="tabular-nums">{mins < 1 ? 'המיקום עודכן עכשיו' : `המיקום עודכן לפני ${mins} דק׳`}</span>}
          {isRoom && (
            <button onClick={onClear} className="-my-3 min-h-[44px] px-1 font-bold text-cta-press underline underline-offset-2">
              חזרה לסביבת הקמפוס
            </button>
          )}
        </p>
      </div>
      <button onClick={onRefresh} aria-label="רענון המיקום" className={btn}>
        <RefreshCw size={18} />
      </button>
      <button onClick={onEnterCode} aria-label="הזנת קוד חדר" className={btn}>
        <ScanLine size={19} />
      </button>
    </div>
  );
}
