import { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, ScanLine, Users } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { PrivacyLink, ROOM_NOTICE } from './PrivacyNotice';
import { parseCodeInput } from '../lib/space';
import type { GroupsData } from '../hooks/useGroups';

export interface CodeTarget {
  kind: 'space' | 'invite';
  code: string;
}

interface Preview {
  name: string;
  description: string | null;
  memberCount: number;
  locked: boolean;
  alreadyId: string | null;
}

/**
 * Enter a room code (a place code like "tau", an invite code, or a pasted link) and join: the same sheet opens by itself
 * when a ?space= QR brought the person here. Joining a place makes it the active space on סביבי.
 */
export function CodeJoinSheet({
  open,
  onClose,
  groups,
  initial,
  onJoined,
}: {
  open: boolean;
  onClose: () => void;
  groups: GroupsData;
  /** A code that arrived through a link / QR: skips typing. */
  initial: CodeTarget | null;
  onJoined: (groupId: string, name: string) => void;
}) {
  const [text, setText] = useState('');
  const [target, setTarget] = useState<CodeTarget | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [state, setState] = useState<'input' | 'loading' | 'confirm' | 'joining'>('input');
  const [error, setError] = useState<string | null>(null);
  const started = useRef<string | null>(null);

  const { resolveSpace, previewInvite, joinSpace, joinByCode } = groups;

  const lookup = async (t: CodeTarget) => {
    setError(null);
    setState('loading');
    setTarget(t);
    if (t.kind === 'space') {
      const r = await resolveSpace(t.code);
      if (!r) {
        setError('לא מצאנו חדר עם הקוד הזה. בדקו שהוא נכון.');
        return setState('input');
      }
      setPreview({ name: r.name, description: r.description, memberCount: r.member_count, locked: r.locked, alreadyId: r.already_member ? r.id : null });
    } else {
      const r = await previewInvite(t.code);
      if (!r) {
        setError('קוד ההזמנה לא תקף או שפג תוקפו.');
        return setState('input');
      }
      setPreview({ name: r.name, description: r.description, memberCount: r.member_count, locked: !!r.locked, alreadyId: r.already_member ? r.group_id : null });
    }
    setState('confirm');
  };

  // opened by a link / QR
  useEffect(() => {
    if (!open || !initial) return;
    const key = `${initial.kind}:${initial.code}`;
    if (started.current === key) return;
    started.current = key;
    void lookup(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial]);

  // reset when it closes
  useEffect(() => {
    if (open) return;
    setText('');
    setTarget(null);
    setPreview(null);
    setError(null);
    setState('input');
    started.current = null;
  }, [open]);

  const submit = () => {
    const t = parseCodeInput(text);
    if (!t) return setError('הדביקו קוד חדר או קישור, למשל tau');
    void lookup(t);
  };

  const join = async () => {
    if (!target || !preview) return;
    if (preview.alreadyId) {
      onJoined(preview.alreadyId, preview.name);
      return onClose();
    }
    setState('joining');
    const res = target.kind === 'space' ? await joinSpace(target.code) : await joinByCode(target.code);
    if (res.error || !res.id) {
      const e = res.error ?? '';
      setError(e.includes('frozen') ? 'הפשירו את החשבון כדי להצטרף.' : e.includes('locked') ? 'החדר סגור להצטרפות חדשה.' : e.includes('too many') ? 'החדר מלא.' : 'לא הצלחנו להצטרף. נסו שוב.');
      return setState('confirm');
    }
    onJoined(res.id, preview.name);
    onClose();
  };

  return (
    <BottomSheet open={open} onClose={onClose}>
      <div className="text-start">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-cta">
          {preview ? <MapPin size={22} /> : <ScanLine size={22} />}
        </span>

        {state === 'confirm' || state === 'joining' ? (
          preview && (
            <>
              <h3 dir="auto" className="mt-3 text-xl font-extrabold text-ink">{preview.alreadyId ? 'כבר במרחב הזה' : `להצטרף ל${preview.name}?`}</h3>
              {preview.description && <p dir="auto" className="mt-1 text-sm leading-relaxed text-ink/70">{preview.description}</p>}
              <p className="mt-2 flex items-center gap-1.5 text-sm text-muted">
                <Users size={14} /> <span className="tabular-nums">{preview.memberCount.toLocaleString('he-IL')}</span> חברים
              </p>
              {!preview.alreadyId && <p className="mt-3 rounded-xl border border-line bg-bg px-3 py-2 text-xs leading-relaxed text-ink/80">{ROOM_NOTICE}</p>}
              <div className="mt-1 flex"><PrivacyLink /></div>
              {preview.locked && !preview.alreadyId && <p className="mt-2 text-sm font-bold text-danger">החדר סגור להצטרפות חדשה.</p>}
              {error && <p className="mt-2 text-sm font-bold text-danger">{error}</p>}
              <button
                onClick={() => void join()}
                disabled={state === 'joining' || (preview.locked && !preview.alreadyId)}
                className="btn-primary mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 text-base disabled:opacity-60"
              >
                {state === 'joining' && <Loader2 size={18} className="animate-spin" />}
                {preview.alreadyId ? 'הפוך למרחב הפעיל' : 'הצטרף'}
              </button>
            </>
          )
        ) : (
          <>
            <h3 className="mt-3 text-xl font-extrabold text-ink">הזנת קוד חדר</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink/70">
              קוד של חדר, הרצאה או אירוע. אפשר גם להדביק קישור. (את קוד ה-QR הכי קל לסרוק במצלמה של הטלפון: הוא פותח את KONEKT ישר בחדר.)
            </p>
            <input
              dir="ltr"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(null);
              }}
              onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && submit()}
              placeholder="tau"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label="קוד חדר"
              className="field mt-3 text-base"
            />
            {error && <p className="mt-2 text-sm font-bold text-danger">{error}</p>}
            <button onClick={submit} disabled={state === 'loading' || !text.trim()} className="btn-primary mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 text-base disabled:opacity-60">
              {state === 'loading' && <Loader2 size={18} className="animate-spin" />}
              המשך
            </button>
          </>
        )}
      </div>
    </BottomSheet>
  );
}
