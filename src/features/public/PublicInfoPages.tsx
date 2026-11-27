import { useNavigate } from 'react-router-dom';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { BrutalistButton, BrutalistPanel } from '../../components/ui/BrutalistUI';

export function FeaturesPage() {
  const navigate = useNavigate();
  const items = [
    {
      num: '01.',
      title: 'Multilingual Voice Business Assistant',
      desc: 'Supports Tamil, English, Hindi, Telugu, Malayalam, Kannada, plus natural code-switching (Tanglish/Hinglish). Asks one question at a time and requests explicit confirmation on every rupee amount.',
    },
    {
      num: '02.',
      title: 'Decimal-Safe INR Cost & Pricing Engine',
      desc: 'Calculates raw materials, labour, packaging, transportation, and electricity per batch. Supports both Markup and Target-Margin pricing formulas.',
    },
    {
      num: '03.',
      title: 'Supplier Rate Tracking & Margin Alerts',
      desc: 'Logs supplier price changes with percentage deltas, identifies every affected product, and generates pending pricing recommendations without overwriting prices silently.',
    },
    {
      num: '04.',
      title: 'Digital Catalogue, QR & PDF Export',
      desc: 'Generates shareable White Brutalist catalogues with scannable QR codes, privacy toggles for workshop addresses, and downloadable PDF spec sheets.',
    },
  ];

  return (
    <PublicLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 space-y-10">
        <div className="max-w-2xl">
          <h1 className="font-display text-4xl font-extrabold text-[#171717]">Platform Features</h1>
          <p className="text-base text-[#4A4A45] mt-3">
            Every tool a local manufacturer, artisan, or shop owner needs — engineered for clarity on
            mobile and desktop.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {items.map((item) => (
            <BrutalistPanel key={item.num}>
              <p className="font-mono text-sm font-bold text-[#B65C3B]">{item.num}</p>
              <h2 className="text-xl font-bold text-[#171717] mt-1">{item.title}</h2>
              <p className="text-sm text-[#40403C] mt-2 leading-relaxed">{item.desc}</p>
            </BrutalistPanel>
          ))}
        </div>
        <div>
          <BrutalistButton onClick={() => navigate('/register')}>Create Your Workspace</BrutalistButton>
        </div>
      </div>
    </PublicLayout>
  );
}

export function HowItWorksPage() {
  const steps = [
    { step: 'Step 1 · Speak', text: 'Tell VoiceFirst about your business, materials, and batch costs in Tamil, Hindi, English, or any supported regional language.' },
    { step: 'Step 2 · Confirm Numbers', text: 'VoiceFirst displays every interpreted ₹ cost and quantity for your verification before saving anything.' },
    { step: 'Step 3 · Price & Protect Margins', text: 'Compare markup and target-margin selling prices and get alerted whenever raw material supplier rates rise.' },
    { step: 'Step 4 · Publish & Sell', text: 'Generate truthful WhatsApp promotions and share a QR-enabled PDF catalogue with buyers.' },
  ];
  return (
    <PublicLayout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-14 space-y-8">
        <h1 className="font-display text-4xl font-extrabold text-[#171717]">How VoiceFirst Works</h1>
        <div className="space-y-4">
          {steps.map((s) => (
            <BrutalistPanel key={s.step}>
              <h2 className="text-lg font-bold text-[#252A52]">{s.step}</h2>
              <p className="text-sm text-[#40403C] mt-2">{s.text}</p>
            </BrutalistPanel>
          ))}
        </div>
      </div>
    </PublicLayout>
  );
}

export function PublicPricingPage() {
  const navigate = useNavigate();
  const plans = [
    {
      name: 'Solo Artisan',
      audience: 'For individual makers & street vendors',
      price: '₹0 / month',
      limits: 'Up to 25 products · 100 voice turns/month · PDF catalogue export',
    },
    {
      name: 'Workshop Growth',
      audience: 'For growing workshops & local manufacturers',
      price: '₹499 / month',
      limits: 'Unlimited products · Multi-user RBAC (Owner/Manager/Staff) · Supplier ripple alerts',
    },
    {
      name: 'Craft Collective',
      audience: 'For co-ops & multi-branch producers',
      price: '₹1,499 / month',
      limits: 'Up to 5 business workspaces · Audit logs · Priority Tamil & regional voice support',
    },
  ];
  return (
    <PublicLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 space-y-8">
        <div>
          <h1 className="font-display text-4xl font-extrabold text-[#171717]">Simple INR Pricing</h1>
          <p className="text-base text-[#4A4A45] mt-2">
            Start free with full voice costing and digital catalogue generation.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {plans.map((p) => (
            <BrutalistPanel key={p.name} className="flex flex-col justify-between gap-6">
              <div>
                <p className="text-xs font-semibold text-[#4A4A45]">{p.audience}</p>
                <h2 className="text-2xl font-extrabold text-[#171717] mt-1">{p.name}</h2>
                <p className="font-mono tabular-nums text-3xl font-bold text-[#252A52] mt-4">{p.price}</p>
                <p className="text-sm text-[#40403C] mt-4">{p.limits}</p>
              </div>
              <BrutalistButton onClick={() => navigate('/register')}>Get Started</BrutalistButton>
            </BrutalistPanel>
          ))}
        </div>
      </div>
    </PublicLayout>
  );
}

export function AboutPage() {
  return (
    <PublicLayout>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 space-y-6">
        <h1 className="font-display text-4xl font-extrabold text-[#171717]">About VoiceFirst</h1>
        <BrutalistPanel className="space-y-4">
          <p className="text-base text-[#171717] leading-relaxed">
            Millions of Indian artisans, food producers, weavers, and local shopkeepers hold deep
            craft and operational knowledge in their heads — communicated naturally in Tamil, Hindi,
            Telugu, Malayalam, Kannada, and mixed regional dialects.
          </p>
          <p className="text-base text-[#40403C] leading-relaxed">
            VoiceFirst begins in Tamil Nadu with a simple promise: turn spoken craft knowledge into
            dependable unit economics, fair profit margins, and buyer-ready digital catalogues
            without requiring spreadsheet expertise.
          </p>
        </BrutalistPanel>
      </div>
    </PublicLayout>
  );
}
