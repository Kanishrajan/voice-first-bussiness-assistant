import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Mic } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { BrutalistButton, BrutalistPanel, StatusNotice } from '../../components/ui/BrutalistUI';
import { useAuth } from '../../lib/auth/AuthContext';
import { apiFetch } from '../../lib/api/client';
import type { LanguageCode } from '../../types/voicefirst';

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
  const { session, refreshWorkspace } = useAuth();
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
    if (!session) {
      setError('Sign in first to create a persistent business workspace.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/businesses', {
        method: 'POST',
        accessToken: session.access_token,
        body: JSON.stringify({
          name: businessName || 'My Local Business',
          businessType,
          category,
          city: city || null,
          state: stateName || 'Tamil Nadu',
          address: locationConsent ? address : null,
          locationConsent,
          preferredLanguage: language,
        }),
      });
      await refreshWorkspace();
      navigate(goToAssistant ? '/assistant' : '/dashboard');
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
              className="text-xs font-semibold text-[#4A4A45] hover:text-[#171717] underline"
            >
              Skip optional steps
            </button>
          </div>

          {error && <StatusNotice tone="error" title="Onboarding Error" message={error} />}

          {step === 1 && (
            <div className="space-y-4">
              <h1 className="font-display text-3xl font-extrabold">Welcome to VoiceFirst</h1>
              <p className="text-sm text-[#40403C] leading-relaxed">
                Let us set up your business profile in under two minutes. You can speak to the AI
                assistant to add your first product right after.
              </p>
              <BrutalistButton onClick={() => setStep(2)}>
                <span>Begin Setup</span>
                <ArrowRight className="w-4 h-4" />
              </BrutalistButton>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold">Select Preferred Language</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => setLanguage(l.code)}
                    className={`p-3 text-left border-2 border-[#171717] text-sm font-semibold ${
                      language === l.code ? 'bg-[#171717] text-white' : 'bg-white hover:bg-[#EEECE5]'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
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

          {step === 4 && (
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

          {step === 5 && (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold">Select Business Category</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`p-3 text-left border-2 border-[#171717] text-sm font-semibold ${
                      category === cat ? 'bg-[#252A52] text-white' : 'bg-white hover:bg-[#EEECE5]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-5">
              <div className="flex items-center gap-3 text-[#536B4E]">
                <CheckCircle2 className="w-6 h-6" />
                <h2 className="text-2xl font-bold text-[#171717]">Meet Your Voice Assistant</h2>
              </div>
              <p className="text-sm text-[#40403C] leading-relaxed">
                Save <strong>{businessName || 'your business'}</strong> now and create your first
                product by speaking in {language}, or jump straight to the dashboard.
              </p>
              <div className="flex flex-wrap gap-3">
                <BrutalistButton
                  variant="accent"
                  disabled={busy}
                  onClick={() => handleSaveBusiness(true)}
                >
                  <Mic className="w-4 h-4" />
                  <span>{busy ? 'Saving...' : 'Save & Speak First Product'}</span>
                </BrutalistButton>
                <BrutalistButton
                  variant="primary"
                  disabled={busy}
                  onClick={() => handleSaveBusiness(false)}
                >
                  <span>Save &amp; View Dashboard</span>
                </BrutalistButton>
              </div>
            </div>
          )}

          {step > 1 && step < 6 && (
            <div className="flex items-center justify-between pt-4 border-t border-[#171717]/15">
              <BrutalistButton variant="secondary" onClick={() => setStep(step - 1)}>
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </BrutalistButton>
              <BrutalistButton onClick={() => setStep(step + 1)}>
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
