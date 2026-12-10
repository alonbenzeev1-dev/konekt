import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export interface Coords { lat: number; lng: number; accuracy: number }
export type GeoStatus = 'idle' | 'locating' | 'ok' | 'denied' | 'unavailable';

/**
 * One position fix when the app opens, when it comes back to the foreground, and when the person refreshes
 * (button or pull down). No GPS watching and no background heartbeat: between fixes nothing is read or written.
 * The server remembers that position for 60 minutes.
 */
export function usePresence(userId: string | null, visible: boolean) {
  const [coords, setCoords] = useState<Coords | null>(null);
  const [status, setStatus] = useState<GeoStatus>('idle');
  const [lastFixAt, setLastFixAt] = useState<number | null>(null);
  const [pageVisible, setPageVisible] = useState(() => document.visibilityState === 'visible');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const onVis = () => setPageVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pageshow', onVis); // restored from the back/forward cache
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pageshow', onVis);
    };
  }, []);

  // Allowed in the browser / phone settings while the app is open: take a fix by itself
  useEffect(() => {
    let st: PermissionStatus | null = null;
    navigator.permissions?.query({ name: 'geolocation' }).then((s) => {
      st = s;
      s.onchange = () => {
        if (s.state !== 'denied') setAttempt((n) => n + 1);
      };
    }).catch(() => undefined);
    return () => {
      if (st) st.onchange = null;
    };
  }, []);

  useEffect(() => {
    if (!userId || !visible || !pageVisible) return;
    if (!('geolocation' in navigator)) {
      setStatus('unavailable');
      return;
    }
    setStatus((s) => (s === 'ok' ? s : 'locating'));
    let live = true;

    const onPos = async (pos: GeolocationPosition) => {
      if (!live) return;
      const c = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
      setCoords(c);
      setStatus('ok');
      setLastFixAt(Date.now());
      const { error } = await supabase
        .from('profiles')
        .update({ lat: c.lat, lng: c.lng, last_seen_at: new Date().toISOString() })
        .eq('id', userId);
      if (error) console.warn('presence write failed', error.message);
    };
    const onErr = (err: GeolocationPositionError) => {
      if (live) setStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable');
    };

    // a manual refresh asks for a brand-new fix; opening or returning to the app may reuse one from the last minute
    navigator.geolocation.getCurrentPosition((p) => void onPos(p), onErr, {
      enableHighAccuracy: true,
      maximumAge: attempt === 0 ? 60_000 : 0,
      timeout: 15_000,
    });
    return () => {
      live = false;
    };
  }, [userId, visible, pageVisible, attempt]);

  /** "Refresh" / "try again": a new fix (the prompt shows again where the browser still allows it). */
  const retry = () => setAttempt((n) => n + 1);

  return { coords, status, retry, lastFixAt };
}
