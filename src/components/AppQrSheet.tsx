import { useState } from 'react';
import { Copy, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { BottomSheet } from './BottomSheet';
import { copyText } from '../lib/inapp';
import { toast } from '../lib/notify';

/** The app's own address, the link that lands on the sign-in screen. */
const appUrl = () => window.location.origin + '/';

/** Sheet with a scannable QR (drawn on the device, works offline) and a copy button. */
export function AppQrSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const url = appUrl();
  const copy = async () => {
    const ok = await copyText(url);
    toast(ok ? 'הקישור הועתק' : 'לא הצלחנו להעתיק. סמנו את הקישור והעתיקו ידנית.', ok ? 'success' : 'error');
  };
  return (
    <BottomSheet open={open} onClose={onClose}>
      <div className="text-center">
        <h3 className="text-xl font-extrabold text-ink">שתף ברקוד (QR)</h3>
        <p className="mx-auto mt-1 max-w-[290px] text-sm leading-relaxed text-ink/70">מי שיסרוק את הקוד יגיע ישר ל-KONEKT ויוכל להצטרף.</p>
        <div className="mx-auto mt-4 w-fit rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgb(15_23_42/0.05)]">
          <QRCodeSVG value={url} size={216} level="M" fgColor="#0F172A" bgColor="#FFFFFF" marginSize={0} title="קוד QR לפתיחת KONEKT" />
        </div>
        <p dir="ltr" className="mx-auto mt-3 max-w-full text-[11px] break-all text-muted select-all">{url}</p>
        <button onClick={() => void copy()} className="btn-primary mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 text-base">
          <Copy size={17} /> העתק קישור
        </button>
      </div>
    </BottomSheet>
  );
}

/** Compact trigger: an outlined button that opens the sheet. `iconOnly` fits a crowded bar (44px target). */
export function AppQrButton({ iconOnly = false, className = '' }: { iconOnly?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="שתף ברקוד (QR)"
        className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-line bg-card text-sm font-bold text-ink transition-transform active:scale-[0.97] ${iconOnly ? 'w-11' : 'px-3.5'} ${className}`}
      >
        <QrCode size={17} aria-hidden className="text-cta" />
        {!iconOnly && 'שתף ברקוד (QR)'}
      </button>
      <AppQrSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}
