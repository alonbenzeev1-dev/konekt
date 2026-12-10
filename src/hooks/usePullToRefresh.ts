import { useEffect, useRef, useState } from 'react';

const TRIGGER_PX = 90;

/**
 * Pull down from the very top of the page to refresh. Returns how far along the pull is (0..1) for an indicator.
 * Listeners are passive: scrolling is never blocked.
 */
export function usePullToRefresh(onRefresh: () => void, enabled: boolean) {
  const [pull, setPull] = useState(0);
  const start = useRef<number | null>(null);
  const latest = useRef(0);
  const cb = useRef(onRefresh);
  cb.current = onRefresh;

  useEffect(() => {
    if (!enabled) return;
    const down = (e: TouchEvent) => {
      start.current = window.scrollY <= 0 ? e.touches[0].clientY : null;
    };
    const move = (e: TouchEvent) => {
      if (start.current === null) return;
      const dy = e.touches[0].clientY - start.current;
      if (dy <= 0 || window.scrollY > 0) {
        latest.current = 0;
        setPull(0);
        return;
      }
      latest.current = Math.min(dy / TRIGGER_PX, 1);
      setPull(latest.current);
    };
    const up = () => {
      if (latest.current >= 1) cb.current();
      start.current = null;
      latest.current = 0;
      setPull(0);
    };
    window.addEventListener('touchstart', down, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', up);
    window.addEventListener('touchcancel', up);
    return () => {
      window.removeEventListener('touchstart', down);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', up);
      window.removeEventListener('touchcancel', up);
    };
  }, [enabled]);

  return pull;
}
