import React, { useState } from 'react';
import { Copy, Sparkles } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import {
  BrutalistButton,
  BrutalistPanel,
  SectionHeader,
  StatusNotice,
} from '../../components/ui/BrutalistUI';
import { useAuth } from '../../lib/auth/AuthContext';
import { apiFetch } from '../../lib/api/client';
import type { LanguageCode } from '../../types/voicefirst';

export function MarketingStudioPage() {
  const { session, activeBusinessId, workspace, refreshWorkspace } = useAuth();
  const products = workspace?.products ?? [];
  const savedItems = workspace?.marketing ?? [];

  const [productId, setProductId] = useState(products[0]?.id || '');
  const [channel, setChannel] = useState<'whatsapp' | 'instagram' | 'description' | 'ad_short' | 'usp' | 'social_post'>('whatsapp');
  const [language, setLanguage] = useState<LanguageCode>('ta-en');
  const [tone, setTone] = useState<'warm_artisan' | 'direct_wholesale' | 'festive_craft' | 'minimal_modern'>('warm_artisan');
  const [length, setLength] = useState<'short' | 'medium' | 'detailed'>('medium');
  const [busy, setBusy] = useState(false);
  const [draftContent, setDraftContent] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !activeBusinessId) {
      setFeedback({
        tone: 'error',
        msg: 'Sign in with a configured workspace to generate and save marketing copy via Gemini.',
      });
      return;
    }
    const targetId = productId || products[0]?.id;
    if (!targetId) {
      setFeedback({ tone: 'error', msg: 'Add a product first.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ marketingContent: { content: string; title: string } }>(
        '/api/marketing/generate',
        {
          method: 'POST',
          accessToken: session.access_token,
          businessId: activeBusinessId,
          body: JSON.stringify({
            productId: targetId,
            channel,
            language,
            tone,
            length,
          }),
        },
      );
      setDraftContent(res.marketingContent.content);
      setFeedback({ tone: 'success', msg: `Generated "${res.marketingContent.title}" using confirmed product facts.` });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Generation failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <SectionHeader
        title="AI Marketing Studio"
        subtitle="Generate WhatsApp broadcasts, Instagram captions, and catalogue descriptions strictly from confirmed product facts."
      />

      {feedback && (
        <StatusNotice
          tone={feedback.tone}
          title={feedback.tone === 'success' ? 'Generated' : 'Notice'}
          message={feedback.msg}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <BrutalistPanel className="lg:col-span-5">
          <form onSubmit={handleGenerate} className="space-y-4">
            <div>
              <label className="block text-xs font-bold mb-1">Select Product</label>
              <select
                value={productId || products[0]?.id || ''}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full border-2 border-[#171717] bg-white px-3 py-2 text-sm"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Channel</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as typeof channel)}
                className="w-full border-2 border-[#171717] bg-white px-3 py-2 text-sm"
              >
                <option value="whatsapp">WhatsApp Promo</option>
                <option value="instagram">Instagram Caption</option>
                <option value="description">Product Description</option>
                <option value="ad_short">Short Advertisement</option>
                <option value="usp">Unique Selling Points</option>
                <option value="social_post">Social Media Post</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                  className="w-full border-2 border-[#171717] bg-white px-3 py-2 text-sm"
                >
                  <option value="ta-en">Tanglish</option>
                  <option value="ta">Tamil</option>
                  <option value="en">English</option>
                  <option value="hi-en">Hinglish</option>
                  <option value="hi">Hindi</option>
                  <option value="te">Telugu</option>
                  <option value="ml">Malayalam</option>
                  <option value="kn">Kannada</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Tone</label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value as typeof tone)}
                  className="w-full border-2 border-[#171717] bg-white px-3 py-2 text-sm"
                >
                  <option value="warm_artisan">Warm Artisan</option>
                  <option value="direct_wholesale">Direct Wholesale</option>
                  <option value="festive_craft">Festive Craft</option>
                  <option value="minimal_modern">Minimal Modern</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Length</label>
              <div className="flex gap-2">
                {(['short', 'medium', 'detailed'] as const).map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => setLength(len)}
                    className={`px-3 py-1.5 text-xs font-bold border-2 border-[#171717] capitalize cursor-pointer ${
                      length === len ? 'bg-[#171717] text-white' : 'bg-white'
                    }`}
                  >
                    {len}
                  </button>
                ))}
              </div>
            </div>
            <BrutalistButton type="submit" disabled={busy} className="w-full">
              <Sparkles className="w-4 h-4" />
              <span>{busy ? 'Generating...' : 'Generate Truthful Copy'}</span>
            </BrutalistButton>
          </form>
        </BrutalistPanel>

        <div className="lg:col-span-7 space-y-6">
          {draftContent && (
            <BrutalistPanel className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">Editable Output</h2>
                <BrutalistButton
                  size="sm"
                  variant="secondary"
                  onClick={() => void navigator.clipboard.writeText(draftContent)}
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </BrutalistButton>
              </div>
              <textarea
                rows={5}
                value={draftContent}
                onChange={(e) => setDraftContent(e.target.value)}
                className="w-full border-2 border-[#171717] p-3 text-sm leading-relaxed"
              />
            </BrutalistPanel>
          )}

          <BrutalistPanel className="space-y-4">
            <h2 className="text-base font-bold">Saved Marketing Library</h2>
            {savedItems.map((m) => (
              <div key={m.id} className="border-t border-[#171717]/15 pt-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-sm">{m.title}</p>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard.writeText(m.content)}
                    className="text-xs font-semibold underline cursor-pointer"
                  >
                    Copy
                  </button>
                </div>
                <p className="text-xs text-[#4A4A45]">
                  {m.channel} · {m.language} · {m.tone.replace(/_/g, ' ')}
                </p>
                <p className="text-sm text-[#171717] leading-relaxed">{m.content}</p>
              </div>
            ))}
          </BrutalistPanel>
        </div>
      </div>
    </AppShell>
  );
}
