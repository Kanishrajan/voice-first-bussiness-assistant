import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface PublicSupabaseConfig {
  url: string;
  publishableKey: string;
  appUrl?: string;
}

let browserClient: SupabaseClient | null = null;
let runtimeConfigCache: PublicSupabaseConfig | null = null;

export function getEnvSupabaseConfig(): Partial<PublicSupabaseConfig> {
  const url =
    import.meta.env.NEXT_PUBLIC_SUPABASE_URL ||
    import.meta.env.VITE_SUPABASE_URL ||
    runtimeConfigCache?.url ||
    '';

  const publishableKey =
    import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    runtimeConfigCache?.publishableKey ||
    '';

  const appUrl =
    import.meta.env.NEXT_PUBLIC_APP_URL ||
    import.meta.env.NEXT_PUBLIC_SITE_URL ||
    import.meta.env.VITE_APP_URL ||
    runtimeConfigCache?.appUrl ||
    '';

  return { url, publishableKey, appUrl };
}

export function setRuntimeSupabaseConfig(config: PublicSupabaseConfig) {
  runtimeConfigCache = config;
  browserClient = null;
}

export function getMissingBrowserSupabaseEnvVars(): string[] {
  const { url, publishableKey } = getEnvSupabaseConfig();
  const missing: string[] = [];
  if (!url) missing.push('NEXT_PUBLIC_SUPABASE_URL');
  if (!publishableKey) missing.push('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
  return missing;
}

export function isBrowserSupabaseConfigured(): boolean {
  return getMissingBrowserSupabaseEnvVars().length === 0;
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  const { url, publishableKey } = getEnvSupabaseConfig();
  if (!url || !publishableKey) {
    return null;
  }
  if (!browserClient) {
    browserClient = createBrowserClient(url, publishableKey, {
      auth: {
        flowType: 'pkce',
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }
  return browserClient;
}
