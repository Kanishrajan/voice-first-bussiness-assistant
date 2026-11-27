import { useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Mic } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { BrutalistButton, KolamDivider } from '../../components/ui/BrutalistUI';
import { useAuth } from '../../lib/auth/AuthContext';

export function LandingPage() {
  const navigate = useNavigate();
  const { enterDemoMode, session } = useAuth();

  const handleExploreDemo = async () => {
    await enterDemoMode();
    navigate('/dashboard');
  };

  return (
    <PublicLayout>
      {/* Hero Split */}
      <section className="border-b-2 border-[#171717] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <p className="text-xs font-semibold text-[#B65C3B] tracking-wide">
                Tamil · English · Hindi · Telugu · Malayalam · Kannada
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-extrabold leading-[1.05] tracking-tight text-[#171717]">
                Speak Once. Build Your Business.
              </h1>
              <p className="text-base sm:text-lg text-[#40403C] leading-relaxed max-w-xl">
                VoiceFirst turns natural spoken conversations from Indian artisans, street vendors,
                and local manufacturers into structured product records, accurate INR costings,
                smart selling prices, and shareable digital catalogues.
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-4">
                <BrutalistButton
                  size="lg"
                  variant="primary"
                  onClick={() => navigate(session ? '/assistant' : '/register')}
                >
                  <Mic className="w-5 h-5" />
                  <span>{session ? 'Open Voice Assistant' : 'Start Free Workspace'}</span>
                </BrutalistButton>
                <BrutalistButton size="lg" variant="secondary" onClick={handleExploreDemo}>
                  <span>Preview Sample Workshop</span>
                  <ArrowRight className="w-4 h-4" />
                </BrutalistButton>
              </div>
              <p className="text-xs text-[#4A4A45]">
                Sample preview features Madurai Handcraft Works (brassware, Sungudi textiles, terracotta).
              </p>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="brutalist-box h-full min-h-[320px] overflow-hidden bg-[#EEECE5]">
              <img
                src="/src/assets/images/hero_madurai_artisan_1795762025632.jpg"
                alt="Madurai artisan finishing hand-cast brass lamps in sunlit workshop"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width 4-column metric strip below hero split */}
        <div className="border-t-2 border-[#171717] bg-[#F8F7F2]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-2 lg:grid-cols-4 divide-y-2 lg:divide-y-0 lg:divide-x-2 divide-[#171717]">
            <div className="py-6 px-4">
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#171717]">6 Languages</p>
              <p className="text-xs sm:text-sm text-[#4A4A45] mt-1">Including Tanglish &amp; Hinglish</p>
            </div>
            <div className="py-6 px-4">
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#252A52]">₹0.01 Paise</p>
              <p className="text-xs sm:text-sm text-[#4A4A45] mt-1">Decimal-safe INR cost engine</p>
            </div>
            <div className="py-6 px-4">
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#536B4E]">5-Step Voice</p>
              <p className="text-xs sm:text-sm text-[#4A4A45] mt-1">One guided question at a time</p>
            </div>
            <div className="py-6 px-4">
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#B65C3B]">PDF + QR</p>
              <p className="text-xs sm:text-sm text-[#4A4A45] mt-1">Instant WhatsApp-ready catalogues</p>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Bento Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="max-w-2xl mb-10">
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171717]">
            Built for how small businesses actually work
          </h2>
          <p className="text-base text-[#4A4A45] mt-3">
            No spreadsheets or accounting jargon required. Speak naturally about your craft, and
            review every number before saving.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 brutalist-box p-7 flex flex-col justify-between gap-6">
            <div>
              <p className="text-xs font-bold text-[#252A52] mb-2">01. Conversational Voice Intelligence</p>
              <h3 className="text-2xl font-bold text-[#171717]">
                From spoken Tamil-English to structured product &amp; batch costing
              </h3>
              <p className="text-sm text-[#40403C] mt-3 leading-relaxed">
                Say “இந்த பொருளுக்கு 250 ரூபாய் செலவாகுது” and VoiceFirst extracts the ₹250 cost,
                displays the interpreted amount for confirmation, and builds the complete bill of
                materials without silent assumptions.
              </p>
            </div>
            <div className="border-t border-[#171717]/15 pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-[#40403C]">
              <span className="flex items-center gap-2"><Check className="w-4 h-4 text-[#536B4E]" /> Numeric confirmation</span>
              <span className="flex items-center gap-2"><Check className="w-4 h-4 text-[#536B4E]" /> Text fallback anytime</span>
              <span className="flex items-center gap-2"><Check className="w-4 h-4 text-[#536B4E]" /> Deletable transcripts</span>
            </div>
          </div>

          <div className="brutalist-box p-7 bg-[#252A52] text-white flex flex-col justify-between gap-4">
            <div>
              <p className="text-xs font-bold text-[#EEECE5] mb-2">02. Supplier Ripple Engine</p>
              <h3 className="text-xl font-bold">Automatic margin protection</h3>
              <p className="text-sm text-[#EEECE5]/90 mt-3 leading-relaxed">
                When a brass or cotton supplier raises rates, VoiceFirst calculates the exact unit
                cost impact and queues new selling price recommendations for your approval.
              </p>
            </div>
            <p className="font-mono tabular-nums text-xs text-[#EEECE5]/80">
              Never changes selling prices without explicit confirmation.
            </p>
          </div>

          <div className="brutalist-box p-7 flex flex-col justify-between gap-4">
            <div>
              <p className="text-xs font-bold text-[#B65C3B] mb-2">03. Grounded Marketing Studio</p>
              <h3 className="text-xl font-bold text-[#171717]">WhatsApp &amp; social copy</h3>
              <p className="text-sm text-[#40403C] mt-2 leading-relaxed">
                Generate multilingual product descriptions and WhatsApp broadcasts strictly from
                confirmed product facts — zero invented certifications or exaggerated claims.
              </p>
            </div>
          </div>

          <div className="md:col-span-2 brutalist-box p-7 grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
            <div>
              <p className="text-xs font-bold text-[#536B4E] mb-2">04. Digital Catalogue &amp; PDF</p>
              <h3 className="text-xl font-bold text-[#171717]">Shareable catalogue with QR code</h3>
              <p className="text-sm text-[#40403C] mt-2 leading-relaxed">
                Publish curated White Brutalist product catalogues with scannable QR codes, privacy
                controls for your workshop address, and one-click PDF export.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <img
                src="/src/assets/images/product_brass_lamp_1795762025448.jpg"
                alt="Handcrafted Madurai Brass Kuthuvilakku"
                referrerPolicy="no-referrer"
                className="w-full h-28 object-cover border-2 border-[#171717]"
              />
              <img
                src="/src/assets/images/product_sungudi_saree_1795762025001.jpg"
                alt="Madurai Sungudi Cotton Textile"
                referrerPolicy="no-referrer"
                className="w-full h-28 object-cover border-2 border-[#171717]"
              />
            </div>
          </div>
        </div>

        <KolamDivider />

        {/* Proof of Impact adjacent to capabilities */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="brutalist-box p-7 bg-[#FFFFFF]">
            <p className="font-mono tabular-nums text-2xl font-bold text-[#252A52]">
              +14.2% Net Margin Recovered
            </p>
            <p className="text-sm text-[#40403C] mt-2 leading-relaxed">
              Before VoiceFirst, Madurai Brass Lamps were priced using outdated ₹640/kg ingot rates
              while foundry prices had climbed to ₹695/kg. Batch costing revealed ₹945 true unit
              cost and guided a transparent ₹1,454 target-margin review.
            </p>
            <p className="text-xs font-semibold text-[#171717] mt-4">
              Madurai Handcraft Works · Sample Workshop Case Study
            </p>
          </div>
          <div className="brutalist-box p-7 bg-[#FFFFFF] flex flex-col justify-between gap-4">
            <div>
              <h3 className="text-xl font-bold text-[#171717]">Ready to structure your business by voice?</h3>
              <p className="text-sm text-[#40403C] mt-2">
                Create a free workspace with email or Google sign-in, or inspect the complete
                demonstration workshop first.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <BrutalistButton variant="primary" onClick={() => navigate('/register')}>
                Create Free Account
              </BrutalistButton>
              <BrutalistButton variant="secondary" onClick={handleExploreDemo}>
                Explore Sample Workspace
              </BrutalistButton>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
