import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { EmailOtpType } from '@supabase/supabase-js';
import { PublicLayout } from '../../components/layout/PublicLayout';
import {
  BrutalistButton,
  BrutalistPanel,
  LoadingSpinner,
  StatusNotice,
} from '../../components/ui/BrutalistUI';
import {
  getEnvSupabaseConfig,
  getMissingBrowserSupabaseEnvVars,
  getSupabaseBrowserClient,
} from '../../lib/supabase/client';
import { useAuth } from '../../lib/auth/AuthContext';
import {
  buildAuthCallbackUrl,
  buildPasswordResetRedirectUrl,
  formatAuthErrorMessage,
  parseAuthCallbackParams,
} from '../../lib/auth/redirects';

function getAuthUrlConfig() {
  const envCfg = getEnvSupabaseConfig();
  return {
    envAppUrl: import.meta.env.NEXT_PUBLIC_APP_URL,
    envSiteUrl: import.meta.env.NEXT_PUBLIC_SITE_URL,
    runtimeAppUrl: envCfg.appUrl,
  };
}

const VALID_EMAIL_OTP_TYPES = new Set<EmailOtpType>([
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
]);

function normalizeEmailOtpType(rawType: string | null): EmailOtpType {
  if (rawType && VALID_EMAIL_OTP_TYPES.has(rawType as EmailOtpType)) {
    return rawType as EmailOtpType;
  }
  return 'signup';
}

