import { useRef } from 'react';
import { Camera, ImagePlus, Loader2, UserRound } from 'lucide-react';

interface Props {
  preview: string | null;
  onPick: (file: File) => void;
  size?: number;
  /** The photo of the account the person signed in with ("מ-Google" / "מ-LinkedIn"), when there is one. */
  provider?: { label: string; onUse: () => void } | null;
  busy?: boolean;
}

const chip =
  'flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-line bg-card px-3.5 text-sm font-bold text-ink transition-transform active:scale-[0.97] disabled:opacity-50';

/**
 * One profile photo, three easy ways to set it: the account photo, the gallery, or a picture taken right now.
 * (`capture="user"` opens the front camera on phones; on a computer it simply opens the file chooser.)
 */
export function PhotoPicker({ preview, onPick, size = 120, provider = null, busy = false }: Props) {
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) onPick(f);
    e.target.value = '';
  };
  return (
    <div className="flex flex-col items-center gap-3">
      <span className="relative flex items-center justify-center overflow-hidden rounded-full border border-line bg-primary-soft" style={{ width: size, height: size }}>
        {preview ? (
          <img src={preview} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <Camera size={size * 0.26} className="text-primary" strokeWidth={1.6} />
        )}
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center bg-card/60">
            <Loader2 className="animate-spin text-cta" />
          </span>
        )}
      </span>

      <div role="group" aria-label="בחירת תמונה" className="flex flex-wrap justify-center gap-2">
        {provider && (
          <button type="button" onClick={provider.onUse} disabled={busy} className={chip}>
            <UserRound size={16} className="text-cta" /> {provider.label}
          </button>
        )}
        <button type="button" onClick={() => gallery.current?.click()} disabled={busy} className={chip}>
          <ImagePlus size={16} className="text-cta" /> מהגלריה
        </button>
        <button type="button" onClick={() => camera.current?.click()} disabled={busy} className={chip}>
          <Camera size={16} className="text-cta" /> צילום
        </button>
      </div>

      <input ref={gallery} type="file" accept="image/*" className="hidden" onChange={onChange} />
      <input ref={camera} type="file" accept="image/*" capture="user" className="hidden" onChange={onChange} />
    </div>
  );
}
