/**
 * Phase 2 Supabase Client Configuration Stub
 *
 * In Phase 1, the application operates strictly with temporary in-browser demo state.
 * In Phase 2, install `@supabase/supabase-js` and configure:
 *   VITE_SUPABASE_URL
 *   VITE_SUPABASE_ANON_KEY
 */

export interface SupabaseConnectionStatus {
  configured: boolean;
  mode: 'phase1_demo_memory' | 'phase2_supabase_live';
  urlPresent: boolean;
  anonKeyPresent: boolean;
  notes: string;
}

export function getSupabaseReadiness(): SupabaseConnectionStatus {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  const configured = Boolean(url && key);

  return {
    configured,
    mode: 'phase1_demo_memory',
    urlPresent: Boolean(url),
    anonKeyPresent: Boolean(key),
    notes: configured
      ? 'Environment variables detected; Phase 2 repository activation pending.'
      : 'Phase 1 Demo Mode active. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Phase 2.',
  };
}
