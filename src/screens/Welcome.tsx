import { useState } from 'react';
import { Copy, Linkedin, Loader2, Lock, MapPin, UserCheck } from 'lucide-react';
import { KonektLogo } from '../components/KonektLogo';
import { PrivacyLink } from '../components/PrivacyNotice';
import { signInWithGoogle, signInWithLinkedIn } from '../lib/supabase';
import { toast } from '../lib/notify';
import { copyText, inAppBrowserName } from '../lib/inapp';
import { getPendingJoin, inviteUrl } from '../lib/invite';

const STEPS = [
  'ודאו שאתם בדפדפן רגיל (Safari / Chrome) ולא בתוך וואטסאפ',
  'התחברו עם LinkedIn או עם Google (לזיהוי אמין בקמפוס)',
];

const POINTS = [
  { Icon: MapPin, text: 'רואים מי נמצא בקמפוס שלך, עכשיו (עד 400 מטר)' },
  { Icon: UserCheck, text: 'כל חיבור וצ׳אט רק באישור של שני הצדדים' },
  { Icon: Lock, text: 'הקישורים שלך נעולים עד שתאשרו' },
];

/** Google's "G" in its own colours (a brand mark: the one place colours outside the palette are right). */
function GoogleG() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
      <path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

export function Welcome() {
  const [busy, setBusy] = useState<'linkedin' | 'google' | null>(null);
  const [copied, setCopied] = useState(false);
  const inApp = inAppBrowserName();
  const pendingJoin = getPendingJoin();
  // keep the invite when the link is copied out of an in-app browser (its storage is not shared with Safari / Chrome)
  const openUrl = pendingJoin ? inviteUrl(pendingJoin) : window.location.origin + '/';

  const copyLink = async () => {
    const ok = await copyText(openUrl);
    setCopied(ok);
    toast(ok ? 'הקישור הועתק. פתחו Safari / Chrome והדביקו.' : 'לא הצלחנו להעתיק. סמנו את הקישור והעתיקו ידנית.', ok ? 'success' : 'error');
  };

  const login = async (provider: 'linkedin' | 'google') => {
    setBusy(provider);
    try {
      await (provider === 'google' ? signInWithGoogle() : signInWithLinkedIn()); // redirects to the provider
    } catch {
      toast(provider === 'google' ? 'ההתחברות עם Google נכשלה, נסו שוב' : 'ההתחברות ל-LinkedIn נכשלה, נסו שוב', 'error');
      setBusy(null);
    }
  };

  return (
    <div className="flex min-h-full flex-1 flex-col px-5 safe-top">
      <main className="flex flex-1 flex-col items-center pt-10 pb-4 text-center">
        <KonektLogo className="h-20 w-20 anim-card" />
        <h1 dir="ltr" className="mt-4 text-[34px] leading-none font-extrabold tracking-[0.14em] text-ink">KONEKT</h1>
        <p className="mt-2 text-xl font-bold text-cta">פשוט תתחברו.</p>
        <p className="mt-2 max-w-[300px] text-sm leading-relaxed text-muted">רואים מי בקמפוס סביבכם עכשיו, ומתחברים רק באישור של שני הצדדים.</p>

        {/* the two things that decide whether sign-in works first time */}
        <section aria-labelledby="start-steps" className="card mt-7 w-full rounded-2xl p-4 text-start">
          <h2 id="start-steps" className="text-xs font-bold text-muted">כך מתחילים</h2>
          <ol className="mt-3">
            {STEPS.map((t, n) => (
              <li key={t} className={`relative flex items-start gap-3 ${n < STEPS.length - 1 ? 'pb-4' : ''}`}>
                {n < STEPS.length - 1 && <span aria-hidden className="absolute start-[13px] top-7 -bottom-0.5 w-px bg-line" />}
                <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-cta text-xs font-extrabold text-white">{n + 1}</span>
                <span className="pt-[3px] text-sm leading-snug font-medium text-ink">{t}</span>
              </li>
            ))}
          </ol>
        </section>

        <ul className="mt-5 w-full space-y-3 px-1 text-start">
          {POINTS.map(({ Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-sm text-ink/80">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-cta">
                <Icon size={16} />
              </span>
              {text}
            </li>
          ))}
        </ul>
      </main>

      <footer className="border-t border-line/70 pt-4 pb-5 safe-bottom">
        {inApp && (
          <div className="mb-3 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-start text-amber-950">
            <p className="text-sm font-bold">פתחתם את KONEKT בתוך {inApp}</p>
            <p className="mt-1 text-xs leading-relaxed">
              הדפדפן הפנימי לא שומר סיסמאות ולא תומך ב-FaceID, וההתחברות עם Google לא עובדת בו בכלל. פתחו את הקישור ב-Safari / Chrome והתחברו בשנייה.
            </p>
            <button
              type="button"
              onClick={copyLink}
              className="mt-2.5 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 text-sm font-bold text-white active:scale-[0.98]"
            >
              <Copy size={15} />
              {copied ? 'הועתק ✓ עכשיו הדביקו ב-Safari / Chrome' : 'העתק קישור לפתיחה ב-Safari / Chrome'}
            </button>
            <p dir="ltr" className="mt-2 select-all text-center text-[11px] break-all text-amber-900/70">{openUrl}</p>
          </div>
        )}
        {pendingJoin && (
          <p className="mb-3 rounded-2xl border border-primary/20 bg-primary-soft/60 px-3.5 py-2.5 text-center text-sm font-medium text-ink">
            קיבלתם הזמנה לחדר. אחרי ההתחברות תצטרפו אליו.
          </p>
        )}
        <button onClick={() => void login('linkedin')} disabled={!!busy} className="btn-primary flex w-full items-center justify-center gap-2.5 py-4 text-lg">
          {busy === 'linkedin' ? <Loader2 size={20} className="animate-spin" /> : <Linkedin size={20} />}
          המשך עם LinkedIn
        </button>
        <button onClick={() => void login('google')} disabled={!!busy} className="btn-ghost mt-2 flex min-h-[52px] w-full items-center justify-center gap-2.5 text-base font-bold disabled:opacity-60">
          {busy === 'google' ? <Loader2 size={20} className="animate-spin" /> : <GoogleG />}
          המשך עם Google
        </button>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs leading-relaxed text-muted">
          <Lock size={12} className="shrink-0" />
          מהחשבון נקבל שם, תמונה ואימייל, להתחברות בלבד. שום דבר לא מתפרסם בפרופיל שלך.
        </p>
        <div className="flex justify-center"><PrivacyLink /></div>
      </footer>
    </div>
  );
}
