import { useState } from 'react';
import { Clock, Eye, Lock, MapPin, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { BottomSheet } from './BottomSheet';

/** The two sentences every consent point repeats, so the wording cannot drift between screens. */
export const VISIBLE_NOTICE = 'השם הפרטי, התמונה ושורת התיאור שלכם גלויים לאנשים פעילים סביבכם ולחברי החדרים שאתם בהם. קישורי LinkedIn ו-Instagram נחשפים רק באישור שלכם.';
export const LOCATION_NOTICE = 'המיקום משמש אך ורק לגילוי בזמן אמת עד 400 מטר, למי שפעיל ב-60 הדקות האחרונות. לא נשמרת היסטוריית מיקום: הקואורדינטות נמחקות אוטומטית אחרי 60 דקות, ואפשר להיעלם בכל רגע.';
export const ROOM_NOTICE = 'בחדר, השם הפרטי, התמונה ושורת התיאור שלכם גלויים לחבריו הפעילים. המיקום שלכם לא משותף בחדר. LinkedIn ו-Instagram רק אם תבחרו לשתף בו.';

const ACK_KEY = 'konekt-privacy-ack-v1';
export const readPrivacyAck = (): boolean => {
  try {
    return localStorage.getItem(ACK_KEY) === '1';
  } catch {
    return false;
  }
};
export const writePrivacyAck = () => {
  try {
    localStorage.setItem(ACK_KEY, '1');
  } catch {
    /* private mode: the notice simply shows again next time */
  }
};

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line pt-4 first:border-t-0 first:pt-0">
      <h3 className="mb-1.5 flex items-center gap-2 text-sm font-extrabold text-ink">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-soft text-cta">{icon}</span>
        {title}
      </h3>
      <div className="space-y-1.5 text-[13px] leading-relaxed text-ink/80">{children}</div>
    </section>
  );
}

/** The in-app privacy policy: how KONEKT treats sign-in data, profile fields and location. */
export function PrivacySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <BottomSheet open={open} onClose={onClose}>
      <div className="space-y-4 text-start">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-soft text-cta"><ShieldCheck size={22} /></span>
          <div>
            <h2 className="text-xl font-extrabold text-ink">מדיניות פרטיות</h2>
            <p className="text-xs text-muted">בקצרה ובפשטות, כך שתדעו מה קורה עם המידע שלכם</p>
          </div>
        </div>

        <Section icon={<UserRound size={15} />} title="שתי שכבות של מידע">
          <p><span className="font-bold text-ink">1. נתוני ההתחברות.</span> כשנכנסים עם LinkedIn או Google (OpenID) אנחנו מקבלים שם, כתובת אימייל ותמונה. הם משמשים רק לזיהוי ולהתחברות, נשמרים בשכבת ההתחברות של המערכת, ולא מוצגים לאף משתמש אחר.</p>
          <p><span className="font-bold text-ink">2. פרטי הפרופיל שאתם מזינים.</span> שם פרטי, שורת תיאור, סטטוס, תגיות, תמונה וקישורי LinkedIn / Instagram. אלה נפרדים מנתוני ההתחברות, ואתם שולטים בהם ויכולים לערוך אותם בכל רגע.</p>
        </Section>

        <Section icon={<MapPin size={15} />} title="מיקום: נוכחות זמנית בלבד">
          <p>כשהחשבון פעיל, המיקום האחרון שלכם נשמר כדי להראות אתכם למי שנמצא עד <span className="font-bold text-ink">400 מטר</span> ופעיל <span className="font-bold text-ink">ב-60 הדקות האחרונות</span>.</p>
          <p>אין היסטוריית מיקום: נשמר רק המיקום הנוכחי, והוא נמחק אוטומטית אחרי <span className="font-bold text-ink">60 דקות</span> בלי פעילות. אף אחד לא רואה מיקום מדויק, רק תיאור כמו ״ממש לידך״ או ״בקמפוס״.</p>
          <p>המיקום נקרא רק כשפותחים את האפליקציה או כשמרעננים, ולא ברקע. הקפאת החשבון (בפרופיל) מסתירה אתכם מיד ונועלת את הגילוי גם אצלכם.</p>
        </Section>

        <Section icon={<Eye size={15} />} title="מי רואה מה">
          <p>{VISIBLE_NOTICE}</p>
          <p>בחדר: חברי החדר רואים שם, תמונה ושורת תיאור. קישורים רק של מי ששיתף אותם באותו חדר.</p>
          <p>חסימה היא הדדית וקבועה.</p>
        </Section>

        <Section icon={<Clock size={15} />} title="כמה זמן שומרים">
          <p>בקשות חיבור פגות אחרי שעתיים, צ׳אט פתוח 24 שעות מהאישור. מידע על בקשות שטופלו נמחק אחרי כמה ימים.</p>
        </Section>

        <Section icon={<Trash2 size={15} />} title="מחיקה ופנייה">
          <p>אפשר למחוק את החשבון וכל המידע לצמיתות מהפרופיל (״מחיקת חשבון ונתונים לצמיתות״). המחיקה כוללת את הפרופיל, ההודעות, חברות בחדרים והתראות, ואי אפשר לבטל אותה.</p>
          <p>לשאלות או לבקשות בנושא פרטיות אפשר לפנות דרך טופס המשוב בפרופיל.</p>
        </Section>

        <button onClick={onClose} className="btn-primary flex min-h-[44px] w-full items-center justify-center gap-2 text-base">
          <Lock size={16} /> הבנתי
        </button>
      </div>
    </BottomSheet>
  );
}

/** A quiet text link that opens the policy. */
export function PrivacyLink({ className = '', children = 'מדיניות פרטיות' }: { className?: string; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`min-h-[44px] px-2 text-xs font-bold text-cta-press underline underline-offset-2 ${className}`}>
        {children}
      </button>
      <PrivacySheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Before live location starts: what is visible, what the location is for. Pressing the button is the acknowledgement. */
export function LocationConsentCard({ onAck }: { onAck: () => void }) {
  return (
    <section aria-labelledby="loc-consent" className="card card-elevated rounded-3xl p-5">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-cta"><MapPin size={21} /></span>
        <h2 id="loc-consent" className="text-lg font-extrabold text-ink">לפני שמפעילים מיקום</h2>
      </div>
      <ul className="mt-3 space-y-2.5 text-[13px] leading-relaxed text-ink/85">
        <li className="flex gap-2.5"><Eye size={16} aria-hidden className="mt-0.5 shrink-0 text-cta" />{VISIBLE_NOTICE}</li>
        <li className="flex gap-2.5"><Clock size={16} aria-hidden className="mt-0.5 shrink-0 text-cta" />{LOCATION_NOTICE}</li>
      </ul>
      <button onClick={onAck} className="btn-primary mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 text-base">
        <MapPin size={18} /> הבנתי, הפעל מיקום
      </button>
      <div className="mt-1 flex justify-center"><PrivacyLink /></div>
    </section>
  );
}
