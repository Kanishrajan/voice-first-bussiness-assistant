import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Mic } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import {
  BrutalistButton,
  BrutalistPanel,
  LoadingSpinner,
  StatusNotice,
} from '../../components/ui/BrutalistUI';
import { useAuth } from '../../lib/auth/AuthContext';
import { apiFetch } from '../../lib/api/client';
import { getSupabaseBrowserClient } from '../../lib/supabase/client';
import type { BusinessProfile, LanguageCode } from '../../types/voicefirst';

const LANGUAGES: Array<{ code: LanguageCode; label: string }> = [
  { code: 'ta-en', label: 'Tamil + English (Tanglish)' },
  { code: 'ta', label: 'Tamil (தமிழ்)' },
  { code: 'en', label: 'English' },
  { code: 'hi-en', label: 'Hindi + English (Hinglish)' },
  { code: 'hi', label: 'Hindi (हिन्दी)' },
  { code: 'te', label: 'Telugu (తెలుగు)' },
  { code: 'ml', label: 'Malayalam (മലയാളം)' },
  { code: 'kn', label: 'Kannada (ಕನ್ನಡ)' },
];

const CATEGORIES = [
  'Handmade products',
  'Food & Spices',
  'Handloom & Textiles',
  'Pottery & Terracotta',
  'Brass & Metalwork',
  'Local Retail & Provisions',
];

