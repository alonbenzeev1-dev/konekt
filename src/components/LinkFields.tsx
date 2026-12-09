import { useEffect, useRef } from 'react';
import { CheckCircle2, ClipboardPaste, ExternalLink, Instagram, Linkedin, Lock, Phone } from 'lucide-react';
import { toast } from '../lib/notify';
import { extractLinkedIn, normalizeInstagram, normalizeLinkedIn } from '../lib/social';

const LI_PREFIX = 'https://www.linkedin.com/in/';
/** LinkedIn redirects this to the signed-in user's own profile (app or browser). */
const LI_ME = 'https://www.linkedin.com/in/me/';

interface Props {
  linkedin: string;
  onLinkedin: (v: string) => void;
  instagram: string;
  onInstagram: (v: string) => void;
  linkedinError?: boolean;
  instagramError?: boolean;
  /** Optional phone number (kept in the private contact vault). Shown only when onPhone is given. */
  phone?: string;
  onPhone?: (v: string) => void;
  phoneError?: boolean;
  required?: boolean;
  /** Onboarding: pick a LinkedIn profile link off the clipboard automatically on mount or return to tab. */
  autoCapture?: boolean;
}

const linkedinSlug = (v: string) => {
  const n = normalizeLinkedIn(v);
  return n ? n.slice(LI_PREFIX.length) : v;
};
const instagramHandle = (v: string) => normalizeInstagram(v) ?? v;

function PrefixInput({
  prefix,
  icon,
  error,
  ...input
}: {
  prefix: string;
  icon: React.ReactNode;
  error?: boolean;
} & React.ComponentPropsWithRef<'input'>) {
  return (
    <div
      dir="ltr"
      className={`field flex items-center !py-0 focus-within:border-primary focus-within:shadow-[0_0_0_3px_rgb(0_174_239/0.18)] ${error ? '!border-danger' : ''}`}
    >
      <span className="shrink-0">{icon}</span>
      <span className="ms-2 shrink-0 select-none text-sm text-muted">{prefix}</span>
      <input
        {...input}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        className="min-w-0 flex-1 bg-transparent py-3 text-sm text-ink outline-none placeholder:text-muted/70"
      />
    </div>
  );
}

