import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { BrutalistButton, BrutalistPanel, StatusNotice } from '../../components/ui/BrutalistUI';
import {
  getMissingBrowserSupabaseEnvVars,
  getSupabaseBrowserClient,
} from '../../lib/supabase/client';
import { useAuth } from '../../lib/auth/AuthContext';

export function LoginPage() {
  const navigate = useNavigate();
  const { session, enterDemoMode } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (session) navigate('/dashboard');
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
    const { error: authErr } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (authErr) {
      setError(authErr.message);
      return;
    }
    navigate('/dashboard');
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
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (oauthErr) {
      setBusy(false);
      setError(oauthErr.message);
    }
  };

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
                title="Supabase Credentials Missing"
                message={`Set ${missingVars.join(' and ')} to enable live Supabase login.`}
              />
            </div>
          )}

          {error && (
            <div className="mt-4">
              <StatusNotice tone="error" title="Sign-In Failed" message={error} />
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
    const { data, error: signUpErr } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    setBusy(false);
    if (signUpErr) {
      setError(signUpErr.message);
      return;
    }
    if (data.session) {
      navigate('/onboarding');
    } else {
      setSuccessMsg(
        'Account created! Please check your email inbox to verify your email address before signing in.',
      );
    }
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
                title="Supabase Credentials Missing"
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
            <div className="mt-4">
              <StatusNotice tone="success" title="Verify Your Email" message={successMsg} />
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
    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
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
        </BrutalistPanel>
      </div>
    </PublicLayout>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const supabase = getSupabaseBrowserClient();

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    navigate('/dashboard');
  };

  return (
    <PublicLayout>
      <div className="max-w-md mx-auto px-4 py-14">
        <BrutalistPanel>
          <h1 className="font-display text-2xl font-extrabold text-[#171717]">Set New Password</h1>
          {error && <div className="mt-4"><StatusNotice tone="error" title="Error" message={error} /></div>}
          <form onSubmit={handleUpdate} className="space-y-4 mt-6">
            <div>
              <label htmlFor="new-pw" className="block text-xs font-bold mb-1">New Password (min 8 chars)</label>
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
            <BrutalistButton type="submit" disabled={busy || !supabase} className="w-full">
              {busy ? 'Updating...' : 'Update Password'}
            </BrutalistButton>
          </form>
        </BrutalistPanel>
      </div>
    </PublicLayout>
  );
}

export function AuthCallbackPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function exchange() {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        setError('Supabase client unavailable.');
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      if (code) {
        const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeErr) {
          setError(exchangeErr.message);
          return;
        }
      }
      navigate('/dashboard', { replace: true });
    }
    void exchange();
  }, [navigate]);

  return (
    <PublicLayout>
      <div className="max-w-md mx-auto px-4 py-16">
        <BrutalistPanel>
          <h1 className="font-display text-xl font-bold">Completing Sign-In...</h1>
          {error ? (
            <div className="mt-4">
              <StatusNotice tone="error" title="OAuth Callback Error" message={error} />
            </div>
          ) : (
            <p className="text-sm text-[#4A4A45] mt-2">
              Verifying your Supabase session and loading your business workspace.
            </p>
          )}
        </BrutalistPanel>
      </div>
    </PublicLayout>
  );
}
