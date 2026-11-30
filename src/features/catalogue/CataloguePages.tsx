import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { jsPDF } from 'jspdf';
import { Download, ExternalLink, Share2, Trash2 } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { PublicLayout } from '../../components/layout/PublicLayout';
import {
  BrutalistButton,
  BrutalistPanel,
  LoadingSpinner,
  SectionHeader,
  StatusNotice,
} from '../../components/ui/BrutalistUI';
import { useAuth } from '../../lib/auth/AuthContext';
import { apiFetch, formatINR } from '../../lib/api/client';

export function CatalogueStudioPage() {
  const { session, activeBusinessId, workspace, refreshWorkspace } = useAuth();
  const products = workspace?.products ?? [];
  const biz = workspace?.business;
  const catalogues = workspace?.catalogues ?? [];

  const [title, setTitle] = useState(`${biz?.name || 'Workshop'} Heritage Catalogue`);
  const [titleTouched, setTitleTouched] = useState(false);
  const [subtitle, setSubtitle] = useState('Direct workshop pricing in INR');
  const [styleVariant, setStyleVariant] = useState<'brutalist_grid' | 'artisan_editorial' | 'compact_wholesale'>('brutalist_grid');
  const [isPublic, setIsPublic] = useState(true);
  const [includeContactInfo, setIncludeContactInfo] = useState(true);
  const [includeBusinessAddress, setIncludeBusinessAddress] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>(() => products.map((p) => p.id));
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);

  useEffect(() => {
    if (!titleTouched && biz?.name) {
      setTitle(`${biz.name} Heritage Catalogue`);
    }
  }, [biz?.name, titleTouched]);

  useEffect(() => {
    if (selectedIds.length === 0 && products.length > 0) {
      setSelectedIds(products.map((p) => p.id));
    }
  }, [products, selectedIds.length]);

  const activeSlug = catalogues[0]?.slug || (workspace?.isSampleData ? 'madurai-handcraft-sample-2026' : '');
  const shareUrl = activeSlug ? `${window.location.origin}/catalogue/share/${activeSlug}` : '';

  const selectedProducts = products.filter((p) => selectedIds.includes(p.id));

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !activeBusinessId) {
      setFeedback({ tone: 'error', msg: 'Sign in to publish persistent shareable catalogues.' });
      return;
    }
    if (selectedIds.length === 0) {
      setFeedback({ tone: 'error', msg: 'Select at least one product to include.' });
      return;
    }
    try {
      await apiFetch('/api/catalogues', {
        method: 'POST',
        accessToken: session.access_token,
        businessId: activeBusinessId,
        body: JSON.stringify({
          title,
          subtitle,
          styleVariant,
          isPublic,
          includeContactInfo,
          includeBusinessAddress,
          productIds: selectedIds,
        }),
      });
      setFeedback({ tone: 'success', msg: 'Published digital catalogue with QR share link.' });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Save failed' });
    }
  };

  const handleDeleteCatalogue = async (id: string) => {
    if (!session || !activeBusinessId) return;
    try {
      await apiFetch(`/api/catalogues/${id}`, {
        method: 'DELETE',
        accessToken: session.access_token,
        businessId: activeBusinessId,
      });
      setFeedback({ tone: 'success', msg: 'Deleted catalogue.' });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Delete failed' });
    }
  };

  const handleExportPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text(title, 14, 20);
    doc.setFontSize(10);
    doc.text(`${biz?.name || 'VoiceFirst Business'} · ${biz?.city || ''}, ${biz?.state || ''}`, 14, 28);
    if (includeContactInfo && biz?.phone) {
      doc.text(`Contact: ${biz.phone}`, 14, 34);
    }

    let y = 46;
    selectedProducts.forEach((p, idx) => {
      if (y > 260) {
        doc.addPage();
        y = 20;
      }
      doc.setFontSize(12);
      doc.text(`${idx + 1}. ${p.name} — INR ${p.sellingPrice.toFixed(2)}`, 14, y);
      y += 6;
      doc.setFontSize(9);
      doc.text(`Category: ${p.category} | Materials: ${p.materialsSummary || 'Handcrafted'}`, 14, y);
      y += 6;
      if (p.description) {
        const lines = doc.splitTextToSize(p.description, 180);
        doc.text(lines, 14, y);
        y += lines.length * 5;
      }
      y += 6;
    });

    doc.save(`${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`);
  };

  return (
    <AppShell>
      <SectionHeader
        title="Digital Product Catalogue"
        subtitle="Publish curated White Brutalist catalogues with QR code sharing, privacy settings, and PDF download."
        action={
          <BrutalistButton variant="accent" onClick={handleExportPdf}>
            <Download className="w-4 h-4" />
            <span>Export PDF</span>
          </BrutalistButton>
        }
      />

      {feedback && (
        <StatusNotice
          tone={feedback.tone}
          title={feedback.tone === 'success' ? 'Published' : 'Notice'}
          message={feedback.msg}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <BrutalistPanel className="lg:col-span-5 space-y-4">
          <form onSubmit={handlePublish} className="space-y-4">
            <div>
              <label className="block text-xs font-bold mb-1">Catalogue Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => {
                  setTitleTouched(true);
                  setTitle(e.target.value);
                }}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Subtitle</label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Style Variant</label>
              <select
                value={styleVariant}
                onChange={(e) => setStyleVariant(e.target.value as typeof styleVariant)}
                className="w-full border-2 border-[#171717] bg-white px-3 py-2 text-sm"
              >
                <option value="brutalist_grid">White Brutalist Grid</option>
                <option value="artisan_editorial">Artisan Editorial</option>
                <option value="compact_wholesale">Compact Wholesale Sheet</option>
              </select>
            </div>
            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
                <span>Make shareable via public link</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeContactInfo}
                  onChange={(e) => setIncludeContactInfo(e.target.checked)}
                />
                <span>Display business phone &amp; email</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeBusinessAddress}
                  onChange={(e) => setIncludeBusinessAddress(e.target.checked)}
                />
                <span>Display workshop street address</span>
              </label>
            </div>

            <div>
              <p className="text-xs font-bold mb-2">Included Products ({selectedIds.length})</p>
              <div className="space-y-1.5 max-h-48 overflow-y-auto border-2 border-[#171717] p-2 bg-[#F8F7F2]">
                {products.map((p) => (
                  <label key={p.id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(p.id)}
                      onChange={(e) =>
                        setSelectedIds((prev) =>
                          e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id),
                        )
                      }
                    />
                    <span className="truncate">{p.name}</span>
                  </label>
                ))}
              </div>
            </div>

            <BrutalistButton type="submit" className="w-full">
              <Share2 className="w-4 h-4" />
              <span>Save &amp; Generate Share Link</span>
            </BrutalistButton>
          </form>

          <div className="border-t-2 border-[#171717] pt-4">
            {shareUrl ? (
              <div className="flex items-center gap-4">
                <div className="p-2 border-2 border-[#171717] bg-white">
                  <QRCodeSVG value={shareUrl} size={84} />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-bold">Shareable Catalogue Link</p>
                  <p className="text-xs font-mono truncate text-[#4A4A45]">{shareUrl}</p>
                  <a
                    href={`/catalogue/share/${activeSlug}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#252A52] underline"
                  >
                    Open Public View <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#4A4A45]">
                No published catalogue link yet. Click <strong>Save &amp; Generate Share Link</strong> above to publish your first QR catalogue.
              </p>
            )}
          </div>

          {catalogues.length > 0 && (
            <div className="border-t border-[#171717]/15 pt-3 space-y-2">
              <p className="text-xs font-bold">Published Catalogues ({catalogues.length})</p>
              {catalogues.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-2 text-xs bg-[#F8F7F2] border border-[#171717]/20 p-2"
                >
                  <div className="min-w-0">
                    <p className="font-bold truncate">{c.title}</p>
                    <p className="text-[#4A4A45] font-mono">
                      {c.isPublic ? 'Public' : 'Private'} · {c.viewCount} views
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={`/catalogue/share/${c.slug}`}
                      className="text-xs font-bold underline text-[#252A52]"
                    >
                      View
                    </a>
                    {session && (
                      <button
                        type="button"
                        aria-label={`Delete ${c.title}`}
                        onClick={() => void handleDeleteCatalogue(c.id)}
                        className="p-1 text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </BrutalistPanel>

        <div className="lg:col-span-7">
          <BrutalistPanel className="bg-white space-y-6">
            <div className="border-b-2 border-[#171717] pb-4">
              <p className="text-xs font-bold text-[#B65C3B]">{biz?.name || 'VoiceFirst Catalogue'}</p>
              <h2 className="font-display text-2xl font-extrabold mt-1">{title}</h2>
              <p className="text-sm text-[#4A4A45]">{subtitle}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {selectedProducts.map((p) => {
                const img = p.images?.[0]?.signedUrl || p.imageUrl || p.images?.[0]?.localAssetUrl || '';
                return (
                  <div key={p.id} className="border-2 border-[#171717] p-3 bg-[#F8F7F2] space-y-2">
                    {img && (
                      <img
                        src={img}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-36 object-cover border border-[#171717]"
                      />
                    )}
                    <p className="text-xs text-[#4A4A45]">{p.category}</p>
                    <p className="font-bold text-sm">{p.name}</p>
                    <p className="font-mono tabular-nums font-bold text-base text-[#252A52]">
                      {formatINR(p.sellingPrice)}
                    </p>
                  </div>
                );
              })}
            </div>
          </BrutalistPanel>
        </div>
      </div>
    </AppShell>
  );
}

export function PublicCatalogueViewPage() {
  const { slug } = useParams();
  const [data, setData] = useState<{
    isSampleData: boolean;
    catalogue: { title: string; subtitle?: string };
    business: { name: string; city?: string; state?: string; phone?: string; email?: string; address?: string };
    products: Array<{
      id: string;
      name: string;
      category: string;
      description?: string;
      sellingPrice: number;
      imageUrl?: string;
      images?: Array<{ signedUrl?: string | null; localAssetUrl?: string | null }>;
    }>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    apiFetch<typeof data>(`/api/public/catalogues/${slug}`)
      .then((res) => setData(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Catalogue not found'));
  }, [slug]);

  return (
    <PublicLayout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
        {error ? (
          <StatusNotice tone="error" title="Unavailable" message={error} />
        ) : !data ? (
          <LoadingSpinner label="Loading catalogue..." />
        ) : (
          <div className="space-y-8">
            <BrutalistPanel className="bg-white">
              <p className="text-xs font-bold text-[#B65C3B]">
                {data.business.name} · {data.business.city}, {data.business.state}
                {data.isSampleData ? ' · Sample Catalogue' : ''}
              </p>
              <h1 className="font-display text-3xl font-extrabold mt-2">{data.catalogue.title}</h1>
              {data.catalogue.subtitle && <p className="text-sm text-[#4A4A45] mt-1">{data.catalogue.subtitle}</p>}
              {(data.business.phone || data.business.email) && (
                <p className="text-xs font-mono mt-3 text-[#252A52]">
                  {data.business.phone} {data.business.email ? `· ${data.business.email}` : ''}
                </p>
              )}
              {data.business.address && (
                <p className="text-xs text-[#4A4A45] mt-1">{data.business.address}</p>
              )}
            </BrutalistPanel>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {data.products.map((p) => {
                const img = p.images?.[0]?.signedUrl || p.imageUrl || p.images?.[0]?.localAssetUrl;
                return (
                  <BrutalistPanel key={p.id} className="space-y-3">
                    {img && (
                      <img
                        src={img}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-44 object-cover border-2 border-[#171717]"
                      />
                    )}
                    <p className="text-xs text-[#4A4A45]">{p.category}</p>
                    <h2 className="text-lg font-bold">{p.name}</h2>
                    {p.description && <p className="text-xs text-[#40403C]">{p.description}</p>}
                    <p className="font-mono tabular-nums text-xl font-bold text-[#252A52]">
                      {formatINR(p.sellingPrice)}
                    </p>
                  </BrutalistPanel>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
