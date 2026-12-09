import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { ContactField, SharedContacts } from '../lib/contacts';

interface Status {
  mine: ContactField[];
  theirs: ContactField[];
}

/**
 * Contact sharing with one person inside an open chat: what I shared with them, and what they shared with me.
 * The values come only through get_shared_contacts, and only for what they pressed "share" on.
 * `refreshKey` changes when a message arrives (sharing posts a short line in the chat, so the other side re-reads).
 */
export function useContactShare(otherId: string | undefined, refreshKey: number) {
  const [available, setAvailable] = useState(true);
  const [mine, setMine] = useState<ContactField[]>([]);
  const [theirs, setTheirs] = useState<SharedContacts | null>(null);

  const refresh = useCallback(async () => {
    if (!otherId) return;
    const st = await supabase.rpc('contact_share_status', { p_other: otherId });
    if (st.error) {
      setAvailable(false); // the v2_foundation migration is not applied yet
      return;
    }
    setAvailable(true);
    const row = (Array.isArray(st.data) ? st.data[0] : st.data) as Status | undefined;
    setMine(row?.mine ?? []);
    if (row && row.theirs.length > 0) {
      const sh = await supabase.rpc('get_shared_contacts', { p_other: otherId });
      setTheirs(((Array.isArray(sh.data) ? sh.data[0] : sh.data) as SharedContacts | undefined) ?? null);
    } else {
      setTheirs(null);
    }
  }, [otherId]);

  useEffect(() => {
    void refresh();
  }, [refresh, refreshKey]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVis);
    const t = setInterval(onVis, 30_000);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      clearInterval(t);
    };
  }, [refresh]);

  const share = useCallback(
    async (fields: ContactField[]): Promise<{ error: string | null }> => {
      if (!otherId) return { error: 'no chat' };
      const { error } = await supabase.rpc('share_contacts', { p_other: otherId, p_fields: fields });
      if (error) return { error: error.message };
      setMine(fields);
      return { error: null };
    },
    [otherId],
  );

  const unshare = useCallback(async (): Promise<{ error: string | null }> => {
    if (!otherId) return { error: 'no chat' };
    const { error } = await supabase.rpc('unshare_contacts', { p_other: otherId });
    if (error) return { error: error.message };
    setMine([]);
    return { error: null };
  }, [otherId]);

  return { available, mine, theirs, share, unshare, refresh };
}
