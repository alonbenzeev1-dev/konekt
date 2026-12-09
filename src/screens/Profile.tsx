import { useEffect, useState } from 'react';
import { Check, Instagram, Linkedin, Loader2, LogOut, MessageSquareHeart, Star, Trash2, UserPlus } from 'lucide-react';
import { PhotoPicker } from '../components/PhotoPicker';
import { LinkFields } from '../components/LinkFields';
import { StudentCard, ctaBase } from '../components/StudentCard';
import { CAMPUS_TAGS, MAX_TAGS } from '../lib/tags';
import { TypewriterInput } from '../components/TypewriterInput';
import { activeIntent } from '../lib/intent';
import { VisibilityToggle } from '../components/VisibilityToggle';
import { PushCard } from '../components/PushCard';
import { AppQrButton } from '../components/AppQrSheet';
import { DeleteAccountSheet } from '../components/DeleteAccountSheet';
import { PrivacyLink } from '../components/PrivacyNotice';
import { providerIdentity, supabase } from '../lib/supabase';
import { fetchVaultPhone, saveVaultPhone } from '../lib/vault';
import { toast } from '../lib/notify';
import { normalizeInstagram, normalizeLinkedIn, normalizePhone } from '../lib/social';
import { importProviderAvatar, isInvalidLinkError, uploadAvatar, upsertProfile } from '../lib/profile';
import type { MyProfile } from '../lib/types';

interface Props {
  profile: MyProfile;
  onProfile: (p: MyProfile) => void;
  visible: boolean;
  onToggle: (v: boolean) => void;
  onSignedOut: () => void;
}

