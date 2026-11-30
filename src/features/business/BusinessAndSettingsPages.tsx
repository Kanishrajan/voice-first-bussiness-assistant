import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, FileText, Trash2, Upload } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import {
  BrutalistButton,
  BrutalistPanel,
  SectionHeader,
  StatusNotice,
} from '../../components/ui/BrutalistUI';
import { useAuth } from '../../lib/auth/AuthContext';
import { apiFetch } from '../../lib/api/client';
import type { LanguageCode, StorageDocumentItem } from '../../types/voicefirst';

export function BusinessProfilePage() {
  const { session, activeBusinessId, workspace, refreshWorkspace } = useAuth();
  const biz = workspace?.business;
  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState('Artisan Workshop');
  const [category, setCategory] = useState('Handmade products');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Tamil Nadu');
  const [phone, setPhone] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>('ta-en');
  const [gstRegistered, setGstRegistered] = useState(false);
  const [gstNumber, setGstNumber] = useState('');
  const [locationConsent, setLocationConsent] = useState(false);
  const [address, setAddress] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);

  const [documents, setDocuments] = useState<StorageDocumentItem[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);

  useEffect(() => {
    if (!biz) return;
    setName(biz.name || '');
    setBusinessType(biz.businessType || 'Artisan Workshop');
    setCategory(biz.category || 'Handmade products');
    setCity(biz.city || '');
    setStateName(biz.state || 'Tamil Nadu');
    setPhone(biz.phone || '');
    setPreferredLanguage((biz.preferredLanguage as LanguageCode) || 'ta-en');
    setGstRegistered(Boolean(biz.gstRegistered));
    setGstNumber(biz.gstNumber || '');
    setLocationConsent(Boolean(biz.locationConsent));
    setAddress(biz.address || '');
  }, [biz]);

  const loadDocuments = useCallback(async () => {
    if (!session || !activeBusinessId) {
      setDocuments([]);
      return;
    }
    setDocsLoading(true);
    try {
      const res = await apiFetch<{ documents: StorageDocumentItem[] }>('/api/storage/documents', {
        accessToken: session.access_token,
        businessId: activeBusinessId,
      });
      setDocuments(res.documents ?? []);
    } catch {
      setDocuments([]);
    } finally {
      setDocsLoading(false);
    }
  }, [session, activeBusinessId]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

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
          preferredLanguage,
          gstRegistered,
          gstNumber: gstRegistered ? gstNumber || null : null,
          locationConsent,
          address: locationConsent ? address : null,
        }),
      });
      setFeedback({ tone: 'success', msg: 'Saved business profile & settings.' });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Save failed' });
    }
  };

  const handleDocumentUpload = async (file: File) => {
    if (!session || !activeBusinessId) {
      setFeedback({ tone: 'error', msg: 'Sign in to upload documents to private Supabase Storage.' });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setFeedback({ tone: 'error', msg: 'Document must be under 10 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64Data = String(reader.result || '').split(',')[1] || '';
      try {
        await apiFetch('/api/storage/upload', {
          method: 'POST',
          accessToken: session.access_token,
          businessId: activeBusinessId,
          body: JSON.stringify({
            bucket: 'business-documents',
            fileName: file.name,
            mimeType: file.type,
            base64Data,
          }),
        });
        setFeedback({ tone: 'success', msg: `Uploaded "${file.name}" to private business-documents vault.` });
        await loadDocuments();
      } catch (err) {
        setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Document upload failed' });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteDocument = async (storagePath: string) => {
    if (!session || !activeBusinessId) return;
    try {
      await apiFetch('/api/storage/object', {
        method: 'DELETE',
        accessToken: session.access_token,
        businessId: activeBusinessId,
        body: JSON.stringify({ bucket: 'business-documents', storagePath }),
      });
      setFeedback({ tone: 'success', msg: 'Removed document from private storage.' });
      await loadDocuments();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Delete failed' });
    }
  };

  return (
    <AppShell>
      <SectionHeader
        title="Business Profile & Document Vault"
        subtitle="Manage your workshop identity, INR & GST settings, voice language, and private business documents."
      />
      {feedback && (
        <StatusNotice
          tone={feedback.tone}
          title={feedback.tone === 'success' ? 'Saved' : 'Notice'}
          message={feedback.msg}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <BrutalistPanel className="lg:col-span-7">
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
                <label className="block text-xs font-bold mb-1">State</label>
                <input
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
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
              <div>
                <label className="block text-xs font-bold mb-1">Preferred Voice Language</label>
                <select
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
                  className="w-full border-2 border-[#171717] bg-white px-3 py-2 text-sm"
                >
                  <option value="ta-en">Tamil + English (Tanglish)</option>
                  <option value="ta">Tamil</option>
                  <option value="en">English (India)</option>
                  <option value="hi-en">Hindi + English (Hinglish)</option>
                  <option value="hi">Hindi</option>
                  <option value="te">Telugu</option>
                  <option value="ml">Malayalam</option>
                  <option value="kn">Kannada</option>
                </select>
              </div>
            </div>

            <div className="border-t border-[#171717]/15 pt-3 space-y-2">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={gstRegistered}
                  onChange={(e) => setGstRegistered(e.target.checked)}
                />
                <span>GST Registered Business</span>
              </label>
              {gstRegistered && (
                <input
                  type="text"
                  value={gstNumber}
                  onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                  placeholder="GSTIN (e.g. 33AABCU9603R1ZM)"
                  className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono"
                />
              )}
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

        <BrutalistPanel className="lg:col-span-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">Private Business Documents</h2>
              <p className="text-xs text-[#4A4A45] mt-0.5">
                Stored in the private <code className="font-mono">business-documents</code> Supabase bucket with signed URLs.
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border-2 border-[#171717] bg-white text-xs font-bold cursor-pointer hover:bg-[#EEECE5] shrink-0">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload</span>
              <input
                type="file"
                accept="application/pdf,image/jpeg,image/png"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleDocumentUpload(file);
                }}
              />
            </label>
          </div>

          {!session || !activeBusinessId ? (
            <p className="text-xs text-[#4A4A45]">
              Sign in with your Supabase workspace to upload invoices, Udyam certificates, or GST documents.
            </p>
          ) : docsLoading ? (
            <p className="text-xs text-[#4A4A45]">Loading private documents...</p>
          ) : documents.length === 0 ? (
            <p className="text-xs text-[#4A4A45] border-2 border-dashed border-[#171717]/25 p-4">
              No documents uploaded yet. Accepted formats: PDF, JPG, PNG (up to 10 MB).
            </p>
          ) : (
            <div className="space-y-2">
              {documents.map((doc) => (
                <div
                  key={doc.storagePath}
                  className="flex items-center justify-between gap-2 border-2 border-[#171717] bg-[#F8F7F2] p-2.5 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 shrink-0 text-[#252A52]" />
                    <span className="font-semibold truncate">{doc.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {doc.signedUrl && (
                      <a
                        href={doc.signedUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-[#252A52] underline"
                      >
                        Open <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      aria-label={`Delete ${doc.name}`}
                      onClick={() => void handleDeleteDocument(doc.storagePath)}
                      className="p-1 text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </BrutalistPanel>
      </div>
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
            PostgreSQL Row-Level Security (RLS) and server-side RBAC protect all 35 Supabase
            PostgreSQL tables and private Storage buckets.
          </p>
        </BrutalistPanel>

        <BrutalistPanel className="space-y-3">
          <h2 className="text-lg font-bold">Backend Integration Status</h2>
          <ul className="space-y-2 text-sm">
            <li>Supabase Browser Auth: {health?.integrations.supabaseBrowser ? 'Connected' : 'Configuration needed'}</li>
            <li>Supabase Server Secret Client: {health?.integrations.supabaseServer ? 'Connected' : 'Configuration needed'}</li>
            <li>Drizzle ORM + PostgreSQL: {health?.integrations.database ? 'Connected (Verified)' : 'Configuration / Migration needed'}</li>
            <li>Gemini AI &amp; Voice: {health?.integrations.geminiAi ? 'Connected' : 'Configuration needed'}</li>
            <li>Mapbox Interactive Map: {health?.integrations.mapsProvider ? 'Connected' : 'Optional (Token not set)'}</li>
          </ul>
          {health?.databaseDiagnostic?.errorMessage && (
            <StatusNotice
              tone="error"
              title="PostgreSQL / Profiles Schema Verification Failed"
              message={health.databaseDiagnostic.errorMessage}
            />
          )}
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
