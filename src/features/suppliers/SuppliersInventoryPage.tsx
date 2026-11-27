import React, { useState } from 'react';
import { Plus, TrendingUp } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import {
  BrutalistButton,
  BrutalistPanel,
  SectionHeader,
  StatusNotice,
} from '../../components/ui/BrutalistUI';
import { useAuth } from '../../lib/auth/AuthContext';
import { apiFetch, formatINR } from '../../lib/api/client';

export function SuppliersPage() {
  const { session, activeBusinessId, workspace, refreshWorkspace } = useAuth();
  const [showAdd, setShowAdd] = useState(false);
  const [priceModal, setPriceModal] = useState<{
    supplierMaterialId: string;
    materialName: string;
    currentPrice: number;
  } | null>(null);
  const [newRate, setNewRate] = useState('');
  const [rateReason, setRateReason] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);

  const [form, setForm] = useState({
    name: '',
    contactName: '',
    phone: '',
    city: '',
    state: 'Tamil Nadu',
    materialName: '',
    unit: 'kg',
    currentPrice: 0,
  });

  const suppliers = workspace?.suppliers ?? [];

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !activeBusinessId) {
      setFeedback({ tone: 'error', msg: 'Sign in to save suppliers.' });
      return;
    }
    try {
      await apiFetch('/api/suppliers', {
        method: 'POST',
        accessToken: session.access_token,
        businessId: activeBusinessId,
        body: JSON.stringify({
          name: form.name,
          contactName: form.contactName,
          phone: form.phone,
          city: form.city,
          state: form.state,
          initialMaterial: form.materialName
            ? {
                materialName: form.materialName,
                unit: form.unit,
                currentPrice: Number(form.currentPrice),
              }
            : undefined,
        }),
      });
      setFeedback({ tone: 'success', msg: `Added supplier "${form.name}".` });
      setShowAdd(false);
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Save failed' });
    }
  };

  const handleRateUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!priceModal || !session || !activeBusinessId) {
      setFeedback({ tone: 'error', msg: 'Sign in to update supplier material prices.' });
      return;
    }
    try {
      const res = await apiFetch<{
        percentageChange: number;
        affectedRecommendations: Array<{ productName: string }>;
      }>('/api/suppliers/price-update', {
        method: 'POST',
        accessToken: session.access_token,
        businessId: activeBusinessId,
        body: JSON.stringify({
          supplierMaterialId: priceModal.supplierMaterialId,
          newPrice: Number(newRate),
          reason: rateReason || 'Supplier rate update',
        }),
      });
      setFeedback({
        tone: 'success',
        msg: `Updated rate (${res.percentageChange >= 0 ? '+' : ''}${res.percentageChange}%). Generated ${res.affectedRecommendations.length} pricing review recommendation(s).`,
      });
      setPriceModal(null);
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Update failed' });
    }
  };

  return (
    <AppShell>
      <SectionHeader
        title="Supplier Management"
        subtitle="Track suppliers, previous vs current material prices, and trigger margin impact recalculations."
        action={
          <BrutalistButton onClick={() => setShowAdd(!showAdd)}>
            <Plus className="w-4 h-4" />
            <span>{showAdd ? 'Close' : 'Add Supplier'}</span>
          </BrutalistButton>
        }
      />

      {feedback && (
        <StatusNotice
          tone={feedback.tone}
          title={feedback.tone === 'success' ? 'Saved' : 'Notice'}
          message={feedback.msg}
        />
      )}

      {showAdd && (
        <BrutalistPanel>
          <form onSubmit={handleAddSupplier} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1">Supplier Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Contact Name</label>
              <input
                type="text"
                value={form.contactName}
                onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">City</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Primary Material</label>
              <input
                type="text"
                value={form.materialName}
                onChange={(e) => setForm({ ...form, materialName: e.target.value })}
                placeholder="e.g. Brass Ingot"
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Rate (₹)</label>
              <input
                type="number"
                value={form.currentPrice}
                onChange={(e) => setForm({ ...form, currentPrice: Number(e.target.value) })}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div className="md:col-span-3">
              <BrutalistButton type="submit">Save Supplier</BrutalistButton>
            </div>
          </form>
        </BrutalistPanel>
      )}

      {priceModal && (
        <BrutalistPanel className="bg-[#FDF4EC]">
          <h3 className="text-base font-bold mb-2">
            Update Supplier Rate: {priceModal.materialName}
          </h3>
          <p className="text-xs text-[#4A4A45] mb-3">
            Previous rate: {formatINR(priceModal.currentPrice)}. Updating this rate recalculates
            affected products and creates pending price recommendations for approval.
          </p>
          <form onSubmit={handleRateUpdate} className="flex flex-wrap gap-3 items-end">
            <div>
              <label className="block text-xs font-bold mb-1">New Rate (₹)</label>
              <input
                type="number"
                step="0.01"
                required
                value={newRate}
                onChange={(e) => setNewRate(e.target.value)}
                className="border-2 border-[#171717] bg-white px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="block text-xs font-bold mb-1">Reason</label>
              <input
                type="text"
                value={rateReason}
                onChange={(e) => setRateReason(e.target.value)}
                placeholder="Foundry alloy cost increase"
                className="w-full border-2 border-[#171717] bg-white px-3 py-2 text-sm"
              />
            </div>
            <BrutalistButton type="submit" variant="accent">
              Update &amp; Calculate Impact
            </BrutalistButton>
            <BrutalistButton type="button" variant="secondary" onClick={() => setPriceModal(null)}>
              Cancel
            </BrutalistButton>
          </form>
        </BrutalistPanel>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {suppliers.map((s) => (
          <BrutalistPanel key={s.id} className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-[#171717]">{s.name}</h2>
                <p className="text-xs text-[#4A4A45] mt-0.5">
                  {s.contactName || 'Contact'} · {s.city || ''}, {s.state || ''} · {s.phone || ''}
                </p>
              </div>
            </div>
            {s.notes && <p className="text-xs text-[#40403C]">{s.notes}</p>}

            <div className="border-t border-[#171717]/15 pt-3 space-y-2">
              <p className="text-xs font-bold text-[#171717]">Materials Supplied</p>
              {s.materials.map((m) => {
                const prev = m.previousPrice ?? m.currentPrice;
                const diffPct = prev > 0 ? (((m.currentPrice - prev) / prev) * 100).toFixed(1) : '0.0';
                return (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#F8F7F2] border border-[#171717]/25 p-2.5"
                  >
                    <div>
                      <p className="font-bold">{m.materialName}</p>
                      <p className="font-mono tabular-nums text-[#4A4A45]">
                        Prev: {formatINR(prev)}/{m.unit} → Now: {formatINR(m.currentPrice)}/{m.unit} ({Number(diffPct) >= 0 ? '+' : ''}
                        {diffPct}%)
                      </p>
                    </div>
                    <BrutalistButton
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setPriceModal({
                          supplierMaterialId: m.id,
                          materialName: m.materialName,
                          currentPrice: m.currentPrice,
                        });
                        setNewRate(String(m.currentPrice));
                      }}
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>Update Rate</span>
                    </BrutalistButton>
                  </div>
                );
              })}
            </div>
          </BrutalistPanel>
        ))}
      </div>
    </AppShell>
  );
}

