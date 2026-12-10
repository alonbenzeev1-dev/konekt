import { useState } from 'react';
import { Loader2, Snowflake, Sun } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { toast } from '../lib/notify';
import { formatClock } from '../lib/time';
import type { MyProfile } from '../lib/types';

type Mode = 'timed' | 'manual';

/** Is this profile frozen right now (manual, or a timed freeze that has not run out)? */
export const isFrozen = (p: Pick<MyProfile, 'frozen_manual' | 'frozen_until'>, now = Date.now()) =>
  !!p.frozen_manual || (!!p.frozen_until && Date.parse(p.frozen_until) > now);

/**
 * "מצב פעילות": active (seen and seeing) or frozen (invisible and blind). Frozen for 4 hours thaws by itself;
 * the other choice stays until I thaw it. Chats that already exist stay open either way; no new requests while frozen.
 */
export function FreezeCard({ profile, onProfile }: { profile: MyProfile; onProfile: (p: MyProfile) => void }) {
  const frozen = isFrozen(profile);
  const [choosing, setChoosing] = useState(false);
  const [mode, setMode] = useState<Mode>('timed');
  const [busy, setBusy] = useState(false);

  const apply = async (m: 'off' | Mode) => {
    setBusy(true);
    const { data, error } = await supabase.rpc('set_freeze', { p_mode: m });
    setBusy(false);
    if (error) return toast('לא הצלחנו לעדכן. נסו שוב.', 'error');
    const row = (Array.isArray(data) ? data[0] : data) as { frozen_until: string | null; frozen_manual: boolean } | undefined;
    onProfile({
      ...profile,
      frozen_until: row?.frozen_until ?? null,
      frozen_manual: row?.frozen_manual ?? false,
      is_visible: m === 'off' ? true : profile.is_visible,
      ...(m === 'off' ? {} : { open_activity: null, open_activity_until: null }),
    });
    setChoosing(false);
    try { navigator.vibrate?.(25); } catch { /* noop */ }
    toast(m === 'off' ? 'החשבון פעיל. אנשים לידך רואים אותך.' : 'החשבון מוקפא. אף אחד לא רואה אותך.', m === 'off' ? 'success' : 'info');
  };

  const seg = (on: boolean) =>
    `flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border px-2 text-center transition-colors ${on ? 'border-cta bg-primary-soft text-cta-press' : 'border-line bg-card text-ink/70'}`;

  return (
    <section aria-labelledby="freeze-title" className="card rounded-3xl p-5">
      <h2 id="freeze-title" className="font-bold text-ink">מצב פעילות</h2>

      <div role="radiogroup" aria-label="מצב פעילות" className="mt-3 flex gap-2">
        <button
          role="radio"
          aria-checked={!frozen && !choosing}
          disabled={busy}
          onClick={() => (frozen ? void apply('off') : setChoosing(false))}
          className={seg(!frozen && !choosing)}
        >
          <span className="flex items-center gap-1.5 text-sm font-bold"><Sun size={16} /> פעיל</span>
          <span className="text-[11px] font-medium">גלוי ורואה</span>
        </button>
        <button role="radio" aria-checked={frozen || choosing} disabled={busy} onClick={() => !frozen && setChoosing(true)} className={seg(frozen || choosing)}>
          <span className="flex items-center gap-1.5 text-sm font-bold"><Snowflake size={16} /> מוקפא</span>
          <span className="text-[11px] font-medium">בלתי נראה ולא רואה</span>
        </button>
      </div>

      {frozen ? (
        <div className="mt-3 space-y-3">
          <p className="rounded-xl border border-line bg-bg px-3 py-2.5 text-[13px] leading-relaxed text-ink/80">
            {profile.frozen_manual ? 'מוקפא עד שתפשירו ידנית.' : `מוקפא עד ${formatClock(profile.frozen_until as string)}, ואז יפשיר מעצמו.`} אתם מוסתרים מסביבי וממעגלים של אחרים, וסביבי וגילוי מעגלים חדשים נעולים אצלכם.
            שיחות קיימות נשארות פתוחות, בלי בקשות חדשות.
          </p>
          <button onClick={() => void apply('off')} disabled={busy} className="btn-primary flex min-h-[44px] w-full items-center justify-center gap-2">
            {busy ? <Loader2 size={18} className="animate-spin" /> : <Sun size={18} />} הפשר עכשיו
          </button>
        </div>
      ) : choosing ? (
        <div className="mt-3 space-y-3">
          <div role="radiogroup" aria-label="משך ההקפאה" className="grid gap-2">
            {(
              [
                ['timed', 'הקפאה ל-4 שעות', 'מפשירה אוטומטית'],
                ['manual', 'עד שאפשיר ידנית', 'נשארת מוקפאת עד שתחזרו לכאן'],
              ] as const
            ).map(([id, title, sub]) => (
              <button
                key={id}
                role="radio"
                aria-checked={mode === id}
                onClick={() => setMode(id)}
                className={`flex min-h-[52px] items-center gap-3 rounded-xl border px-3.5 text-start transition-colors ${mode === id ? 'border-cta bg-primary-soft' : 'border-line bg-card'}`}
              >
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${mode === id ? 'border-cta' : 'border-line'}`}>
                  {mode === id && <span className="h-2.5 w-2.5 rounded-full bg-cta" />}
                </span>
                <span>
                  <span className="block text-sm font-bold text-ink">{title}</span>
                  <span className="block text-[11px] text-muted">{sub}</span>
                </span>
              </button>
            ))}
          </div>
          <button onClick={() => void apply(mode)} disabled={busy} className="btn-primary flex min-h-[44px] w-full items-center justify-center gap-2">
            {busy ? <Loader2 size={18} className="animate-spin" /> : <Snowflake size={18} />} הקפא
          </button>
          <button onClick={() => setChoosing(false)} className="btn-ghost min-h-[44px] w-full text-sm font-bold">ביטול</button>
        </div>
      ) : (
        <p className="mt-3 text-xs leading-relaxed text-muted">פעיל: אנשים לידך ובמעגלים שלכם רואים אתכם ואתם רואים אותם. אפשר להקפיא כשצריך שקט.</p>
      )}
    </section>
  );
}