export function LinkFields(p: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const lastAuto = useRef('');
  const { linkedin, onLinkedin, autoCapture, required } = p;
  const linkedinValid = !!normalizeLinkedIn(linkedin);

  useEffect(() => {
    if (!autoCapture || linkedinValid) return;
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const url = extractLinkedIn(await navigator.clipboard.readText());
        if (url && url !== lastAuto.current) {
          lastAuto.current = url;
          onLinkedin(url);
          toast('הקישור זוהה והודבק אוטומטית!', 'success');
        }
      } catch {
        /* clipboard blocked: manual paste button still works */
      }
    };
    void check();
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [autoCapture, linkedinValid, onLinkedin]);

  const pasteByHand = (msg: string) => {
    toast(msg, 'info');
    inputRef.current?.focus();
  };

  const pasteCopied = async () => {
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch {
      return pasteByHand('הדפדפן לא מרשה לקרוא את הלוח. לחצו בשדה והדביקו (לחיצה ארוכה ← הדבק).');
    }
    const url = extractLinkedIn(text);
    if (!url) return pasteByHand('לא מצאנו קישור LinkedIn בלוח. העתיקו אותו מהאפליקציה ונסו שוב, או הדביקו בשדה.');
    onLinkedin(url);
    toast('הקישור הודבק', 'success');
  };

  return (
    <div className="space-y-3">
      <div>
        <span className="mb-1.5 flex items-center justify-between text-xs font-bold text-ink">
          <span className="flex items-center gap-1.5">
            קישור לפרופיל LinkedIn{' '}
            {required ? (
              <span className="text-cta">*</span>
            ) : (
              <span className="font-normal text-muted">(לא חובה, אפשר גם אחר כך)</span>
            )}
          </span>
          {linkedinValid && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-live">
              <CheckCircle2 size={13} /> תקין
            </span>
          )}
        </span>

        {autoCapture && !linkedinValid && (
          <ol className="mb-2.5 space-y-1.5 rounded-2xl border border-[#0A66C2]/20 bg-[#0A66C2]/5 p-3 text-start">
            {[
              ['שלב 1', 'לחצו על "פתח את הלינקדאין שלי"'],
              ['שלב 2', 'בפרופיל שנפתח לחצו על ••• (משמאל ל"הוספת מקטע") ← שיתוף פרופיל ← העתק'],
              ['שלב 3', 'חזרו לכאן ולחצו על "הדבק קישור שהועתק"'],
            ].map(([n, t], k) => (
              <li key={n} className="flex items-start gap-2.5 text-[13px] leading-snug text-ink">
                <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0A66C2] text-[11px] font-extrabold text-white">{k + 1}</span>
                <span>
                  <span className="font-bold">{n}: </span>
                  {t}
                </span>
              </li>
            ))}
          </ol>
        )}

        <div className="mb-2 grid grid-cols-1 gap-2">
          <a
            href={LI_ME}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 rounded-xl bg-[#0A66C2] px-3 py-2.5 text-sm font-bold text-white shadow-md transition-transform active:scale-[0.98]"
          >
            <ExternalLink size={15} />
            פתח את הלינקדאין שלי
          </a>
          <button
            type="button"
            onClick={pasteCopied}
            className="btn-ghost flex items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-bold"
          >
            <ClipboardPaste size={15} />
            הדבק קישור שהועתק
          </button>
        </div>

        <PrefixInput
          prefix="linkedin.com/in/"
          ref={inputRef}
          icon={<Linkedin size={17} className="text-[#0A66C2]" />}
          error={p.linkedinError}
          inputMode="url"
          placeholder="alon-ben-zeev"
          value={linkedinSlug(linkedin)}
          onChange={(e) => onLinkedin(e.target.value)}
        />
        {!autoCapture && (
          <p className="mt-1.5 text-[11px] leading-snug text-muted">
            בפרופיל שנפתח לחצו על <span className="font-bold text-ink">•••</span> (משמאל ל"הוספת מקטע") ← <span className="font-bold text-ink">שיתוף פרופיל</span> ← <span className="font-bold text-ink">העתק</span>, וחזרו לכאן ללחוץ על ״הדבק קישור שהועתק״.
          </p>
        )}
        {p.linkedinError && (
          <span className="mt-1 block text-xs text-danger">
            יש להדביק קישור תקין לפרופיל LinkedIn (או רק את שם המשתמש, למשל alon-ben-zeev)
          </span>
        )}
      </div>

      <label className="block">
        <span className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-ink">
          Instagram <span className="font-normal text-muted">(לא חובה)</span>
        </span>
        <PrefixInput
          prefix="instagram.com/"
          icon={<Instagram size={17} className="text-[#DD2A7B]" />}
          error={p.instagramError}
          placeholder="username"
          value={instagramHandle(p.instagram)}
          onChange={(e) => p.onInstagram(e.target.value)}
        />
      </label>

      {p.onPhone && (
        <label className="block">
          <span className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-ink">
            טלפון <span className="font-normal text-muted">(לא חובה)</span>
          </span>
          <PrefixInput
            prefix=""
            icon={<Phone size={17} className="text-cta" />}
            error={p.phoneError}
            inputMode="tel"
            autoComplete="tel"
            placeholder="050-1234567"
            value={p.phone ?? ''}
            onChange={(e) => p.onPhone?.(e.target.value)}
          />
          <span className={`mt-1.5 block text-[11px] leading-snug ${p.phoneError ? 'text-danger' : 'text-muted'}`}>
            {p.phoneError ? 'מספר לא תקין. אפשר 050-1234567 או +972501234567.' : 'נשמר בכספת פרטית ולא מוצג לאף אחד.'}
          </span>
        </label>
      )}

      <p className="flex items-start gap-1.5 rounded-xl bg-primary-soft px-3 py-2 text-xs leading-relaxed text-ink/80">
        <Lock size={13} className="mt-0.5 shrink-0 text-primary" />
        הקישורים נעולים ומוסתרים. הם נחשפים רק כשמאשרים בקשה, או כשמי שביקשתם ממנו קישור בוחר לשתף גם את שלו.
      </p>
    </div>
  );
}