export function OnboardingPage() {
  const navigate = useNavigate();
  const { loading: authLoading, session, refreshWorkspace } = useAuth();
  const [step, setStep] = useState(1);
  const [language, setLanguage] = useState<LanguageCode>('ta-en');
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState('Artisan Workshop');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Tamil Nadu');
  const [address, setAddress] = useState('');
  const [locationConsent, setLocationConsent] = useState(false);
  const [category, setCategory] = useState('Handmade products');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSaveBusiness = async (goToAssistant: boolean) => {
    const supabase = getSupabaseBrowserClient();
    const freshSession = supabase
      ? (await supabase.auth.getSession()).data.session ?? session
      : session;

    if (!freshSession) {
      setError('Sign in first to create a persistent business workspace.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const result = await apiFetch<{ business: BusinessProfile }>('/api/businesses', {
        method: 'POST',
        accessToken: freshSession.access_token,
        body: JSON.stringify({
          name: businessName.trim() || 'My Local Business',
          businessType: businessType.trim() || 'Artisan Workshop',
          category,
          city: city.trim() || null,
          state: stateName.trim() || 'Tamil Nadu',
          address: locationConsent ? address.trim() || null : null,
          locationConsent,
          preferredLanguage: language,
        }),
      });

      if (!result?.business?.id) {
        throw new Error('Business creation did not return a valid workspace record.');
      }

      await refreshWorkspace(result.business.id);
      navigate(goToAssistant ? '/assistant' : '/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save business');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-2xl mx-auto px-4 py-12">
        <BrutalistPanel className="space-y-6">
          <div className="flex items-center justify-between border-b-2 border-[#171717] pb-4">
            <span className="font-mono text-xs font-bold text-[#252A52]">
              Onboarding Step {step} of 6
            </span>
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="text-xs font-semibold text-[#4A4A45] hover:text-[#171717] underline cursor-pointer"
            >
              Skip to Dashboard
            </button>
          </div>

          {authLoading ? (
            <LoadingSpinner label="Verifying your Supabase session..." />
          ) : !session ? (
            <StatusNotice
              tone="warning"
              title="Sign In Required to Save Business"
              message="Please sign in with your Supabase account before saving your business workspace."
              action={
                <BrutalistButton type="button" size="sm" onClick={() => navigate('/login')}>
                  Go to Sign In
                </BrutalistButton>
              }
            />
          ) : null}

          {error && <StatusNotice tone="error" title="Onboarding Error" message={error} />}

          {!authLoading && step === 1 && (
            <div className="space-y-4">
              <h1 className="font-display text-3xl font-extrabold">Welcome to VoiceFirst</h1>
              <p className="text-sm text-[#40403C] leading-relaxed">
                Let us set up your business profile in under two minutes. You can speak to the AI
                assistant to add your first product right after.
              </p>
              <BrutalistButton type="button" onClick={() => setStep(2)}>
                <span>Begin Setup</span>
                <ArrowRight className="w-4 h-4" />
              </BrutalistButton>
            </div>
          )}

          {!authLoading && step === 2 && (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold">Select Preferred Language</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => setLanguage(l.code)}
                    className={`p-3 text-left border-2 border-[#171717] text-sm font-semibold cursor-pointer ${
                      language === l.code ? 'bg-[#171717] text-white' : 'bg-white hover:bg-[#EEECE5]'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!authLoading && step === 3 && (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold">Business Name &amp; Type</h2>
              <div>
                <label className="block text-xs font-bold mb-1">Business Name</label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Thanjavur Heritage Crafts"
                  className="w-full border-2 border-[#171717] bg-white px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Business Type</label>
                <input
                  type="text"
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  className="w-full border-2 border-[#171717] bg-white px-3 py-2.5 text-sm"
                />
              </div>
            </div>
          )}

          {!authLoading && step === 4 && (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold">Business Location (Optional)</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1">City / Town</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Madurai"
                    className="w-full border-2 border-[#171717] bg-white px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">State</label>
                  <input
                    type="text"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full border-2 border-[#171717] bg-white px-3 py-2.5 text-sm"
                  />
                </div>
              </div>
              <label className="flex items-start gap-3 p-3 border-2 border-[#171717] bg-[#F8F7F2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={locationConsent}
                  onChange={(e) => setLocationConsent(e.target.checked)}
                  className="mt-1"
                />
                <span className="text-xs text-[#40403C]">
                  I consent to storing my workshop address for private supplier route mapping. It
                  will never be published in shared catalogues unless I explicitly enable it.
                </span>
              </label>
              {locationConsent && (
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street address"
                  className="w-full border-2 border-[#171717] bg-white px-3 py-2.5 text-sm"
                />
              )}
            </div>
          )}

          {!authLoading && step === 5 && (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold">Select Business Category</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`p-3 text-left border-2 border-[#171717] text-sm font-semibold cursor-pointer ${
                      category === cat ? 'bg-[#252A52] text-white' : 'bg-white hover:bg-[#EEECE5]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!authLoading && step === 6 && (
            <div className="space-y-5">
              <div className="flex items-center gap-3 text-[#536B4E]">
                <CheckCircle2 className="w-6 h-6" />
                <h2 className="text-2xl font-bold text-[#171717]">Meet Your Voice Assistant</h2>
              </div>
              <p className="text-sm text-[#40403C] leading-relaxed">
                Save <strong>{businessName.trim() || 'your business'}</strong> now and create your
                first product by speaking in {language}, or jump straight to the dashboard.
              </p>
              <div className="flex flex-wrap gap-3">
                <BrutalistButton
                  type="button"
                  variant="accent"
                  disabled={busy || !session}
                  onClick={() => void handleSaveBusiness(true)}
                >
                  <Mic className="w-4 h-4" />
                  <span>{busy ? 'Saving...' : 'Save & Speak First Product'}</span>
                </BrutalistButton>
                <BrutalistButton
                  type="button"
                  variant="primary"
                  disabled={busy || !session}
                  onClick={() => void handleSaveBusiness(false)}
                >
                  <span>{busy ? 'Saving...' : 'Save & View Dashboard'}</span>
                </BrutalistButton>
              </div>
              <div className="pt-4 border-t border-[#171717]/15">
                <BrutalistButton
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setStep(5)}
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </BrutalistButton>
              </div>
            </div>
          )}

          {!authLoading && step > 1 && step < 6 && (
            <div className="flex items-center justify-between pt-4 border-t border-[#171717]/15">
              <BrutalistButton type="button" variant="secondary" onClick={() => setStep(step - 1)}>
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </BrutalistButton>
              <BrutalistButton type="button" onClick={() => setStep(step + 1)}>
                <span>Continue</span>
                <ArrowRight className="w-4 h-4" />
              </BrutalistButton>
            </div>
          )}
        </BrutalistPanel>
      </div>
    </PublicLayout>
  );
}
