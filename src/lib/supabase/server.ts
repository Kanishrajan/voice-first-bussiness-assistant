import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createServerClient, parseCookieHeader, serializeCookieHeader } from '@supabase/ssr';
import type { Request, Response } from 'express';

/**
 * Server-only Supabase configuration & clients.
 * NEVER import this module into browser/client components.
 */

export function getPublicSupabaseUrl(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
}

export function getPublicSupabasePublishableKey(): string {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  );
}

export function getSupabaseSecretKey(): string {
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
}

export function getMissingServerSupabaseEnvVars(): string[] {
  const missing: string[] = [];
  if (!getPublicSupabaseUrl()) missing.push('NEXT_PUBLIC_SUPABASE_URL');
  if (!getPublicSupabasePublishableKey()) missing.push('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
  if (!getSupabaseSecretKey()) missing.push('SUPABASE_SECRET_KEY');
  return missing;
}

export function isServerSupabaseConfigured(): boolean {
  return getMissingServerSupabaseEnvVars().length === 0;
}

/**
 * Privileged server-only Supabase admin client using SUPABASE_SECRET_KEY.
 * Use ONLY for verified server tasks (JWT verification, signed storage URLs, admin actions).
 */
export function createSupabaseAdminClient(): SupabaseClient {
  const url = getPublicSupabaseUrl();
  const secretKey = getSupabaseSecretKey();

  if (!url || !secretKey) {
    const missing = getMissingServerSupabaseEnvVars();
    throw new Error(
      `Supabase server client not configured. Missing environment variables: ${missing.join(', ')}`,
    );
  }

  return createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Per-request RLS-enforced Supabase client scoped to the authenticated user's JWT.
 * Ensures PostgreSQL Row-Level Security policies apply to queries made via PostgREST/Storage.
 */
export function createSupabaseUserClient(accessToken: string): SupabaseClient {
  const url = getPublicSupabaseUrl();
  const publishableKey = getPublicSupabasePublishableKey();

  if (!url || !publishableKey) {
    throw new Error('Supabase public URL or publishable key is not configured.');
  }

  return createClient(url, publishableKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * SSR cookie-based Supabase client using @supabase/ssr for Express route handlers / OAuth callbacks.
 */
export function createSupabaseSsrServerClient(req: Request, res: Response): SupabaseClient {
  const url = getPublicSupabaseUrl();
  const publishableKey = getPublicSupabasePublishableKey();

  if (!url || !publishableKey) {
    throw new Error('Supabase public URL or publishable key is not configured.');
  }

  return createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return parseCookieHeader(req.headers.cookie ?? '').map((c) => ({
          name: c.name,
          value: c.value ?? '',
        }));
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          res.appendHeader(
            'Set-Cookie',
            serializeCookieHeader(name, value, {
              ...options,
              httpOnly: true,
              secure: true,
              sameSite: 'none',
            }),
          );
        });
      },
    },
  });
}