export function InventoryPage() {
  const { session, activeBusinessId, workspace, refreshWorkspace } = useAuth();
  const [showAdd, setShowAdd] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);
  const [form, setForm] = useState({
    materialName: '',
    unit: 'kg',
    quantityAvailable: 10,
    minimumStockLevel: 5,
    purchasePrice: 100,
  });

  const items = workspace?.inventory ?? [];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !activeBusinessId) {
      setFeedback({ tone: 'error', msg: 'Sign in to add inventory records.' });
      return;
    }
    try {
      await apiFetch('/api/inventory', {
        method: 'POST',
        accessToken: session.access_token,
        businessId: activeBusinessId,
        body: JSON.stringify(form),
      });
      setFeedback({ tone: 'success', msg: `Added "${form.materialName}" to inventory.` });
      setShowAdd(false);
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Save failed' });
    }
  };

  return (
    <AppShell>
      <SectionHeader
        title="Materials & Inventory"
        subtitle="Monitor raw material stock levels, purchase prices, and low-stock thresholds."
        action={
          <BrutalistButton onClick={() => setShowAdd(!showAdd)}>
            <Plus className="w-4 h-4" />
            <span>{showAdd ? 'Close' : 'Add Material'}</span>
          </BrutalistButton>
        }
      />

      {feedback && (
        <StatusNotice
          tone={feedback.tone}
          title={feedback.tone === 'success' ? 'Saved' : 'Notice'}
          message={feedback.msg}
        />
      )}

      {showAdd && (
        <BrutalistPanel>
          <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold mb-1">Material Name</label>
              <input
                type="text"
                required
                value={form.materialName}
                onChange={(e) => setForm({ ...form, materialName: e.target.value })}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Available</label>
              <input
                type="number"
                step="0.1"
                value={form.quantityAvailable}
                onChange={(e) => setForm({ ...form, quantityAvailable: Number(e.target.value) })}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Min Level</label>
              <input
                type="number"
                step="0.1"
                value={form.minimumStockLevel}
                onChange={(e) => setForm({ ...form, minimumStockLevel: Number(e.target.value) })}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <BrutalistButton type="submit" className="w-full">Save</BrutalistButton>
            </div>
          </form>
        </BrutalistPanel>
      )}

      <BrutalistPanel className="overflow-x-auto p-0">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b-2 border-[#171717] bg-[#F8F7F2]">
              <th className="py-3 px-4 font-bold">Material</th>
              <th className="py-3 px-4 font-bold text-right">Available</th>
              <th className="py-3 px-4 font-bold text-right">Minimum</th>
              <th className="py-3 px-4 font-bold text-right">Purchase Price</th>
              <th className="py-3 px-4 font-bold">Status</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const isLow = item.quantityAvailable <= item.minimumStockLevel;
              return (
                <tr key={item.id} className="border-b border-[#171717]/15 hover:bg-[#F8F7F2]">
                  <td className="py-3 px-4 font-semibold">{item.materialName}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {item.quantityAvailable} {item.unit}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {item.minimumStockLevel} {item.unit}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {formatINR(item.purchasePrice)}/{item.unit}
                  </td>
                  <td className={`py-3 px-4 font-bold text-xs ${isLow ? 'text-[#B65C3B]' : 'text-[#536B4E]'}`}>
                    {isLow ? 'Low Stock — Reorder' : 'Healthy Stock'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </BrutalistPanel>
    </AppShell>
  );
}
