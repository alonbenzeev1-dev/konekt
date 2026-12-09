import { createClient, type User } from '@supabase/supabase-js';
import { DEMO_UID, isDemo } from './demo';
import { demoChannel, demoRemoveChannel } from '../demo/channel';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isConfigured = isDemo || Boolean(url && key);

export const supabase = createClient(
  url ?? 'http://localhost:54321',
  key ?? 'missing-key',
  isDemo
    ? {
        // ?demo=1: no session storage, and every request is answered in the browser by src/demo/mock.ts
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'konekt-demo-auth' },
        global: { fetch: (input, init) => import('../demo/mock').then((m) => m.demoFetch(input, init)) },
      }
    : {
        auth: {
          flowType: 'pkce',
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: 'konekt-auth',
        },
        realtime: { params: { eventsPerSecond: 5 } },
      },
);

if (isDemo) {
  // signed in as the sample user, and Realtime replaced by a local stand-in (see src/demo/channel.ts)
  const demoUser = { id: DEMO_UID, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } as User;
  const auth = supabase.auth as unknown as Record<string, unknown>;
  auth.getSession = async () => ({ data: { session: { access_token: 'demo', refresh_token: 'demo', expires_in: 3600, token_type: 'bearer', user: demoUser } }, error: null });
  auth.onAuthStateChange = () => ({ data: { subscription: { unsubscribe() {} } } });
  auth.signOut = async () => ({ error: null });
  const sb = supabase as unknown as Record<string, unknown>;
  sb.channel = demoChannel;
  sb.removeChannel = demoRemoveChannel;
}

/** Primary login. Supabase provider: "LinkedIn (OIDC)". */
export async function signInWithLinkedIn() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'linkedin_oidc',
    options: { redirectTo: window.location.origin },
  });
  if (error) throw error;
}

/** Second sign-in option. Supabase provider: "Google". */
export async function signInWithGoogle() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw error;
}

const PROVIDER_LABEL: Record<string, string> = { linkedin_oidc: 'LinkedIn', google: 'Google' };

/** Name + photo from whichever account was used to sign in (LinkedIn or Google). Neither gives a headline or a profile URL. */
export function providerIdentity(user: User): { firstName: string; picture: string | null; label: string | null } {
  const m = (user.user_metadata ?? {}) as Record<string, unknown>;
  const provider = (user.app_metadata as { provider?: string } | undefined)?.provider ?? user.identities?.[0]?.provider ?? '';
  const idData = (user.identities?.find((i) => i.provider === provider)?.identity_data ?? {}) as Record<string, unknown>;
  const pick = (...vals: unknown[]) => vals.find((v): v is string => typeof v === 'string' && v.trim().length > 0);
  const full = pick(m.full_name, m.name, idData.name) ?? '';
  const firstName = (pick(m.given_name, idData.given_name) ?? full.split(/\s+/)[0] ?? '').slice(0, 30);
  const picture = pick(m.picture, m.avatar_url, idData.picture, idData.avatar_url) ?? null;
  return { firstName, picture, label: PROVIDER_LABEL[provider] ?? null };
}
