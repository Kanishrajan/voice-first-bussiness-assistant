import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import {
  BrutalistButton,
  BrutalistPanel,
  SectionHeader,
  StatusNotice,
} from '../../components/ui/BrutalistUI';
import { useAuth } from '../../lib/auth/AuthContext';
import { apiFetch, formatINR } from '../../lib/api/client';

export function CostAnalysisPage() {
  const { session, activeBusinessId, workspace, refreshWorkspace } = useAuth();
  const products = workspace?.products ?? [];
  const costRecords = workspace?.costRecords ?? [];
  const [productId, setProductId] = useState(products[0]?.id || '');
  const [batchQuantity, setBatchQuantity] = useState(10);
  const [rawMaterialCost, setRawMaterialCost] = useState(5500);
  const [labourCost, setLabourCost] = useState(2200);
  const [electricityCost, setElectricityCost] = useState(150);
  const [packagingCost, setPackagingCost] = useState(500);
  const [transportationCost, setTransportationCost] = useState(400);
  const [otherExpenses, setOtherExpenses] = useState(200);
  const [method, setMethod] = useState<'markup' | 'target_margin'>('target_margin');
  const [markupPercent, setMarkupPercent] = useState(45);
  const [targetMarginPercent, setTargetMarginPercent] = useState(35);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);

  useEffect(() => {
    if (!productId && products.length > 0) {
      setProductId(products[0].id);
    }
  }, [products, productId]);

  const calc = useMemo(() => {
    const qty = Math.max(1, batchQuantity);
    const totalBatchCost =
      rawMaterialCost +
      labourCost +
      electricityCost +
      packagingCost +
      transportationCost +
      otherExpenses;
    const unitCost = totalBatchCost / qty;
    const suggestedSelling =
      method === 'markup'
        ? unitCost * (1 + markupPercent / 100)
        : unitCost / Math.max(0.05, 1 - targetMarginPercent / 100);
    const profitPerUnit = suggestedSelling - unitCost;
    const effectiveMargin = suggestedSelling > 0 ? (profitPerUnit / suggestedSelling) * 100 : 0;
    const effectiveMarkup = unitCost > 0 ? (profitPerUnit / unitCost) * 100 : 0;
    return {
      totalBatchCost,
      unitCost,
      suggestedSelling,
      profitPerUnit,
      effectiveMargin,
      effectiveMarkup,
    };
  }, [
    batchQuantity,
    rawMaterialCost,
    labourCost,
    electricityCost,
    packagingCost,
    transportationCost,
    otherExpenses,
    method,
    markupPercent,
    targetMarginPercent,
  ]);

  const handleSaveCalculation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !activeBusinessId) {
      setFeedback({ tone: 'error', msg: 'Sign in to save cost & pricing records to PostgreSQL.' });
      return;
    }
    const targetProd = productId || products[0]?.id;
    if (!targetProd) {
      setFeedback({ tone: 'error', msg: 'Create a product first before saving a cost record.' });
      return;
    }
    try {
      await apiFetch('/api/pricing/calculate', {
        method: 'POST',
        accessToken: session.access_token,
        businessId: activeBusinessId,
        body: JSON.stringify({
          productId: targetProd,
          batchQuantity,
          rawMaterialCost,
          labourCost,
          electricityCost,
          packagingCost,
          transportationCost,
          otherExpenses,
          method,
          markupPercent,
          targetMarginPercent,
        }),
      });
      setFeedback({
        tone: 'success',
        msg: 'Saved batch cost breakdown and queued a pending pricing recommendation for approval.',
      });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Save failed' });
    }
  };

  return (
    <AppShell>
      <SectionHeader
        title="Cost & Profit Intelligence"
        subtitle="Calculate exact INR unit production cost across materials, labour, electricity, packaging, and transport."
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
          <form onSubmit={handleSaveCalculation} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1">Product</label>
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
                <label className="block text-xs font-bold mb-1">Batch Units Produced</label>
                <input
                  type="number"
                  min={1}
                  value={batchQuantity}
                  onChange={(e) => setBatchQuantity(Math.max(1, Number(e.target.value)))}
                  className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Raw Materials (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={rawMaterialCost}
                  onChange={(e) => setRawMaterialCost(Number(e.target.value) || 0)}
                  className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Labour Cost (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={labourCost}
                  onChange={(e) => setLabourCost(Number(e.target.value) || 0)}
                  className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Electricity / Fuel (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={electricityCost}
                  onChange={(e) => setElectricityCost(Number(e.target.value) || 0)}
                  className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Packaging (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={packagingCost}
                  onChange={(e) => setPackagingCost(Number(e.target.value) || 0)}
                  className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Transportation (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={transportationCost}
                  onChange={(e) => setTransportationCost(Number(e.target.value) || 0)}
                  className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Other Overhead (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={otherExpenses}
                  onChange={(e) => setOtherExpenses(Number(e.target.value) || 0)}
                  className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="border-t-2 border-[#171717] pt-4 space-y-3">
              <p className="text-xs font-bold">Pricing Formula</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMethod('markup')}
                  className={`px-3 py-2 text-xs font-bold border-2 border-[#171717] cursor-pointer ${
                    method === 'markup' ? 'bg-[#171717] text-white' : 'bg-white'
                  }`}
                >
                  Markup-Based
                </button>
                <button
                  type="button"
                  onClick={() => setMethod('target_margin')}
                  className={`px-3 py-2 text-xs font-bold border-2 border-[#171717] cursor-pointer ${
                    method === 'target_margin' ? 'bg-[#171717] text-white' : 'bg-white'
                  }`}
                >
                  Target-Margin Based
                </button>
              </div>

              {method === 'markup' ? (
                <div>
                  <label className="block text-xs font-bold mb-1">Markup Percentage (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={markupPercent}
                    onChange={(e) => setMarkupPercent(Number(e.target.value) || 0)}
                    className="w-48 border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold mb-1">Target Profit Margin (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={94}
                    value={targetMarginPercent}
                    onChange={(e) => setTargetMarginPercent(Math.min(94, Number(e.target.value) || 0))}
                    className="w-48 border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
              )}
            </div>

            <BrutalistButton type="submit">Save Cost Record &amp; Recommendation</BrutalistButton>
          </form>
        </BrutalistPanel>

        <BrutalistPanel className="lg:col-span-5 bg-[#252A52] text-white space-y-5">
          <h2 className="text-xl font-bold">Calculated Unit Economics</h2>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between border-b border-white/20 pb-2">
              <span>Total Batch Cost</span>
              <span className="font-mono tabular-nums font-bold">{formatINR(calc.totalBatchCost)}</span>
            </div>
            <div className="flex justify-between border-b border-white/20 pb-2">
              <span>Unit Production Cost</span>
              <span className="font-mono tabular-nums font-bold">{formatINR(calc.unitCost)}</span>
            </div>
            <div className="flex justify-between border-b border-white/20 pb-2">
              <span>Suggested Selling Price</span>
              <span className="font-mono tabular-nums text-xl font-bold text-[#F8F7F2]">
                {formatINR(calc.suggestedSelling)}
              </span>
            </div>
            <div className="flex justify-between border-b border-white/20 pb-2">
              <span>Expected Profit / Unit</span>
              <span className="font-mono tabular-nums font-bold">{formatINR(calc.profitPerUnit)}</span>
            </div>
            <div className="flex justify-between">
              <span>Profit Margin / Markup</span>
              <span className="font-mono tabular-nums font-bold">
                {calc.effectiveMargin.toFixed(1)}% / {calc.effectiveMarkup.toFixed(1)}%
              </span>
            </div>
          </div>
          <p className="text-xs text-white/80">
            VoiceFirst never alters your live selling price automatically. Saved recommendations
            require explicit confirmation in the Pricing Engine.
          </p>
        </BrutalistPanel>
      </div>

      {costRecords.length > 0 && (
        <BrutalistPanel className="overflow-x-auto p-0">
          <div className="p-4 border-b-2 border-[#171717] bg-[#F8F7F2]">
            <h2 className="text-base font-bold">Recent Saved Cost Records</h2>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#171717]/25 bg-[#F8F7F2]">
                <th className="py-2.5 px-4 font-bold">Product</th>
                <th className="py-2.5 px-4 font-bold text-right">Batch Qty</th>
                <th className="py-2.5 px-4 font-bold text-right">Materials</th>
                <th className="py-2.5 px-4 font-bold text-right">Labour</th>
                <th className="py-2.5 px-4 font-bold text-right">Total Batch</th>
                <th className="py-2.5 px-4 font-bold text-right">Unit Cost</th>
              </tr>
            </thead>
            <tbody>
              {costRecords.slice(0, 10).map((c) => {
                const p = products.find((prod) => prod.id === c.productId);
                return (
                  <tr key={c.id} className="border-b border-[#171717]/15">
                    <td className="py-2.5 px-4 font-semibold">{p?.name || 'Product'}</td>
                    <td className="py-2.5 px-4 text-right font-mono">{c.batchQuantity}</td>
                    <td className="py-2.5 px-4 text-right font-mono">{formatINR(c.rawMaterialCost)}</td>
                    <td className="py-2.5 px-4 text-right font-mono">{formatINR(c.labourCost)}</td>
                    <td className="py-2.5 px-4 text-right font-mono">{formatINR(c.totalBatchCost)}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-[#252A52]">
                      {formatINR(c.unitCost)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </BrutalistPanel>
      )}
    </AppShell>
  );
}

export function PricingEnginePage() {
  const { session, activeBusinessId, workspace, refreshWorkspace } = useAuth();
  const recommendations = workspace?.recommendations ?? [];
  const products = workspace?.products ?? [];
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);

  const handleApprove = async (recId: string, suggestedPrice: number) => {
    if (!session || !activeBusinessId) {
      setFeedback({ tone: 'error', msg: 'Sign in to approve pricing updates.' });
      return;
    }
    try {
      await apiFetch('/api/pricing/approve', {
        method: 'POST',
        accessToken: session.access_token,
        businessId: activeBusinessId,
        body: JSON.stringify({
          recommendationId: recId,
          approvedSellingPrice: suggestedPrice,
          confirmedByUser: true,
        }),
      });
      setFeedback({
        tone: 'success',
        msg: `Confirmed new selling price ${formatINR(suggestedPrice)}.`,
      });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Approval failed' });
    }
  };

  return (
    <AppShell>
      <SectionHeader
        title="Pricing Recommendations & Approvals"
        subtitle="Review cost-driven selling price suggestions. No selling price changes without your confirmation."
      />

      {feedback && (
        <StatusNotice
          tone={feedback.tone}
          title={feedback.tone === 'success' ? 'Confirmed' : 'Notice'}
          message={feedback.msg}
        />
      )}

      <div className="space-y-4">
        {recommendations.map((rec) => {
          const prod = products.find((p) => p.id === rec.productId);
          return (
            <BrutalistPanel key={rec.id} className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#B65C3B]">
                  {rec.status.replace(/_/g, ' ').toUpperCase()} · {rec.method}
                </p>
                <h2 className="text-lg font-bold text-[#171717]">
                  {rec.productName || prod?.name || 'Product'}
                </h2>
                <p className="text-xs text-[#4A4A45]">{rec.triggerReason}</p>
                <p className="text-xs font-mono tabular-nums text-[#171717] pt-1">
                  Unit Cost: {formatINR(rec.unitCost)} · Suggested: {formatINR(rec.suggestedSellingPrice)} ·
                  Profit/Unit: {formatINR(rec.expectedProfitPerUnit)} ({rec.effectiveMarginPercent}%)
                </p>
              </div>
              {rec.status === 'pending_approval' ? (
                <BrutalistButton
                  variant="accent"
                  onClick={() => void handleApprove(rec.id, rec.suggestedSellingPrice)}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approve {formatINR(rec.suggestedSellingPrice)}</span>
                </BrutalistButton>
              ) : (
                <span className="text-xs font-bold text-[#536B4E]">Approved</span>
              )}
            </BrutalistPanel>
          );
        })}
      </div>
    </AppShell>
  );
}
