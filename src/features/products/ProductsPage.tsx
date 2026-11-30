import React, { useMemo, useState } from 'react';
import { Layers, Plus, Search, ShoppingBag, Trash2, Upload } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import {
  BrutalistButton,
  BrutalistPanel,
  EmptyState,
  SectionHeader,
  StatusNotice,
} from '../../components/ui/BrutalistUI';
import { useAuth } from '../../lib/auth/AuthContext';
import { apiFetch, formatINR } from '../../lib/api/client';
import type { ProductItem } from '../../types/voicefirst';

export function ProductsPage({ defaultCreateOpen = false }: { defaultCreateOpen?: boolean }) {
  const { session, activeBusinessId, workspace, refreshWorkspace } = useAuth();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [showForm, setShowForm] = useState(defaultCreateOpen);
  const [editing, setEditing] = useState<ProductItem | null>(null);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);
  const [bomTargetId, setBomTargetId] = useState<string | null>(null);
  const [bomForm, setBomForm] = useState({
    materialName: '',
    quantity: 1,
    unit: 'kg',
    costPerUnit: 0,
    supplierName: '',
  });

  const [form, setForm] = useState({
    name: '',
    sku: '',
    category: 'Brassware',
    unit: 'piece',
    materialsSummary: '',
    productionMethod: '',
    description: '',
    unitCost: 0,
    sellingPrice: 0,
    stockQuantity: 10,
    minimumStockLevel: 5,
    primarySupplierId: '',
  });

  const products = workspace?.products ?? [];
  const suppliers = workspace?.suppliers ?? [];

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.category)))],
    [products],
  );

  const filtered = useMemo(() => {
    return products.filter((p) => {
      const matchesCat = categoryFilter === 'All' || p.category === categoryFilter;
      const q = search.toLowerCase();
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.materialsSummary || '').toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [products, categoryFilter, search]);

  const resetForm = () => {
    setForm({
      name: '',
      sku: '',
      category: 'Brassware',
      unit: 'piece',
      materialsSummary: '',
      productionMethod: '',
      description: '',
      unitCost: 0,
      sellingPrice: 0,
      stockQuantity: 10,
      minimumStockLevel: 5,
      primarySupplierId: '',
    });
  };

  const openEdit = (p: ProductItem) => {
    setEditing(p);
    setForm({
      name: p.name,
      sku: p.sku || '',
      category: p.category,
      unit: p.unit || 'piece',
      materialsSummary: p.materialsSummary || '',
      productionMethod: p.productionMethod || '',
      description: p.description || '',
      unitCost: p.unitCost,
      sellingPrice: p.sellingPrice,
      stockQuantity: p.stockQuantity,
      minimumStockLevel: p.minimumStockLevel ?? 5,
      primarySupplierId: p.primarySupplierId || '',
    });
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !activeBusinessId) {
      setFeedback({ tone: 'error', msg: 'Sign in to create or edit persistent products.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const payload = {
        ...form,
        status: editing?.status || 'active',
        primarySupplierId: form.primarySupplierId || null,
      };
      if (editing) {
        await apiFetch(`/api/products/${editing.id}`, {
          method: 'PATCH',
          accessToken: session.access_token,
          businessId: activeBusinessId,
          body: JSON.stringify(payload),
        });
        setFeedback({ tone: 'success', msg: `Updated "${form.name}".` });
      } else {
        await apiFetch('/api/products', {
          method: 'POST',
          accessToken: session.access_token,
          businessId: activeBusinessId,
          body: JSON.stringify(payload),
        });
        setFeedback({ tone: 'success', msg: `Created "${form.name}".` });
      }
      setShowForm(false);
      setEditing(null);
      resetForm();
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddBomMaterial = async (e: React.FormEvent, productId: string) => {
    e.preventDefault();
    if (!session || !activeBusinessId) {
      setFeedback({ tone: 'error', msg: 'Sign in to add bill-of-materials items.' });
      return;
    }
    try {
      await apiFetch(`/api/products/${productId}/materials`, {
        method: 'POST',
        accessToken: session.access_token,
        businessId: activeBusinessId,
        body: JSON.stringify(bomForm),
      });
      setBomForm({ materialName: '', quantity: 1, unit: 'kg', costPerUnit: 0, supplierName: '' });
      setBomTargetId(null);
      setFeedback({ tone: 'success', msg: 'Added bill-of-materials item.' });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Failed to add material' });
    }
  };

  const handleDelete = async (p: ProductItem) => {
    if (!session || !activeBusinessId) {
      setFeedback({ tone: 'error', msg: 'Sign in to delete persistent products.' });
      return;
    }
    try {
      await apiFetch(`/api/products/${p.id}`, {
        method: 'DELETE',
        accessToken: session.access_token,
        businessId: activeBusinessId,
      });
      setFeedback({ tone: 'success', msg: `Deleted "${p.name}".` });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Delete failed' });
    }
  };

  const handleImageUpload = async (productId: string, file: File) => {
    if (!session || !activeBusinessId) {
      setFeedback({ tone: 'error', msg: 'Sign in to upload files to private Supabase Storage.' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFeedback({ tone: 'error', msg: 'Image must be under 5 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64Data = String(reader.result || '').split(',')[1] || '';
      try {
        const uploaded = await apiFetch<{ signedUrl: string }>('/api/storage/upload', {
          method: 'POST',
          accessToken: session.access_token,
          businessId: activeBusinessId,
          body: JSON.stringify({
            bucket: 'product-images',
            fileName: file.name,
            mimeType: file.type,
            base64Data,
            productId,
          }),
        });
        setSignedUrls((prev) => ({ ...prev, [productId]: uploaded.signedUrl }));
        setFeedback({ tone: 'success', msg: 'Uploaded product photo to private Supabase bucket.' });
        await refreshWorkspace();
      } catch (err) {
        setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Upload failed' });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleQuickSale = async (p: ProductItem) => {
    if (!session || !activeBusinessId) {
      setFeedback({ tone: 'error', msg: 'Sign in to record real sales transactions.' });
      return;
    }
    try {
      await apiFetch('/api/sales', {
        method: 'POST',
        accessToken: session.access_token,
        businessId: activeBusinessId,
        body: JSON.stringify({ productId: p.id, quantitySold: 1, channel: 'Direct Workshop' }),
      });
      setFeedback({ tone: 'success', msg: `Recorded 1 unit sale for "${p.name}".` });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Sale failed' });
    }
  };

  return (
    <AppShell>
      <SectionHeader
        title="Product Management"
        subtitle="Manage product specifications, unit costs, selling prices, private storage images, and inventory stock."
        action={
          <BrutalistButton
            onClick={() => {
              setEditing(null);
              resetForm();
              setShowForm(!showForm);
            }}
          >
            <Plus className="w-4 h-4" />
            <span>{showForm ? 'Close Form' : 'Add Product'}</span>
          </BrutalistButton>
        }
      />

      {feedback && (
        <StatusNotice
          tone={feedback.tone}
          title={feedback.tone === 'success' ? 'Success' : 'Action Notice'}
          message={feedback.msg}
        />
      )}

      {showForm && (
        <BrutalistPanel>
          <h2 className="text-lg font-bold mb-4">
            {editing ? `Edit ${editing.name}` : 'Create New Product'}
          </h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1">Product Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Category</label>
              <input
                type="text"
                required
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Unit Cost (₹)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                required
                value={form.unitCost}
                onChange={(e) => setForm({ ...form, unitCost: Number(e.target.value) })}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Selling Price (₹)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                required
                value={form.sellingPrice}
                onChange={(e) => setForm({ ...form, sellingPrice: Number(e.target.value) })}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-bold mb-1">Stock Qty</label>
                <input
                  type="number"
                  min={0}
                  value={form.stockQuantity}
                  onChange={(e) => setForm({ ...form, stockQuantity: Number(e.target.value) })}
                  className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Min Alert</label>
                <input
                  type="number"
                  min={0}
                  value={form.minimumStockLevel}
                  onChange={(e) => setForm({ ...form, minimumStockLevel: Number(e.target.value) })}
                  className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Unit</label>
                <input
                  type="text"
                  required
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  placeholder="piece"
                  className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Primary Supplier</label>
              <select
                value={form.primarySupplierId}
                onChange={(e) => setForm({ ...form, primarySupplierId: e.target.value })}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm bg-white"
              >
                <option value="">None selected</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-bold mb-1">Materials Used</label>
              <input
                type="text"
                value={form.materialsSummary}
                onChange={(e) => setForm({ ...form, materialsSummary: e.target.value })}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-bold mb-1">Description</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2 flex gap-3">
              <BrutalistButton type="submit" disabled={busy}>
                {busy ? 'Saving...' : editing ? 'Update Product' : 'Save Product'}
              </BrutalistButton>
              <BrutalistButton type="button" variant="secondary" onClick={() => setShowForm(false)}>
                Cancel
              </BrutalistButton>
            </div>
          </form>
        </BrutalistPanel>
      )}

      {/* Search & Category Filter */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#4A4A45]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products or materials..."
            className="w-full border-2 border-[#171717] bg-white pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-1 border-2 border-[#171717] bg-white p-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1 text-xs font-bold cursor-pointer ${
                categoryFilter === cat ? 'bg-[#171717] text-white' : 'text-[#171717] hover:bg-[#EEECE5]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching products"
          description="Try clearing your search filter or add a new product."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filtered.map((p) => {
            const margin =
              p.sellingPrice > 0
                ? (((p.sellingPrice - p.unitCost) / p.sellingPrice) * 100).toFixed(1)
                : '0.0';
            const imgSrc =
              signedUrls[p.id] ||
              p.images?.[0]?.signedUrl ||
              p.imageUrl ||
              p.images?.[0]?.localAssetUrl ||
              null;

            return (
              <BrutalistPanel key={p.id} className="flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="h-44 border-2 border-[#171717] bg-[#EEECE5] overflow-hidden relative flex items-center justify-center">
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-xs font-semibold text-[#4A4A45]">No Photo Uploaded</span>
                    )}
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4A4A45]">
                      <span>
                        {p.category} · Stock: {p.stockQuantity} {p.unit || 'piece'} · {p.status}
                      </span>
                      {p.needsPriceReview && (
                        <span className="font-bold text-[#B65C3B] border border-[#B65C3B] px-1.5 py-0.5 bg-[#FDF4EC]">
                          Price Review Suggested
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-bold text-[#171717] mt-1">{p.name}</h3>
                    {p.description && (
                      <p className="text-xs text-[#40403C] mt-1 line-clamp-2">{p.description}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-3 border-t border-b border-[#171717]/15 py-2.5 text-xs">
                    <div>
                      <p className="text-[#4A4A45]">Unit Cost</p>
                      <p className="font-mono tabular-nums font-bold">{formatINR(p.unitCost)}</p>
                    </div>
                    <div>
                      <p className="text-[#4A4A45]">Selling</p>
                      <p className="font-mono tabular-nums font-bold text-[#252A52]">
                        {formatINR(p.sellingPrice)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#4A4A45]">Margin</p>
                      <p className="font-mono tabular-nums font-bold text-[#536B4E]">{margin}%</p>
                    </div>
                  </div>

                  {(p.materials?.length ?? 0) > 0 && (
                    <div className="text-xs space-y-1 bg-[#F8F7F2] border border-[#171717]/20 p-2">
                      <p className="font-bold text-[#171717]">Materials:</p>
                      {p.materials!.map((m) => (
                        <p key={m.id} className="text-[#40403C]">
                          {m.materialName} — {m.quantity} {m.unit} ({formatINR(m.costPerUnit)}/{m.unit})
                        </p>
                      ))}
                    </div>
                  )}

                  {bomTargetId === p.id && (
                    <form
                      onSubmit={(e) => void handleAddBomMaterial(e, p.id)}
                      className="border-2 border-[#171717] bg-[#F8F7F2] p-2.5 space-y-2 text-xs"
                    >
                      <p className="font-bold">Add Bill-of-Materials Item</p>
                      <input
                        type="text"
                        required
                        placeholder="Material name"
                        value={bomForm.materialName}
                        onChange={(e) => setBomForm({ ...bomForm, materialName: e.target.value })}
                        className="w-full border border-[#171717] bg-white px-2 py-1"
                      />
                      <div className="grid grid-cols-3 gap-1.5">
                        <input
                          type="number"
                          step="0.01"
                          min={0.01}
                          required
                          placeholder="Qty"
                          value={bomForm.quantity}
                          onChange={(e) => setBomForm({ ...bomForm, quantity: Number(e.target.value) })}
                          className="border border-[#171717] bg-white px-2 py-1 font-mono"
                        />
                        <input
                          type="text"
                          required
                          placeholder="Unit"
                          value={bomForm.unit}
                          onChange={(e) => setBomForm({ ...bomForm, unit: e.target.value })}
                          className="border border-[#171717] bg-white px-2 py-1"
                        />
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          required
                          placeholder="₹/unit"
                          value={bomForm.costPerUnit}
                          onChange={(e) => setBomForm({ ...bomForm, costPerUnit: Number(e.target.value) })}
                          className="border border-[#171717] bg-white px-2 py-1 font-mono"
                        />
                      </div>
                      <div className="flex gap-2">
                        <BrutalistButton type="submit" size="sm">Save</BrutalistButton>
                        <BrutalistButton type="button" size="sm" variant="secondary" onClick={() => setBomTargetId(null)}>
                          Cancel
                        </BrutalistButton>
                      </div>
                    </form>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <BrutalistButton size="sm" variant="secondary" onClick={() => openEdit(p)}>
                    Edit
                  </BrutalistButton>
                  <BrutalistButton size="sm" variant="accent" onClick={() => void handleQuickSale(p)}>
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>+1 Sale</span>
                  </BrutalistButton>
                  <BrutalistButton
                    size="sm"
                    variant="secondary"
                    onClick={() => setBomTargetId(bomTargetId === p.id ? null : p.id)}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>+BOM</span>
                  </BrutalistButton>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border-2 border-[#171717] bg-white text-xs font-semibold cursor-pointer hover:bg-[#EEECE5]">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Photo</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleImageUpload(p.id, file);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    aria-label={`Delete ${p.name}`}
                    onClick={() => void handleDelete(p)}
                    className="ml-auto p-2 text-[#991B1B] hover:bg-[#FEE2E2] border border-[#171717]/20 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </BrutalistPanel>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
