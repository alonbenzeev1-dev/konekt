import { useEffect, useState } from 'react';
import { Check, Contact, Instagram, Linkedin, Loader2, Phone } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useContactShare } from '../hooks/useContactShare';
import { CONTACT_FIELDS, CONTACT_LABEL, type ContactField } from '../lib/contacts';
import { toast } from '../lib/notify';
import { instagramUrl, safeProfileUrl } from '../lib/social';
import { fetchVault, type Vault } from '../lib/vault';

const chip = 'flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-line bg-card px-3 text-sm font-bold text-ink transition-transform active:scale-[0.97]';

const valueOf = (v: Vault, f: ContactField) => (f === 'linkedin' ? v.linkedin_url : f === 'instagram' ? v.instagram_handle : v.phone);

/**
 * Under a chat's header: the "שתף פרטי קשר" button, and whatever the other person chose to share with me.
 * Details leave the vault only here, only for the fields I tick, only to this person.
 */
export function ContactsBar({ myId, otherId, otherName, refreshKey, onShared }: { myId: string; otherId: string; otherName: string; refreshKey: number; onShared: () => void }) {
  const cs = useContactShare(otherId, refreshKey);
  const [open, setOpen] = useState(false);
  if (!cs.available) return null;

  const li = safeProfileUrl(cs.theirs?.linkedin_url);
  const ig = cs.theirs?.instagram_handle ?? null;
  const ph = cs.theirs?.phone ?? null;

  return (
    <div className="flex items-center gap-2 overflow-x-auto border-b border-line bg-card px-3 py-2 [scrollbar-width:none]">
      <button type="button" onClick={() => setOpen(true)} className={`${chip} ${cs.mine.length > 0 ? 'border-cta/40 text-cta-press' : ''}`}>
        {cs.mine.length > 0 ? <Check size={16} strokeWidth={3} /> : <Contact size={16} className="text-cta" />}
        {cs.mine.length > 0 ? 'שיתפת פרטי קשר' : 'שתף פרטי קשר'}
      </button>
      {li && (
        <a href={li} target="_blank" rel="noopener noreferrer" className={`${chip} text-[#0A66C2]`} aria-label={`LinkedIn של ${otherName}`}>
          <Linkedin size={16} /> LinkedIn
        </a>
      )}
      {ig && (
        <a href={instagramUrl(ig)} target="_blank" rel="noopener noreferrer" className={`${chip} text-[#B21E62]`} aria-label={`Instagram של ${otherName}`}>
          <Instagram size={16} /> Instagram
        </a>
      )}
      {ph && (
        <a href={`tel:${ph}`} className={chip} aria-label={`התקשרות אל ${otherName}`}>
          <Phone size={16} className="text-cta" /> <span dir="ltr" className="tabular-nums">{ph}</span>
        </a>
      )}

      <ShareSheet
        open={open}
        onClose={() => setOpen(false)}
        myId={myId}
        otherName={otherName}
        shared={cs.mine}
        onShare={async (fields) => {
          const { error } = await cs.share(fields);
          if (error) return error;
          setOpen(false);
          onShared();
          return null;
        }}
        onStop={async () => {
          const { error } = await cs.unshare();
          if (error) return error;
          setOpen(false);
          toast(`הפסקת לשתף פרטי קשר עם ${otherName}`, 'info');
          return null;
        }}
      />
    </div>
  );
}

function ShareSheet({
  open,
  onClose,
  myId,
  otherName,
  shared,
  onShare,
  onStop,
}: {
  open: boolean;
  onClose: () => void;
  myId: string;
  otherName: string;
  shared: ContactField[];
  onShare: (fields: ContactField[]) => Promise<string | null>;
  onStop: () => Promise<string | null>;
}) {
  const [vault, setVault] = useState<Vault | null>(null);
  const [picked, setPicked] = useState<ContactField[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let live = true;
    void fetchVault(myId).then((v) => {
      if (!live) return;
      setVault(v);
      const have = CONTACT_FIELDS.filter((f) => valueOf(v, f));
      setPicked(shared.length > 0 ? shared.filter((f) => have.includes(f)) : have);
    });
    return () => {
      live = false;
    };
  }, [open, myId, shared]);

  const toggle = (f: ContactField) => setPicked((p) => (p.includes(f) ? p.filter((x) => x !== f) : [...p, f]));
  const none = !!vault && CONTACT_FIELDS.every((f) => !valueOf(vault, f));

  const run = async (fn: () => Promise<string | null>, fail: string) => {
    setBusy(true);
    const err = await fn();
    setBusy(false);
    if (err) toast(err.includes('no open chat') ? 'אפשר לשתף רק בשיחה פתוחה' : fail, 'error');
  };

  return (
    <BottomSheet open={open} onClose={onClose}>
      <div className="text-start">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-cta"><Contact size={22} /></span>
        <h3 className="mt-3 text-xl font-extrabold text-ink">לשתף פרטי קשר עם {otherName}?</h3>
        <p className="mt-1 text-sm leading-relaxed text-ink/70">אתם בוחרים מה לשתף, והפרטים נחשפים רק ל{otherName}. אפשר להפסיק בכל רגע.</p>

        {!vault ? (
          <div className="mt-5 flex justify-center py-6"><Loader2 className="animate-spin text-cta" /></div>
        ) : none ? (
          <p className="mt-4 rounded-2xl border border-line bg-bg px-4 py-4 text-sm leading-relaxed text-ink/80">
            עוד לא הוספתם פרטי קשר. אפשר להוסיף LinkedIn, אינסטגרם או טלפון בלשונית ״פרופיל״, ואז לחזור לכאן.
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {CONTACT_FIELDS.map((f) => {
              const value = valueOf(vault, f);
              const on = picked.includes(f);
              return (
                <li key={f}>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    disabled={!value}
                    onClick={() => toggle(f)}
                    className={`flex min-h-[56px] w-full items-center gap-3 rounded-2xl border px-3.5 text-start transition-colors disabled:opacity-50 ${on ? 'border-cta bg-primary-soft' : 'border-line bg-card'}`}
                  >
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${on ? 'border-cta bg-cta text-white' : 'border-line bg-bg text-transparent'}`}>
                      <Check size={14} strokeWidth={3} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-ink">{CONTACT_LABEL[f]}</span>
                      <span dir="ltr" className="block truncate text-start text-xs text-muted">{value ? (f === 'linkedin' ? value.replace('https://www.', '') : f === 'instagram' ? `@${value}` : value) : 'לא הוגדר'}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-5 grid gap-2">
          <button
            onClick={() => void run(() => onShare(picked), 'לא הצלחנו לשתף. נסו שוב.')}
            disabled={busy || none || picked.length === 0}
            className="btn-primary flex min-h-[44px] items-center justify-center gap-2 text-base"
          >
            {busy && <Loader2 size={18} className="animate-spin" />}
            {shared.length > 0 ? 'עדכון השיתוף' : 'שתף'}
          </button>
          {shared.length > 0 && (
            <button onClick={() => void run(onStop, 'לא הצלחנו להפסיק. נסו שוב.')} disabled={busy} className="btn-ghost min-h-[44px] text-sm font-bold text-danger">
              הפסק לשתף
            </button>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