export function LoginPage() {
  const navigate = useNavigate();
  const { session, enterDemoMode } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (session) navigate('/dashboard', { replace: true });
  }, [session, navigate]);

  const supabase = getSupabaseBrowserClient();
  const missingVars = getMissingBrowserSupabaseEnvVars();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setError(`Supabase Auth is not configured (${missingVars.join(', ')}).`);
      return;
    }
    setBusy(true);
    setError(null);
    setResendSuccess(null);
    const { error: authErr } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (authErr) {
      setError(authErr.message);
      return;
    }
    navigate('/dashboard', { replace: true });
  };

  const handleResendConfirmation = async () => {
    if (!supabase || !email.trim()) return;
    setResending(true);
    setError(null);
    setResendSuccess(null);
    const { error: resendErr } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: {
        emailRedirectTo: buildAuthCallbackUrl('/dashboard', getAuthUrlConfig()),
      },
    });
    setResending(false);
    if (resendErr) {
      setError(resendErr.message);
      return;
    }
    setResendSuccess('A new confirmation email has been sent. Please check your inbox.');
  };

  const handleGoogleLogin = async () => {
    if (!supabase) {
      setError(`Supabase Auth is not configured (${missingVars.join(', ')}).`);
      return;
    }
    setBusy(true);
    setError(null);
    const { error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: buildAuthCallbackUrl('/dashboard', getAuthUrlConfig()),
      },
    });
    if (oauthErr) {
      setBusy(false);
      setError(oauthErr.message);
    }
  };

  const showUnconfirmedResend = Boolean(
    error && error.toLowerCase().includes('not confirmed') && email.trim(),
  );

  return (
    <PublicLayout>
      <div className="max-w-md mx-auto px-4 py-14 space-y-6">
        <BrutalistPanel>
          <h1 className="font-display text-2xl font-extrabold text-[#171717]">Sign In to VoiceFirst</h1>
          <p className="text-sm text-[#4A4A45] mt-1">
            Access your business workspace, costing engine, and catalogues.
          </p>

          {!supabase && (
            <div className="mt-4">
              <StatusNotice
                tone="warning"
                title="Supabase configuration not set."
                message={`Set ${missingVars.join(' and ')} to enable live Supabase login. You can still preview the sample workshop below.`}
              />
            </div>
          )}

          {error && (
            <div className="mt-4 space-y-2">
              <StatusNotice tone="error" title="Sign-In Failed" message={error} />
              {showUnconfirmedResend && (
                <BrutalistButton
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={resending}
                  onClick={() => void handleResendConfirmation()}
                  className="w-full"
                >
                  {resending ? 'Sending confirmation...' : 'Resend Confirmation Email'}
                </BrutalistButton>
              )}
            </div>
          )}

          {resendSuccess && (
            <div className="mt-4">
              <StatusNotice tone="success" title="Confirmation Sent" message={resendSuccess} />
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4 mt-6">
            <div>
              <label htmlFor="login-email" className="block text-xs font-bold mb-1">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@maduraiworkshop.in"
                className="w-full border-2 border-[#171717] bg-white px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="login-password" className="text-xs font-bold">
                  Password
                </label>
                <Link to="/forgot-password" className="text-xs font-semibold text-[#252A52] hover:underline">
                  Forgot password?
                </Link>
              </div>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border-2 border-[#171717] bg-white px-3 py-2.5 text-sm"
              />
            </div>
            <BrutalistButton type="submit" disabled={busy || !supabase} className="w-full">
              {busy ? 'Signing in...' : 'Sign In'}
            </BrutalistButton>
          </form>

          <div className="my-5 border-t border-[#171717]/20 pt-5 space-y-3">
            <BrutalistButton
              type="button"
              variant="secondary"
              disabled={busy || !supabase}
              onClick={handleGoogleLogin}
              className="w-full"
            >
              Continue with Google
            </BrutalistButton>
            <BrutalistButton
              type="button"
              variant="accent"
              onClick={async () => {
                await enterDemoMode();
                navigate('/dashboard');
              }}
              className="w-full"
            >
              Preview Sample Workshop (Read-Only)
            </BrutalistButton>
          </div>

          <p className="text-xs text-[#4A4A45] text-center">
            New to VoiceFirst?{' '}
            <Link to="/register" className="font-bold text-[#171717] underline">
              Create an account
            </Link>
          </p>
        </BrutalistPanel>
      </div>
    </PublicLayout>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const supabase = getSupabaseBrowserClient();
  const missingVars = getMissingBrowserSupabaseEnvVars();

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setError(`Supabase Auth is not configured (${missingVars.join(', ')}).`);
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    const emailRedirectTo = buildAuthCallbackUrl('/dashboard', getAuthUrlConfig());
    const { data, error: signUpErr } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: fullName.trim() },
        emailRedirectTo,
      },
    });
    setBusy(false);
    if (signUpErr) {
      setError(signUpErr.message);
      return;
    }
    if (data.session) {
      navigate('/dashboard', { replace: true });
    } else {
      setSuccessMsg(
        'Account created! Please check your email inbox and click the verification link to open your VoiceFirst dashboard.',
      );
    }
  };

  const handleResend = async () => {
    if (!supabase || !email.trim()) return;
    setResending(true);
    setError(null);
    const { error: resendErr } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: {
        emailRedirectTo: buildAuthCallbackUrl('/dashboard', getAuthUrlConfig()),
      },
    });
    setResending(false);
    if (resendErr) {
      setError(resendErr.message);
      return;
    }
    setSuccessMsg('Confirmation email resent! Please check your inbox and spam folder.');
  };

  return (
    <PublicLayout>
      <div className="max-w-md mx-auto px-4 py-14">
        <BrutalistPanel>
          <h1 className="font-display text-2xl font-extrabold text-[#171717]">Create Your Account</h1>
          <p className="text-sm text-[#4A4A45] mt-1">
            Set up your secure VoiceFirst business workspace.
          </p>

          {!supabase && (
            <div className="mt-4">
              <StatusNotice
                tone="warning"
                title="Supabase configuration not set."
                message={`Set ${missingVars.join(' and ')} to enable registration.`}
              />
            </div>
          )}

          {error && (
            <div className="mt-4">
              <StatusNotice tone="error" title="Registration Error" message={error} />
            </div>
          )}

          {successMsg && (
            <div className="mt-4 space-y-3">
              <StatusNotice tone="success" title="Verify Your Email" message={successMsg} />
              <BrutalistButton
                type="button"
                size="sm"
                variant="secondary"
                disabled={resending}
                onClick={() => void handleResend()}
                className="w-full"
              >
                {resending ? 'Resending verification email...' : 'Resend Confirmation Email'}
              </BrutalistButton>
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-4 mt-6">
            <div>
              <label htmlFor="reg-name" className="block text-xs font-bold mb-1">
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Meenakshi Sundaram"
                className="w-full border-2 border-[#171717] bg-white px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="reg-email" className="block text-xs font-bold mb-1">
                Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@business.in"
                className="w-full border-2 border-[#171717] bg-white px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="reg-password" className="block text-xs font-bold mb-1">
                Password (min. 8 characters)
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border-2 border-[#171717] bg-white px-3 py-2.5 text-sm"
              />
            </div>
            <BrutalistButton type="submit" disabled={busy || !supabase} className="w-full">
              {busy ? 'Creating account...' : 'Create Account'}
            </BrutalistButton>
          </form>

          <p className="text-xs text-[#4A4A45] text-center mt-5">
            Already registered?{' '}
            <Link to="/login" className="font-bold text-[#171717] underline">
              Sign In
            </Link>
          </p>
        </BrutalistPanel>
      </div>
    </PublicLayout>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const supabase = getSupabaseBrowserClient();

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setError('Supabase Auth is not configured.');
      return;
    }
    setBusy(true);
    setError(null);
    setSent(false);
    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: buildPasswordResetRedirectUrl(getAuthUrlConfig()),
    });
    setBusy(false);
    if (resetErr) {
      setError(resetErr.message);
      return;
    }
    setSent(true);
  };

  return (
    <PublicLayout>
      <div className="max-w-md mx-auto px-4 py-14">
        <BrutalistPanel>
          <h1 className="font-display text-2xl font-extrabold text-[#171717]">Recover Password</h1>
          <p className="text-sm text-[#4A4A45] mt-1">
            We will send a secure password reset link via Supabase Auth.
          </p>
          {!supabase && (
            <div className="mt-4">
              <StatusNotice
                tone="warning"
                title="Supabase configuration not set."
                message="This feature requires API configuration (NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)."
              />
            </div>
          )}
          {error && <div className="mt-4"><StatusNotice tone="error" title="Error" message={error} /></div>}
          {sent && (
            <div className="mt-4">
              <StatusNotice
                tone="success"
                title="Reset Link Sent"
                message="Check your email inbox for the password recovery link."
              />
            </div>
          )}
          <form onSubmit={handleReset} className="space-y-4 mt-6">
            <div>
              <label htmlFor="fp-email" className="block text-xs font-bold mb-1">Email Address</label>
              <input
                id="fp-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full border-2 border-[#171717] bg-white px-3 py-2.5 text-sm"
              />
            </div>
            <BrutalistButton type="submit" disabled={busy || !supabase} className="w-full">
              {busy ? 'Sending...' : 'Send Recovery Email'}
            </BrutalistButton>
          </form>
          <p className="text-xs text-[#4A4A45] text-center mt-5">
            Remembered your password?{' '}
            <Link to="/login" className="font-bold text-[#171717] underline">
              Back to Sign In
            </Link>
          </p>
        </BrutalistPanel>
      </div>
    </PublicLayout>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const { loading: authLoading } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const supabase = getSupabaseBrowserClient();

  useEffect(() => {
    if (authLoading) return;
    let active = true;

    async function verifyRecoveryContext() {
      const client = getSupabaseBrowserClient();
      if (!client) {
        if (active) {
          setError('Supabase Auth is not configured.');
          setCheckingSession(false);
        }
        return;
      }

      const parsed = parseAuthCallbackParams(window.location.search, window.location.hash);
      if (parsed.error || parsed.errorCode || parsed.errorDescription) {
        if (active) {
          setError(
            formatAuthErrorMessage({
              error: parsed.error,
              errorCode: parsed.errorCode,
              errorDescription: parsed.errorDescription,
            }),
          );
          setCheckingSession(false);
        }
        return;
      }

      const {
        data: { session: currentSession },
      } = await client.auth.getSession();

      if (!currentSession && parsed.code) {
        const { data, error: exchangeErr } = await client.auth.exchangeCodeForSession(parsed.code);
        if (exchangeErr) {
          if (active) {
            setError(
              formatAuthErrorMessage({
                errorDescription: exchangeErr.message,
                fallbackMessage: 'Your password recovery link is invalid or has expired.',
              }),
            );
            setCheckingSession(false);
          }
          return;
        }
        if (active) {
          setHasRecoverySession(Boolean(data.session));
          setCheckingSession(false);
        }
        return;
      }

      if (!currentSession && parsed.tokenHash) {
        const { data, error: otpErr } = await client.auth.verifyOtp({
          token_hash: parsed.tokenHash,
          type: normalizeEmailOtpType(parsed.type || 'recovery'),
        });
        if (otpErr) {
          if (active) {
            setError(
              formatAuthErrorMessage({
                errorDescription: otpErr.message,
                fallbackMessage: 'Your password recovery link is invalid or has expired.',
              }),
            );
            setCheckingSession(false);
          }
          return;
        }
        if (active) {
          setHasRecoverySession(Boolean(data.session));
          setCheckingSession(false);
        }
        return;
      }

      if (active) {
        if (currentSession) {
          setHasRecoverySession(true);
        } else {
          setError(
            'Your password recovery session is missing or expired. Request a fresh reset email below.',
          );
        }
        setCheckingSession(false);
      }
    }

    void verifyRecoveryContext();
    return () => {
      active = false;
    };
  }, [authLoading]);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    setSuccess('Password updated successfully! Redirecting to your VoiceFirst dashboard...');
    navigate('/dashboard', { replace: true });
  };

  return (
    <PublicLayout>
      <div className="max-w-md mx-auto px-4 py-14">
        <BrutalistPanel>
          <h1 className="font-display text-2xl font-extrabold text-[#171717]">Set New Password</h1>
          {checkingSession ? (
            <div className="mt-4">
              <LoadingSpinner label="Verifying password recovery link..." />
            </div>
          ) : (
            <>
              {error && (
                <div className="mt-4 space-y-3">
                  <StatusNotice tone="error" title="Recovery Error" message={error} />
                  {!hasRecoverySession && (
                    <Link to="/forgot-password" className="block">
                      <BrutalistButton type="button" variant="secondary" className="w-full">
                        Request a New Reset Link
                      </BrutalistButton>
                    </Link>
                  )}
                </div>
              )}
              {success && (
                <div className="mt-4">
                  <StatusNotice tone="success" title="Password Updated" message={success} />
                </div>
              )}
              {hasRecoverySession && (
                <form onSubmit={handleUpdate} className="space-y-4 mt-6">
                  <div>
                    <label htmlFor="new-pw" className="block text-xs font-bold mb-1">
                      New Password (min 8 chars)
                    </label>
                    <input
                      id="new-pw"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full border-2 border-[#171717] bg-white px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="confirm-pw" className="block text-xs font-bold mb-1">
                      Confirm New Password
                    </label>
                    <input
                      id="confirm-pw"
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full border-2 border-[#171717] bg-white px-3 py-2.5 text-sm"
                    />
                  </div>
                  <BrutalistButton type="submit" disabled={busy || !supabase} className="w-full">
                    {busy ? 'Updating...' : 'Update Password'}
                  </BrutalistButton>
                </form>
              )}
            </>
          )}
        </BrutalistPanel>
      </div>
    </PublicLayout>
  );
}

export function AuthCallbackPage() {
  const navigate = useNavigate();
  const { loading: authLoading } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState(
    'Verifying your Supabase session and loading your business workspace.',
  );
  const [resendEmail, setResendEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const processedRef = useRef(false);

  useEffect(() => {
    if (authLoading || processedRef.current) return;
    processedRef.current = true;

    async function completeCallback() {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        setError('Supabase authentication client is not configured.');
        return;
      }

      const parsed = parseAuthCallbackParams(window.location.search, window.location.hash);

      // 1. Surface any explicit Supabase redirect errors (expired link, denied OAuth, invalid token)
      if (parsed.error || parsed.errorCode || parsed.errorDescription) {
        setError(
          formatAuthErrorMessage({
            error: parsed.error,
            errorCode: parsed.errorCode,
            errorDescription: parsed.errorDescription,
          }),
        );
        return;
      }

      // 2. If Supabase redirected with token_hash (OTP email verification / recovery)
      if (parsed.tokenHash) {
        setStatusMessage('Verifying email confirmation token...');
        const { data: otpData, error: otpErr } = await supabase.auth.verifyOtp({
          token_hash: parsed.tokenHash,
          type: normalizeEmailOtpType(parsed.type),
        });
        if (otpErr) {
          setError(
            formatAuthErrorMessage({
              errorCode: (otpErr as { code?: string }).code,
              errorDescription: otpErr.message,
              fallbackMessage: 'This confirmation link is invalid or has expired.',
            }),
          );
          return;
        }
        if (otpData.session) {
          navigate(parsed.next, { replace: true });
          return;
        }
      }

      // 3. Check session (covers both detectSessionInUrl auto-PKCE exchange and implicit hash tokens)
      const {
        data: { session: currentSession },
        error: sessionErr,
      } = await supabase.auth.getSession();

      if (sessionErr) {
        setError(
          formatAuthErrorMessage({
            errorDescription: sessionErr.message,
          }),
        );
        return;
      }

      if (currentSession) {
        navigate(parsed.next, { replace: true });
        return;
      }

      // 4. Explicitly exchange PKCE authorization code when not yet exchanged
      if (parsed.code) {
        setStatusMessage('Exchanging PKCE authorization code for a secure session...');
        const { data: exchangeData, error: exchangeErr } =
          await supabase.auth.exchangeCodeForSession(parsed.code);

        if (exchangeErr) {
          // If browser client detectSessionInUrl raced and already exchanged the verifier,
          // check if a valid session now exists before reporting failure.
          const {
            data: { session: racedSession },
          } = await supabase.auth.getSession();
          if (racedSession) {
            navigate(parsed.next, { replace: true });
            return;
          }
          setError(
            formatAuthErrorMessage({
              errorCode: (exchangeErr as { code?: string }).code,
              errorDescription: exchangeErr.message,
              fallbackMessage: 'Invalid or expired authorization code.',
            }),
          );
          return;
        }

        if (exchangeData.session) {
          navigate(parsed.next, { replace: true });
          return;
        }
      }

      // 5. Fallback if no session could be established
      setError(
        'No valid confirmation code or active session was found. The link may have expired or already been used.',
      );
    }

    void completeCallback();
  }, [authLoading, navigate]);

  const handleResendConfirmation = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !resendEmail.trim()) return;
    setResending(true);
    setResendMessage(null);
    const { error: resendErr } = await supabase.auth.resend({
      type: 'signup',
      email: resendEmail.trim(),
      options: {
        emailRedirectTo: buildAuthCallbackUrl('/dashboard', getAuthUrlConfig()),
      },
    });
    setResending(false);
    if (resendErr) {
      setError(resendErr.message);
      return;
    }
    setResendMessage('A fresh confirmation link has been sent to your email.');
  };

  return (
    <PublicLayout>
      <div className="max-w-md mx-auto px-4 py-16">
        <BrutalistPanel>
          <h1 className="font-display text-xl font-bold text-[#171717]">
            {error ? 'Authentication Verification Failed' : 'Completing Verification...'}
          </h1>
          {error ? (
            <div className="mt-4 space-y-4">
              <StatusNotice tone="error" title="Verification Error" message={error} />
              {resendMessage && (
                <StatusNotice tone="success" title="Email Sent" message={resendMessage} />
              )}
              <form onSubmit={handleResendConfirmation} className="space-y-3 border-t border-[#171717]/15 pt-4">
                <label htmlFor="resend-email" className="block text-xs font-bold">
                  Need a fresh email confirmation link?
                </label>
                <input
                  id="resend-email"
                  type="email"
                  required
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  placeholder="Enter your account email"
                  className="w-full border-2 border-[#171717] bg-white px-3 py-2 text-sm"
                />
                <BrutalistButton type="submit" size="sm" variant="secondary" disabled={resending} className="w-full">
                  {resending ? 'Sending...' : 'Resend Confirmation Email'}
                </BrutalistButton>
              </form>
              <div className="flex gap-2 pt-2">
                <Link to="/login" className="flex-1">
                  <BrutalistButton type="button" size="sm" variant="primary" className="w-full">
                    Back to Sign In
                  </BrutalistButton>
                </Link>
                <Link to="/forgot-password" className="flex-1">
                  <BrutalistButton type="button" size="sm" variant="secondary" className="w-full">
                    Reset Password
                  </BrutalistButton>
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-4">
              <LoadingSpinner label={statusMessage} />
            </div>
          )}
        </BrutalistPanel>
      </div>
    </PublicLayout>
  );
}

