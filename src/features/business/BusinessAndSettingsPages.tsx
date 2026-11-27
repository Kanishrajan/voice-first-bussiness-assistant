import React, { useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import {
  BrutalistButton,
  BrutalistPanel,
  SectionHeader,
  StatusNotice,
} from '../../components/ui/BrutalistUI';
import { useAuth } from '../../lib/auth/AuthContext';
import { apiFetch } from '../../lib/api/client';

export function BusinessProfilePage() {
  const { session, activeBusinessId, workspace, refreshWorkspace } = useAuth();
  const biz = workspace?.business;
  const [name, setName] = useState(biz?.name || '');
  const [businessType, setBusinessType] = useState(biz?.businessType || 'Artisan Workshop');
  const [category, setCategory] = useState(biz?.category || 'Handmade products');
  const [city, setCity] = useState(biz?.city || '');
  const [stateName, setStateName] = useState(biz?.state || 'Tamil Nadu');
  const [phone, setPhone] = useState(biz?.phone || '');
  const [locationConsent, setLocationConsent] = useState(biz?.locationConsent ?? false);
  const [address, setAddress] = useState(biz?.address || '');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !activeBusinessId) {
      setFeedback({ tone: 'error', msg: 'Sign in to update your persistent business profile.' });
      return;
    }
    try {
      await apiFetch('/api/business', {
        method: 'PATCH',
        accessToken: session.access_token,
        businessId: activeBusinessId,
        body: JSON.stringify({
          name,
          businessType,
          category,
          city,
          state: stateName,
          phone,
          locationConsent,
          address: locationConsent ? address : null,
          preferredLanguage: biz?.preferredLanguage || 'ta-en',
        }),
      });
      setFeedback({ tone: 'success', msg: 'Saved business profile.' });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Save failed' });
    }
  };

  return (
    <AppShell>
      <SectionHeader
        title="Business Profile"
        subtitle="Manage your workshop identity, currency (INR), and privacy-controlled location details."
      />
      {feedback && (
        <StatusNotice
          tone={feedback.tone}
          title={feedback.tone === 'success' ? 'Saved' : 'Notice'}
          message={feedback.msg}
        />
      )}
      <BrutalistPanel className="max-w-2xl">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-bold mb-1">Business Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1">Business Type</label>
              <input
                type="text"
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Category</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <label className="flex items-start gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={locationConsent}
              onChange={(e) => setLocationConsent(e.target.checked)}
              className="mt-0.5"
            />
            <span>Consent to store workshop street address for private supplier mapping</span>
          </label>
          {locationConsent && (
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Workshop street address"
              className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
            />
          )}
          <BrutalistButton type="submit">Save Profile</BrutalistButton>
        </form>
      </BrutalistPanel>
    </AppShell>
  );
}

export function SettingsPage() {
  const { user, health, workspace, refreshHealth } = useAuth();

  return (
    <AppShell>
      <SectionHeader
        title="Settings, Security & Integrations"
        subtitle="Inspect live Supabase, PostgreSQL, Gemini AI, and Storage integration status."
        action={
          <BrutalistButton type="button" size="sm" variant="secondary" onClick={() => void refreshHealth()}>
            Refresh Status
          </BrutalistButton>
        }
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <BrutalistPanel className="space-y-3">
          <h2 className="text-lg font-bold">Account &amp; Role</h2>
          <p className="text-sm">Email: {user?.email || 'Not signed in (Demo Preview)'}</p>
          <p className="text-sm">Role: {workspace?.role || 'Sample Viewer'}</p>
          <p className="text-xs text-[#4A4A45]">
            PostgreSQL Row-Level Security (RLS) is enabled across all 21 business tables and private
            Storage buckets.
          </p>
        </BrutalistPanel>

        <BrutalistPanel className="space-y-3">
          <h2 className="text-lg font-bold">Backend Integration Status</h2>
          <ul className="space-y-2 text-sm">
            <li>Supabase Browser Auth: {health?.integrations.supabaseBrowser ? 'Connected' : 'Configuration needed'}</li>
            <li>Supabase Server Secret Client: {health?.integrations.supabaseServer ? 'Connected' : 'Configuration needed'}</li>
            <li>Drizzle ORM + PostgreSQL: {health?.integrations.database ? 'Connected' : 'Configuration needed'}</li>
            <li>Gemini AI &amp; Voice: {health?.integrations.geminiAi ? 'Connected' : 'Configuration needed'}</li>
          </ul>
          {(health?.missingEnvVars.length ?? 0) > 0 && (
            <StatusNotice
              tone="warning"
              title="Missing Environment Variables"
              message={`Add ${health!.missingEnvVars.join(', ')} in Vercel Project Settings > Environment Variables (and redeploy), AI Studio Secrets, or .env. Ensure DATABASE_URL replaces [YOUR-DATABASE-PASSWORD] with your real database password.`}
            />
          )}
        </BrutalistPanel>
      </div>
    </AppShell>
  );
}
