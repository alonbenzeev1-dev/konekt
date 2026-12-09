/**
 * Demo mode (?demo=1): the app runs on built-in sample data with no network calls to Supabase, for pitch videos.
 * Everything demo-specific lives in src/demo/ and is loaded lazily; without ?demo=1 none of it runs.
 */
export const isDemo = typeof location !== 'undefined' && new URLSearchParams(location.search).get('demo') === '1';

/** The signed-in sample user ("אלון"). */
export const DEMO_UID = '00000000-0000-4000-8000-0000000000a1';
