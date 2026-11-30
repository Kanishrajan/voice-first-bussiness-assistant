import React, { useState } from 'react';
import { Edit3, Plus, Trash2, TrendingUp } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import {
  BrutalistButton,
  BrutalistPanel,
  SectionHeader,
  StatusNotice,
} from '../../components/ui/BrutalistUI';
import { useAuth } from '../../lib/auth/AuthContext';
import { apiFetch, formatINR } from '../../lib/api/client';
import type { InventoryItem } from '../../types/voicefirst';

export function SuppliersPage() {
  const { session, activeBusinessId, workspace, refreshWorkspace } = useAuth();
  const [showAdd, setShowAdd] = useState(false);
  const [addMaterialForSupplier, setAddMaterialForSupplier] = useState<string | null>(null);
  const [matForm, setMatForm] = useState({ materialName: '', unit: 'kg', unitPrice: 0 });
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
    if (form.phone.trim().length < 5) {
      setFeedback({ tone: 'error', msg: 'Supplier phone number is required (at least 5 characters).' });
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
          phone: form.phone.trim(),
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
      setForm({
        name: '',
        contactName: '',
        phone: '',
        city: '',
        state: 'Tamil Nadu',
        materialName: '',
        unit: 'kg',
        currentPrice: 0,
      });
      setShowAdd(false);
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Save failed' });
    }
  };

  const handleAddSupplierMaterial = async (e: React.FormEvent, supplierId: string) => {
    e.preventDefault();
    if (!session || !activeBusinessId) {
      setFeedback({ tone: 'error', msg: 'Sign in to add supplier materials.' });
      return;
    }
    try {
      await apiFetch('/api/suppliers/materials', {
        method: 'POST',
        accessToken: session.access_token,
        businessId: activeBusinessId,
        body: JSON.stringify({
          supplierId,
          materialName: matForm.materialName,
          unit: matForm.unit,
          unitPrice: Number(matForm.unitPrice),
        }),
      });
      setFeedback({ tone: 'success', msg: `Added material "${matForm.materialName}".` });
      setMatForm({ materialName: '', unit: 'kg', unitPrice: 0 });
      setAddMaterialForSupplier(null);
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Add material failed' });
    }
  };

  const handleDeleteSupplier = async (id: string, name: string) => {
    if (!session || !activeBusinessId) {
      setFeedback({ tone: 'error', msg: 'Sign in to delete suppliers.' });
      return;
    }
    try {
      await apiFetch(`/api/suppliers/${id}`, {
        method: 'DELETE',
        accessToken: session.access_token,
        businessId: activeBusinessId,
      });
      setFeedback({ tone: 'success', msg: `Deleted supplier "${name}".` });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Delete failed' });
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
              <label className="block text-xs font-bold mb-1">Supplier Name *</label>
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
              <label className="block text-xs font-bold mb-1">Phone *</label>
              <input
                type="tel"
                required
                minLength={5}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98421 00412"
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
                min={0}
                step="0.01"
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
              <div className="flex items-center gap-2">
                <BrutalistButton
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setAddMaterialForSupplier(addMaterialForSupplier === s.id ? null : s.id)
                  }
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Material</span>
                </BrutalistButton>
                <button
                  type="button"
                  aria-label={`Delete ${s.name}`}
                  onClick={() => void handleDeleteSupplier(s.id, s.name)}
                  className="p-2 text-[#991B1B] hover:bg-[#FEE2E2] border border-[#171717]/20 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
            {s.notes && <p className="text-xs text-[#40403C]">{s.notes}</p>}

            {addMaterialForSupplier === s.id && (
              <form
                onSubmit={(e) => void handleAddSupplierMaterial(e, s.id)}
                className="border-2 border-[#171717] bg-[#F8F7F2] p-3 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end text-xs"
              >
                <div className="sm:col-span-2">
                  <label className="block font-bold mb-1">Material Name</label>
                  <input
                    type="text"
                    required
                    value={matForm.materialName}
                    onChange={(e) => setMatForm({ ...matForm, materialName: e.target.value })}
                    className="w-full border border-[#171717] bg-white px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Unit</label>
                  <input
                    type="text"
                    required
                    value={matForm.unit}
                    onChange={(e) => setMatForm({ ...matForm, unit: e.target.value })}
                    className="w-full border border-[#171717] bg-white px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={matForm.unitPrice}
                    onChange={(e) => setMatForm({ ...matForm, unitPrice: Number(e.target.value) })}
                    className="w-full border border-[#171717] bg-white px-2 py-1.5 font-mono"
                  />
                </div>
                <div className="sm:col-span-4 flex gap-2">
                  <BrutalistButton type="submit" size="sm">Add Material</BrutalistButton>
                  <BrutalistButton
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setAddMaterialForSupplier(null)}
                  >
                    Cancel
                  </BrutalistButton>
                </div>
              </form>
            )}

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
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [adjustQty, setAdjustQty] = useState(0);
  const [adjustMin, setAdjustMin] = useState(5);
  const [adjustNotes, setAdjustNotes] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);
  const [entryMode, setEntryMode] = useState<'new' | 'existing'>('new');
  const [form, setForm] = useState({
    productId: '',
    materialName: '',
    unit: 'kg',
    quantityAvailable: 10,
    minimumStockLevel: 5,
    purchasePrice: 100,
  });

  const items = workspace?.inventory ?? [];
  const products = workspace?.products ?? [];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !activeBusinessId) {
      setFeedback({ tone: 'error', msg: 'Sign in to add inventory records.' });
      return;
    }
    try {
      const payload =
        entryMode === 'existing'
          ? {
              productId: form.productId || products[0]?.id,
              unit: form.unit,
              quantityAvailable: form.quantityAvailable,
              minimumStockLevel: form.minimumStockLevel,
              purchasePrice: form.purchasePrice,
            }
          : {
              materialName: form.materialName,
              unit: form.unit,
              quantityAvailable: form.quantityAvailable,
              minimumStockLevel: form.minimumStockLevel,
              purchasePrice: form.purchasePrice,
            };

      await apiFetch('/api/inventory', {
        method: 'POST',
        accessToken: session.access_token,
        businessId: activeBusinessId,
        body: JSON.stringify(payload),
      });
      setFeedback({ tone: 'success', msg: 'Saved inventory stock record.' });
      setShowAdd(false);
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Save failed' });
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !session || !activeBusinessId) {
      setFeedback({ tone: 'error', msg: 'Sign in to adjust inventory stock.' });
      return;
    }
    try {
      await apiFetch(`/api/inventory/${editingItem.id}`, {
        method: 'PATCH',
        accessToken: session.access_token,
        businessId: activeBusinessId,
        body: JSON.stringify({
          quantityAvailable: adjustQty,
          minimumStockLevel: adjustMin,
          movementType: 'adjustment',
          notes: adjustNotes || 'Manual stock adjustment',
        }),
      });
      setFeedback({ tone: 'success', msg: `Adjusted stock for "${editingItem.materialName}".` });
      setEditingItem(null);
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Adjustment failed' });
    }
  };

  return (
    <AppShell>
      <SectionHeader
        title="Materials & Inventory"
        subtitle="Monitor stock levels, unit costs, low-stock alerts, and stock adjustments."
        action={
          <BrutalistButton onClick={() => setShowAdd(!showAdd)}>
            <Plus className="w-4 h-4" />
            <span>{showAdd ? 'Close' : 'Add Stock Item'}</span>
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
        <BrutalistPanel className="space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEntryMode('new')}
              className={`px-3 py-1.5 text-xs font-bold border-2 border-[#171717] cursor-pointer ${
                entryMode === 'new' ? 'bg-[#171717] text-white' : 'bg-white'
              }`}
            >
              New Material / Item
            </button>
            {products.length > 0 && (
              <button
                type="button"
                onClick={() => setEntryMode('existing')}
                className={`px-3 py-1.5 text-xs font-bold border-2 border-[#171717] cursor-pointer ${
                  entryMode === 'existing' ? 'bg-[#171717] text-white' : 'bg-white'
                }`}
              >
                Update Existing Product Stock
              </button>
            )}
          </div>
          <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
            <div className="md:col-span-2">
              {entryMode === 'existing' ? (
                <>
                  <label className="block text-xs font-bold mb-1">Product</label>
                  <select
                    value={form.productId || products[0]?.id || ''}
                    onChange={(e) => setForm({ ...form, productId: e.target.value })}
                    className="w-full border-2 border-[#171717] bg-white px-3 py-2 text-sm"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <>
                  <label className="block text-xs font-bold mb-1">Material / Item Name</label>
                  <input
                    type="text"
                    required
                    value={form.materialName}
                    onChange={(e) => setForm({ ...form, materialName: e.target.value })}
                    className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
                  />
                </>
              )}
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Unit</label>
              <input
                type="text"
                required
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Available</label>
              <input
                type="number"
                step="0.1"
                min={0}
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
                min={0}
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

      {editingItem && (
        <BrutalistPanel className="bg-[#FDF4EC]">
          <h3 className="text-base font-bold mb-2">Adjust Stock: {editingItem.materialName}</h3>
          <form onSubmit={handleAdjustStock} className="flex flex-wrap gap-3 items-end">
            <div>
              <label className="block text-xs font-bold mb-1">Available ({editingItem.unit})</label>
              <input
                type="number"
                step="0.1"
                min={0}
                required
                value={adjustQty}
                onChange={(e) => setAdjustQty(Number(e.target.value))}
                className="border-2 border-[#171717] bg-white px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Min Alert Level</label>
              <input
                type="number"
                step="0.1"
                min={0}
                required
                value={adjustMin}
                onChange={(e) => setAdjustMin(Number(e.target.value))}
                className="border-2 border-[#171717] bg-white px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="flex-1 min-w-[180px]">
              <label className="block text-xs font-bold mb-1">Notes</label>
              <input
                type="text"
                value={adjustNotes}
                onChange={(e) => setAdjustNotes(e.target.value)}
                placeholder="Restock or physical count adjustment"
                className="w-full border-2 border-[#171717] bg-white px-3 py-2 text-sm"
              />
            </div>
            <BrutalistButton type="submit" variant="accent">Save Adjustment</BrutalistButton>
            <BrutalistButton type="button" variant="secondary" onClick={() => setEditingItem(null)}>
              Cancel
            </BrutalistButton>
          </form>
        </BrutalistPanel>
      )}

      <BrutalistPanel className="overflow-x-auto p-0">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b-2 border-[#171717] bg-[#F8F7F2]">
              <th className="py-3 px-4 font-bold">Item / Material</th>
              <th className="py-3 px-4 font-bold text-right">Available</th>
              <th className="py-3 px-4 font-bold text-right">Minimum</th>
              <th className="py-3 px-4 font-bold text-right">Unit Cost</th>
              <th className="py-3 px-4 font-bold">Status</th>
              <th className="py-3 px-4 font-bold text-right">Action</th>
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
                  <td className="py-3 px-4 text-right">
                    <BrutalistButton
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setEditingItem(item);
                        setAdjustQty(item.quantityAvailable);
                        setAdjustMin(item.minimumStockLevel);
                        setAdjustNotes('');
                      }}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Adjust</span>
                    </BrutalistButton>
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
