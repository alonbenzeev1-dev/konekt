/**
 * Places: a QR / link with ?space=<code> (a lecture hall, an event) joins that circle and makes it the active space.
 * The code survives sign-in and onboarding in localStorage, like an invite does.
 */
const PENDING = 'konekt_pending_space';
const ACTIVE = 'konekt_active_space';
const CODE = /^[a-z0-9-]{2,40}$/i;

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* storage blocked: it just is not remembered */
  }
};

export const getPendingSpace = (): string | null => read(PENDING);
export const clearPendingSpace = () => write(PENDING, null);

/** Read ?space=<code> once, remember it, and clean the address bar. Returns the code waiting to be used. */
export function capturePendingSpace(): string | null {
  try {
    const url = new URL(location.href);
    const raw = url.searchParams.get('space');
    if (raw !== null) {
      url.searchParams.delete('space');
      history.replaceState(null, '', url.pathname + url.search + url.hash);
      const code = raw.trim();
      if (CODE.test(code)) write(PENDING, code.toLowerCase());
    }
  } catch {
    /* ignore */
  }
  return getPendingSpace();
}

/** The circle (group id) that is my active space on this device. */
export const getActiveSpace = (): string | null => read(ACTIVE);
export const setActiveSpace = (groupId: string | null) => write(ACTIVE, groupId);

/** What someone typed or pasted: a place code, an invite code, or a whole link containing one of them. */
export function parseCodeInput(input: string): { kind: 'space' | 'invite'; code: string } | null {
  const v = input.trim();
  if (!v) return null;
  let candidate = v;
  let hinted: 'space' | 'invite' | null = null;
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : v.includes('/') || v.includes('?') ? 'https://' + v : 'https://x/?' + v);
    const s = u.searchParams.get('space');
    const j = u.searchParams.get('join');
    if (s) {
      candidate = s;
      hinted = 'space';
    } else if (j) {
      candidate = j;
      hinted = 'invite';
    }
  } catch {
    /* a plain code */
  }
  candidate = candidate.trim().toLowerCase();
  if (!CODE.test(candidate)) return null;
  // invite codes are 12 hex characters; place codes are short words
  return { kind: hinted ?? (/^[0-9a-f]{12}$/.test(candidate) ? 'invite' : 'space'), code: candidate };
}
