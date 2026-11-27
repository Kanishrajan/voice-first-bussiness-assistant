/**
 * Production-safe Supabase Auth redirect URL resolver and callback parameter parser.
 *
 * Priority in production:
 *   1. Configured NEXT_PUBLIC_APP_URL or NEXT_PUBLIC_SITE_URL (never localhost in production)
 *   2. Runtime browser origin (only if non-localhost in production, or localhost in development)
 */

export interface AuthUrlResolutionConfig {
  envAppUrl?: string;
  envSiteUrl?: string;
  runtimeAppUrl?: string;
  browserOrigin?: string;
  isDev?: boolean;
}

export function isLocalhostOrigin(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

export function sanitizeOriginUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function resolveAppBaseUrl(config: AuthUrlResolutionConfig = {}): string {
  const isDev =
    config.isDev ??
    (typeof import.meta !== 'undefined' && Boolean(import.meta.env?.DEV));

  const configuredCandidates = [
    config.envAppUrl,
    config.envSiteUrl,
    config.runtimeAppUrl,
    typeof import.meta !== 'undefined' ? import.meta.env?.NEXT_PUBLIC_APP_URL : undefined,
    typeof import.meta !== 'undefined' ? import.meta.env?.NEXT_PUBLIC_SITE_URL : undefined,
    typeof import.meta !== 'undefined' ? import.meta.env?.VITE_APP_URL : undefined,
  ];

  for (const candidate of configuredCandidates) {
    const clean = sanitizeOriginUrl(candidate);
    if (!clean) continue;
    // Never use hardcoded localhost in production builds
    if (!isDev && isLocalhostOrigin(clean)) {
      continue;
    }
    return clean;
  }

  const browserOrigin = sanitizeOriginUrl(
    config.browserOrigin ??
      (typeof window !== 'undefined' ? window.location.origin : undefined),
  );

  if (browserOrigin) {
    if (isDev || !isLocalhostOrigin(browserOrigin)) {
      return browserOrigin;
    }
  }

  return 'https://voice-first-bussiness-assistant.vercel.app';
}

export function sanitizeNextPath(nextPath?: string | null, fallback = '/dashboard'): string {
  if (!nextPath) return fallback;
  const trimmed = nextPath.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return fallback;
  }
  return trimmed;
}

export function buildAuthCallbackUrl(
  nextPath = '/dashboard',
  config?: AuthUrlResolutionConfig,
): string {
  const baseUrl = resolveAppBaseUrl(config);
  const safeNext = sanitizeNextPath(nextPath, '/dashboard');
  const url = new URL('/auth/callback', baseUrl);
  if (safeNext !== '/dashboard') {
    url.searchParams.set('next', safeNext);
  }
  return url.toString();
}

export function buildPasswordResetRedirectUrl(config?: AuthUrlResolutionConfig): string {
  const baseUrl = resolveAppBaseUrl(config);
  const url = new URL('/auth/callback', baseUrl);
  url.searchParams.set('type', 'recovery');
  url.searchParams.set('next', '/reset-password');
  return url.toString();
}

export interface ParsedAuthCallbackParams {
  code: string | null;
  tokenHash: string | null;
  type: string | null;
  next: string;
  error: string | null;
  errorCode: string | null;
  errorDescription: string | null;
  hasImplicitTokens: boolean;
}

export function parseAuthCallbackParams(
  search: string,
  hash = '',
): ParsedAuthCallbackParams {
  const searchParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);

  const getParam = (key: string): string | null =>
    searchParams.get(key) || hashParams.get(key) || null;

  const rawType = getParam('type');
  const rawNext = getParam('next');
  const defaultNext = rawType === 'recovery' ? '/reset-password' : '/dashboard';

  return {
    code: searchParams.get('code'),
    tokenHash: getParam('token_hash'),
    type: rawType,
    next: sanitizeNextPath(rawNext, defaultNext),
    error: getParam('error'),
    errorCode: getParam('error_code'),
    errorDescription: getParam('error_description'),
    hasImplicitTokens: Boolean(hashParams.get('access_token') && hashParams.get('refresh_token')),
  };
}

export function formatAuthErrorMessage(params: {
  error?: string | null;
  errorCode?: string | null;
  errorDescription?: string | null;
  fallbackMessage?: string;
}): string {
  const combined = `${params.errorCode || ''} ${params.error || ''} ${params.errorDescription || ''}`.toLowerCase();

  if (combined.includes('otp_expired') || combined.includes('expired')) {
    return 'This confirmation or recovery link has expired or was already used. Please request a new link below.';
  }
  if (combined.includes('pkce') || combined.includes('code verifier')) {
    return 'Verification must be completed in the same browser where you started sign-in, or request a fresh confirmation email.';
  }
  if (combined.includes('invalid') || combined.includes('bad_code') || combined.includes('token')) {
    return 'This verification code is invalid or has already been redeemed. Please request a fresh link or sign in.';
  }
  if (combined.includes('access_denied')) {
    return 'Sign-in was cancelled or denied. You can try again below.';
  }
  if (params.errorDescription) {
    return params.errorDescription.replace(/\+/g, ' ');
  }
  if (params.error) {
    return params.error;
  }
  return params.fallbackMessage || 'Authentication verification failed. Please try again.';
}
