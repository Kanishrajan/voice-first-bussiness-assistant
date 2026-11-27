import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  buildAuthCallbackUrl,
  buildPasswordResetRedirectUrl,
  formatAuthErrorMessage,
  isLocalhostOrigin,
  parseAuthCallbackParams,
  resolveAppBaseUrl,
  sanitizeNextPath,
} from '../src/lib/auth/redirects.ts';

const PROD_URL = 'https://voice-first-bussiness-assistant.vercel.app';

describe('Production Auth Redirects & Callback Architecture', () => {
  it('uses NEXT_PUBLIC_APP_URL and NEXT_PUBLIC_SITE_URL in production and ignores localhost', () => {
    expect(
      resolveAppBaseUrl({
        envAppUrl: PROD_URL,
        browserOrigin: 'http://localhost:3000',
        isDev: false,
      }),
    ).toBe(PROD_URL);

    expect(
      resolveAppBaseUrl({
        envSiteUrl: PROD_URL,
        browserOrigin: 'http://localhost:3000',
        isDev: false,
      }),
    ).toBe(PROD_URL);

    // Even if localhost is mistakenly passed into env in production, strip it and use production URL
    expect(
      resolveAppBaseUrl({
        envAppUrl: 'http://localhost:3000',
        browserOrigin: 'http://localhost:3000',
        isDev: false,
      }),
    ).toBe(PROD_URL);
  });

  it('preserves localhost only in local development', () => {
    expect(
      resolveAppBaseUrl({
        browserOrigin: 'http://localhost:3000',
        isDev: true,
      }),
    ).toBe('http://localhost:3000');

    expect(
      resolveAppBaseUrl({
        envAppUrl: 'http://localhost:3000',
        isDev: true,
      }),
    ).toBe('http://localhost:3000');

    expect(isLocalhostOrigin('http://localhost:3000')).toBe(true);
    expect(isLocalhostOrigin(PROD_URL)).toBe(false);
  });

  it('builds production emailRedirectTo and OAuth callback URLs without localhost', () => {
    const signupRedirect = buildAuthCallbackUrl('/dashboard', {
      envAppUrl: PROD_URL,
      isDev: false,
    });
    expect(signupRedirect).toBe(`${PROD_URL}/auth/callback`);

    const resetRedirect = buildPasswordResetRedirectUrl({
      envSiteUrl: PROD_URL,
      isDev: false,
    });
    expect(resetRedirect).toBe(
      `${PROD_URL}/auth/callback?type=recovery&next=%2Freset-password`,
    );
  });

  it('sanitizes next redirect paths to prevent open redirects', () => {
    expect(sanitizeNextPath('/dashboard')).toBe('/dashboard');
    expect(sanitizeNextPath('/reset-password')).toBe('/reset-password');
    expect(sanitizeNextPath('https://evil.com')).toBe('/dashboard');
    expect(sanitizeNextPath('//evil.com')).toBe('/dashboard');
    expect(sanitizeNextPath(null)).toBe('/dashboard');
  });

  it('parses PKCE code, token_hash OTP, recovery params, and error params from search and hash', () => {
    const pkce = parseAuthCallbackParams('?code=pkce-auth-code-123');
    expect(pkce.code).toBe('pkce-auth-code-123');
    expect(pkce.next).toBe('/dashboard');
    expect(pkce.error).toBeNull();

    const recovery = parseAuthCallbackParams('?code=rec-456&type=recovery&next=/reset-password');
    expect(recovery.code).toBe('rec-456');
    expect(recovery.type).toBe('recovery');
    expect(recovery.next).toBe('/reset-password');

    const otp = parseAuthCallbackParams('?token_hash=hash-xyz&type=signup');
    expect(otp.tokenHash).toBe('hash-xyz');
    expect(otp.type).toBe('signup');
    expect(otp.next).toBe('/dashboard');

    const expiredHash = parseAuthCallbackParams(
      '',
      '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
    );
    expect(expiredHash.error).toBe('access_denied');
    expect(expiredHash.errorCode).toBe('otp_expired');
    expect(
      formatAuthErrorMessage({
        error: expiredHash.error,
        errorCode: expiredHash.errorCode,
        errorDescription: expiredHash.errorDescription,
      }),
    ).toMatch(/expired or was already used/i);

    expect(
      formatAuthErrorMessage({
        errorDescription: 'both auth code and code verifier should be non-empty',
      }),
    ).toMatch(/same browser/i);

    expect(
      formatAuthErrorMessage({
        errorCode: 'bad_code',
        errorDescription: 'Invalid auth code',
      }),
    ).toMatch(/invalid or has already been redeemed/i);
  });

  it('supports full registration, PKCE email confirmation, login, password reset, and logout flow', async () => {
    const sessionState: {
      current: { access_token: string; user: { id: string; email: string } } | null;
    } = { current: null };

    const mockAuth = {
      signUp: vi.fn(async ({ email, options }) => {
        expect(options.emailRedirectTo).toBe(`${PROD_URL}/auth/callback`);
        return { data: { user: { id: 'usr-1', email }, session: null }, error: null };
      }),
      exchangeCodeForSession: vi.fn(async (code: string) => {
        if (code !== 'valid-pkce-code') {
          return { data: { session: null }, error: { message: 'Invalid auth code' } };
        }
        sessionState.current = {
          access_token: 'jwt-session-token',
          user: { id: 'usr-1', email: 'artisan@madurai.in' },
        };
        return { data: { session: sessionState.current }, error: null };
      }),
      signInWithPassword: vi.fn(async ({ email, password }) => {
        if (password !== 'StrongPass123!') {
          return { data: { session: null }, error: { message: 'Invalid login credentials' } };
        }
        sessionState.current = { access_token: 'jwt-login-token', user: { id: 'usr-1', email } };
        return { data: { session: sessionState.current }, error: null };
      }),
      resetPasswordForEmail: vi.fn(async (_email: string, options: { redirectTo: string }) => {
        expect(options.redirectTo).toBe(
          `${PROD_URL}/auth/callback?type=recovery&next=%2Freset-password`,
        );
        return { data: {}, error: null };
      }),
      updateUser: vi.fn(async ({ password }: { password: string }) => {
        if (!sessionState.current) {
          return { data: { user: null }, error: { message: 'Auth session missing' } };
        }
        expect(password.length).toBeGreaterThanOrEqual(8);
        return { data: { user: sessionState.current.user }, error: null };
      }),
      signOut: vi.fn(async () => {
        sessionState.current = null;
        return { error: null };
      }),
    };

    // 1. Registration with production emailRedirectTo
    const signUpRes = await mockAuth.signUp({
      email: 'artisan@madurai.in',
      password: 'StrongPass123!',
      options: {
        emailRedirectTo: buildAuthCallbackUrl('/dashboard', { envAppUrl: PROD_URL, isDev: false }),
      },
    });
    expect(signUpRes.error).toBeNull();
    expect(signUpRes.data.session).toBeNull();

    // 2. Email confirmation PKCE callback exchange establishes session
    const badExchange = await mockAuth.exchangeCodeForSession('expired-or-bad-code');
    expect(badExchange.error).toBeTruthy();
    expect(sessionState.current).toBeNull();

    const goodExchange = await mockAuth.exchangeCodeForSession('valid-pkce-code');
    expect(goodExchange.error).toBeNull();
    expect(goodExchange.data.session?.access_token).toBe('jwt-session-token');

    // 3. Logout clears session
    await mockAuth.signOut();
    expect(sessionState.current).toBeNull();

    // 4. Login establishes session
    const loginRes = await mockAuth.signInWithPassword({
      email: 'artisan@madurai.in',
      password: 'StrongPass123!',
    });
    expect(loginRes.error).toBeNull();
    expect(sessionState.current?.access_token).toBe('jwt-login-token');

    // 5. Password reset request uses production recovery callback & updates user password
    const resetReq = await mockAuth.resetPasswordForEmail('artisan@madurai.in', {
      redirectTo: buildPasswordResetRedirectUrl({ envSiteUrl: PROD_URL, isDev: false }),
    });
    expect(resetReq.error).toBeNull();

    const updateRes = await mockAuth.updateUser({ password: 'NewStrongPassword456!' });
    expect(updateRes.error).toBeNull();
  });

  it('contains no hardcoded localhost redirects in auth code and maintains single client & callback route', () => {
    const authPages = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/auth/AuthPages.tsx'),
      'utf8',
    );
    expect(authPages).not.toContain('localhost');
    expect(authPages).not.toContain('window.location.origin');

    const supabaseClient = fs.readFileSync(
      path.resolve(process.cwd(), 'src/lib/supabase/client.ts'),
      'utf8',
    );
    expect(supabaseClient.match(/createBrowserClient\(/g)?.length).toBe(1);

    const appTsx = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    expect(appTsx.match(/path="\/auth\/callback"/g)?.length).toBe(1);

    const vercelConfig = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8'),
    );
    expect(vercelConfig.rewrites).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ destination: '/api' }),
        expect.objectContaining({ destination: '/index.html' }),
      ]),
    );
  });
});
