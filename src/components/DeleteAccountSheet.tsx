import { useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { supabase } from '../lib/supabase';
import { toast, unsubscribeFromPush } from '../lib/notify';

/** Removes the photo files this person uploaded (the database function cannot: Storage blocks direct SQL deletes). */
async function removeAvatars(uid: string) {
  try {
    const { data } = await supabase.storage.from('avatars').list(uid, { limit: 100 });
    const paths = (data ?? []).map((f) => `${uid}/${f.name}`);
    if (paths.length > 0) await supabase.storage.from('avatars').remove(paths);
  } catch (e) {
    console.warn('avatar cleanup failed', e);
  }
}

const GONE = [
  'הפרופיל, התמונה והקישורים שלכם',
  'כל הצ׳אטים וההודעות (גם אצל הצד השני) והבקשות שלכם',
  'החברות שלכם בחדרים וההודעות שכתבתם בהם',
  'ההתראות במכשיר הזה',
];

/** Confirmation + the actual deletion. On success the session is closed and the app returns to the login screen. */
export function DeleteAccountSheet({ open, onClose, userId, onDeleted }: { open: boolean; onClose: () => void; userId: string; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    await unsubscribeFromPush();
    await removeAvatars(userId);
    const { error } = await supabase.rpc('delete_own_account');
    if (error) {
      setBusy(false);
      toast('המחיקה נכשלה. נסו שוב, ואם זה חוזר אפשר לפנות אלינו דרך טופס המשוב.', 'error');
      return;
    }
    await supabase.auth.signOut().catch(() => undefined); // the user no longer exists server-side; this clears the local session
    try {
      Object.keys(localStorage).filter((k) => k.startsWith('konekt')).forEach((k) => localStorage.removeItem(k));
    } catch {
      /* private mode */
    }
    onDeleted();
  };

  return (
    <BottomSheet open={open} onClose={busy ? () => undefined : onClose}>
      <div className="text-start">
        <span className="flex h-12 w-12 items-center justify-center rounded-full border border-danger/30 bg-card text-danger"><Trash2 size={22} /></span>
        <h3 className="mt-3 text-xl font-extrabold text-ink">למחוק את החשבון לצמיתות?</h3>
        <p className="mt-1 text-sm text-ink/70">הפעולה מיידית ואי אפשר לבטל אותה. יימחקו:</p>
        <ul className="mt-3 space-y-1.5 rounded-2xl border border-line bg-bg p-3.5 text-[13px] leading-snug text-ink/85">
          {GONE.map((t) => (
            <li key={t} className="flex gap-2"><span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-danger" />{t}</li>
          ))}
        </ul>
        <p className="mt-2.5 text-xs text-muted">אפשר להצטרף שוב בכל עת עם LinkedIn, כמשתמש/ת חדש/ה.</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button onClick={onClose} disabled={busy} className="btn-ghost min-h-[44px] text-sm font-bold">ביטול</button>
          <button
            onClick={() => void run()}
            disabled={busy}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-danger px-3 text-sm font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
            מחק הכל לצמיתות
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