export function Profile({ profile, onProfile, visible, onToggle, onSignedOut }: Props) {
  const [name, setName] = useState(profile.first_name);
  const [headline, setHeadline] = useState(profile.headline ?? '');
  const [intent, setIntent] = useState(activeIntent(profile) ?? '');
  const [linkedin, setLinkedin] = useState(profile.linkedin_url ?? '');
  const [instagram, setInstagram] = useState(profile.instagram_handle ?? '');
  const [tags, setTags] = useState<string[]>(profile.tags ?? []);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [phone, setPhone] = useState('');
  const [phoneSaved, setPhoneSaved] = useState('');
  const [account, setAccount] = useState<{ picture: string | null; label: string | null }>({ picture: null, label: null });

  // the private vault (phone) and the photo of the account I signed in with
  useEffect(() => {
    let live = true;
    void fetchVaultPhone(profile.id).then((p) => {
      if (!live) return;
      setPhone(p ?? '');
      setPhoneSaved(p ?? '');
    });
    void supabase.auth.getUser().then(({ data }) => {
      if (live && data.user) {
        const i = providerIdentity(data.user);
        setAccount({ picture: i.picture, label: i.label });
      }
    });
    return () => {
      live = false;
    };
  }, [profile.id]);

  const liNorm = normalizeLinkedIn(linkedin);
  const igNorm = instagram.trim() ? normalizeInstagram(instagram) : null;
  const liBad = !!linkedin.trim() && !liNorm;
  const igBad = !!instagram.trim() && !igNorm;
  const phoneNorm = phone.trim() ? normalizePhone(phone) : null;
  const phoneBad = !!phone.trim() && !phoneNorm;
  const phoneChanged = (phoneNorm ?? '') !== phoneSaved;
  const tagsKey = (t: string[]) => [...t].sort().join('|');
  const tagsChanged = tagsKey(tags) !== tagsKey(profile.tags ?? []);
  const toggleTag = (t: string) =>
    setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : prev.length < MAX_TAGS ? [...prev, t] : prev));
  const intentChanged = (intent.trim() || null) !== activeIntent(profile);
  const dirty =
    tagsChanged ||
    intentChanged ||
    name.trim() !== profile.first_name ||
    (headline.trim() || null) !== profile.headline ||
    liNorm !== profile.linkedin_url ||
    igNorm !== profile.instagram_handle ||
    phoneChanged;

  const useAccountPhoto = async () => {
    if (!account.picture) return;
    setPhotoBusy(true);
    const url = await importProviderAvatar(profile.id, account.picture);
    setPhotoBusy(false);
    if (!url) return toast('לא הצלחנו להביא את התמונה מהחשבון. אפשר לבחור מהגלריה או לצלם.', 'error');
    onProfile({ ...profile, avatar_url: url });
    toast('התמונה עודכנה', 'success');
  };

  const changePhoto = async (file: File) => {
    setPhotoBusy(true);
    try {
      const avatar_url = await uploadAvatar(profile.id, file);
      const { data, error } = await supabase.from('profiles').update({ avatar_url }).eq('id', profile.id).select().single();
      if (error) throw error;
      onProfile(data as MyProfile);
      toast('התמונה עודכנה', 'success');
    } catch {
      toast('העלאת התמונה נכשלה', 'error');
    } finally {
      setPhotoBusy(false);
    }
  };

  const save = async () => {
    if (!name.trim() || liBad || igBad || phoneBad) {
      toast(!name.trim() ? 'צריך שם פרטי' : phoneBad ? 'מספר הטלפון לא תקין' : 'הקישור לא תקין', 'error');
      return;
    }
    setSaving(true);
    try {
      const p = await upsertProfile(profile.id, {
        first_name: name.trim().slice(0, 30),
        headline: headline.trim().slice(0, 60) || null,
        linkedin_url: liNorm,
        instagram_handle: igNorm,
        // only sent when edited, so saving still works before the tags migration is applied
        ...(tagsChanged ? { tags } : {}),
        ...(intentChanged ? { current_intent: intent.trim() || null } : {}),
      });
      if (phoneChanged) {
        if (await saveVaultPhone(profile.id, phoneNorm, p.linkedin_url, p.instagram_handle)) setPhoneSaved(phoneNorm ?? '');
        else toast('הטלפון לא נשמר. נסו שוב מאוחר יותר.', 'error');
      }
      onProfile(p);
      toast('נשמר', 'success');
    } catch (e) {
      toast(isInvalidLinkError(e) ? 'הקישור לא תקין. הדביקו את הקישור או רק את שם המשתמש' : 'השמירה נכשלה', 'error');
    } finally {
      setSaving(false);
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    onSignedOut();
  };

  return (
    <div className="space-y-5 px-4 pt-2 pb-8">
      {/* exactly what the Nearby feed shows other students; it follows the form below as you type */}
      <section aria-labelledby="bizcard" className="rounded-3xl border border-primary/20 bg-primary-soft/50 p-4">
        <h2 id="bizcard" className="text-base font-extrabold text-ink">כרטיס הביקור שלך ב-KONEKT</h2>
        <p className="mt-0.5 mb-3 text-xs text-muted">ככה אחרים רואים אותך בסביבי. מתעדכן תוך כדי עריכה (המרחק כאן לדוגמה).</p>
        <StudentCard
          name={name.trim() || profile.first_name}
          headline={headline.trim() || null}
          headlineFallback="הוסיפו שורת תיאור: תואר, שנה או תחום"
          avatarUrl={profile.avatar_url}
          tags={tags}
          intent={intent.trim() || null}
          distanceM={25}
          live
          cta={
            <div aria-hidden className={`${ctaBase} ${liNorm ? 'bg-[#0A66C2]' : 'bg-cta'} text-white`}>
              {liNorm ? <Linkedin size={17} /> : <UserPlus size={17} />}
              {liNorm ? 'התחבר ב-LinkedIn' : 'בקש חיבור'}
            </div>
          }
        />
        <ul className="mt-3 flex flex-wrap gap-2">
          {liNorm ? (
            <li className="inline-flex items-center gap-1.5 rounded-full border border-[#0A66C2]/25 bg-white px-2.5 py-1 text-xs font-bold text-[#0A66C2]">
              <Linkedin size={13} /> מחובר עם LinkedIn <Check size={13} strokeWidth={3} />
            </li>
          ) : (
            <li className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-xs font-medium text-muted">
              פרטי קשר: לא חובה
            </li>
          )}
          {igNorm && (
            <li className="inline-flex items-center gap-1.5 rounded-full border border-[#DD2A7B]/25 bg-white px-2.5 py-1 text-xs font-bold text-[#B21E62]">
              <Instagram size={13} /> Instagram
            </li>
          )}
        </ul>
      </section>

      <section className="card rounded-3xl p-5">
        <PhotoPicker
          preview={profile.avatar_url}
          onPick={changePhoto}
          size={108}
          busy={photoBusy}
          provider={account.picture && account.label ? { label: `מ-${account.label}`, onUse: () => void useAccountPhoto() } : null}
        />
        <label className="mt-5 block">
          <span className="mb-1.5 block text-xs font-bold text-ink">שם פרטי</span>
          <input className="field font-bold" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="mt-4 block">
          <span className="mb-1.5 flex items-center justify-between text-xs font-bold text-ink">
            <span>שורת תיאור קצרה <span className="font-normal text-muted">(מופיעה בסביבה)</span></span>
            <span className="font-normal tabular-nums text-muted">{headline.length}/60</span>
          </span>
          <input className="field" value={headline} maxLength={60} onChange={(e) => setHeadline(e.target.value)} placeholder="למשל: הנדסת תעשייה וניהול, שנה ג׳" />
        </label>
        <div className="mt-4">
          <label htmlFor="profile-intent" className="mb-1.5 block text-xs font-bold text-ink">
            מה הקטע שלך כרגע? <span className="font-normal text-muted">(מופיע בכרטיס שלך ל-8 שעות)</span>
          </label>
          <TypewriterInput id="profile-intent" value={intent} onChange={setIntent} />
        </div>
        <div className="mt-4">
          <span className="mb-1.5 flex items-center justify-between text-xs font-bold text-ink">
            <span>תגיות <span className="font-normal text-muted">(מופיעות בכרטיס שלך, עד {MAX_TAGS})</span></span>
            <span className="font-normal tabular-nums text-muted">{tags.length}/{MAX_TAGS}</span>
          </span>
          <div className="flex flex-wrap gap-1.5">
            {CAMPUS_TAGS.map((t) => {
              const on = tags.includes(t);
              const locked = !on && tags.length >= MAX_TAGS;
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={on}
                  disabled={locked}
                  onClick={() => toggleTag(t)}
                  className={`rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors disabled:opacity-40 ${
                    on ? 'border-cta bg-cta text-white' : 'border-line bg-card text-ink'
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>
        <div className="mt-4">
          {!profile.linkedin_url && (
            <p className="mb-3 rounded-xl border border-primary/20 bg-primary-soft/60 px-3 py-2 text-xs leading-relaxed text-ink/80">
              עוד לא הוספתם LinkedIn. עם קישור, אחרים יכולים לבקש חיבור אליכם, ואתם יכולים לשתף אותו בחדרים ובאישור בקשות.
            </p>
          )}
          <LinkFields linkedin={linkedin} onLinkedin={setLinkedin} instagram={instagram} onInstagram={setInstagram} linkedinError={liBad} instagramError={igBad} phone={phone} onPhone={setPhone} phoneError={phoneBad} />
        </div>
        <button onClick={save} disabled={!dirty || saving} className="btn-primary mt-5 flex w-full items-center justify-center gap-2 py-3">
          {saving && <Loader2 size={18} className="animate-spin" />}
          שמירת שינויים
        </button>
      </section>

      <section className="card flex items-center justify-between gap-3 rounded-3xl p-5">
        <div>
          <p className="font-bold text-ink">נראות בסביבה</p>
          <p className="text-xs text-muted">{visible ? 'אנשים ברדיוס 400 מ׳ רואים אותך' : 'אף אחד לא רואה אותך כרגע'}</p>
          <p className="mt-0.5 text-[11px] text-muted">השאר מיקום פעיל כדי שחברים בקמפוס יראו אותך</p>
        </div>
        <VisibilityToggle on={visible} onChange={onToggle} />
      </section>

      <PushCard userId={profile.id} />

      <AppQrButton className="w-full" />

      <Feedback userId={profile.id} />

      <div className="flex items-center justify-center gap-5">
        <button onClick={signOut} className="flex items-center gap-1.5 text-xs text-muted hover:text-ink">
          <LogOut size={13} /> התנתקות
        </button>
        <PrivacyLink />
      </div>

      <button
        onClick={() => setDeleting(true)}
        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-danger/30 bg-card px-4 text-sm font-bold text-danger transition-transform active:scale-[0.98]"
      >
        <Trash2 size={16} /> מחיקת חשבון ונתונים לצמיתות
      </button>
      <DeleteAccountSheet open={deleting} onClose={() => setDeleting(false)} userId={profile.id} onDeleted={onSignedOut} />
      <p className="text-center text-[10px] text-muted/70">KONEKT MVP · v0.2 · פשוט תתחברו.</p>
    </div>
  );
}

function Feedback({ userId }: { userId: string }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    if (!rating) return toast('בחרו דירוג', 'error');
    setBusy(true);
    const { error } = await supabase.from('feedback').insert({ user_id: userId, rating, comment: comment.trim() || null });
    setBusy(false);
    if (error) return toast('השליחה נכשלה', 'error');
    setSent(true);
    setRating(0);
    setComment('');
    toast('תודה! זה עוזר לנו המון', 'success');
  };

  return (
    <section className="card rounded-3xl p-5">
      <h3 className="flex items-center gap-2 font-bold text-ink">
        <MessageSquareHeart size={18} className="text-primary" />
        פידבק על KONEKT
      </h3>
      {sent ? (
        <div className="mt-3 text-sm text-muted">
          קיבלנו, תודה 🙏{' '}
          <button className="text-primary underline-offset-2 hover:underline" onClick={() => setSent(false)}>
            לשלוח עוד?
          </button>
        </div>
      ) : (
        <>
          <div className="mt-3 flex justify-center gap-1.5" dir="ltr" role="radiogroup" aria-label="דירוג">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} onClick={() => setRating(n)} role="radio" aria-checked={rating === n} aria-label={`${n} כוכבים`} className="p-1">
                <Star
                  size={30}
                  strokeWidth={1.6}
                  className={n <= rating ? 'fill-primary text-primary' : 'text-line'}
                />
              </button>
            ))}
          </div>
          <textarea
            className="field mt-3 min-h-[84px] resize-none text-sm"
            placeholder="מה עבד? מה חסר? מה מעצבן?"
            maxLength={1000}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <button onClick={submit} disabled={busy || !rating} className="btn-ghost mt-3 flex w-full items-center justify-center gap-2 py-2.5 text-sm font-bold">
            {busy && <Loader2 size={16} className="animate-spin" />}
            שליחת פידבק
          </button>
        </>
      )}
    </section>
  );
}
