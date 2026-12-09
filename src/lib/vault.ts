import { supabase } from './supabase';

/** The phone number from my contact vault (the vault is private: RLS lets only its owner read it). */
export async function fetchVaultPhone(uid: string): Promise<string | null> {
  const { data, error } = await supabase.from('contact_vault').select('phone').eq('user_id', uid).maybeSingle();
  if (error) return null; // vault migration not applied yet
  return (data as { phone: string | null } | null)?.phone ?? null;
}

/**
 * Saves my phone next to the links already on my profile (they are sent along so the vault row can never
 * disagree with the profile). false = it could not be saved (e.g. the v2_foundation migration is missing).
 */
export async function saveVaultPhone(uid: string, phone: string | null, linkedin: string | null, instagram: string | null): Promise<boolean> {
  const { error } = await supabase
    .from('contact_vault')
    .upsert({ user_id: uid, phone, linkedin_url: linkedin, instagram_handle: instagram }, { onConflict: 'user_id' });
  if (error) console.warn('vault not saved', error.message);
  return !error;
}
