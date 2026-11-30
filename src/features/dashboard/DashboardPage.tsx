import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, Bell, Check, Mic, Plus, RefreshCw } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import {
  BrutalistButton,
  BrutalistPanel,
  EmptyState,
  SectionHeader,
  SkeletonRows,
  StatusNotice,
} from '../../components/ui/BrutalistUI';
import { useAuth } from '../../lib/auth/AuthContext';
import { apiFetch, formatINR } from '../../lib/api/client';

const CHART_COLORS = ['#252A52', '#B65C3B', '#536B4E', '#171717', '#7A6F5D'];

export function DashboardPage() {
  const {
    session,
    activeBusinessId,
    demoMode,
    workspace,
    workspaceLoading,
    workspaceError,
    refreshWorkspace,
  } = useAuth();
  const navigate = useNavigate();
  const [dateRange, setDateRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');

  const products = workspace?.products ?? [];
  const inventory = workspace?.inventory ?? [];
  const sales = workspace?.sales ?? [];
  const suppliers = workspace?.suppliers ?? [];
  const recommendations = workspace?.recommendations ?? [];
  const unreadNotifications = (workspace?.notifications ?? []).filter((n) => !n.isRead);

  const filteredSales = useMemo(() => {
    if (dateRange === 'all') return sales;
    const days = dateRange === '7d' ? 7 : dateRange === '30d' ? 30 : 90;
    const cutoff = Date.now() - days * 86_400_000;
    return sales.filter((s) => new Date(s.saleDate).getTime() >= cutoff);
  }, [sales, dateRange]);

  const metrics = useMemo(() => {
    const totalRevenue = filteredSales.reduce((acc, s) => acc + s.totalRevenue, 0);
    const totalCost = filteredSales.reduce((acc, s) => acc + s.estimatedCost, 0);
    const estimatedProfit = filteredSales.reduce((acc, s) => acc + s.estimatedProfit, 0);
    const avgMargin =
      products.length > 0
        ? products.reduce((acc, p) => {
            const m = p.sellingPrice > 0 ? ((p.sellingPrice - p.unitCost) / p.sellingPrice) * 100 : 0;
            return acc + m;
          }, 0) / products.length
        : 0;
    const lowStockCount = inventory.filter(
      (item) => item.quantityAvailable <= item.minimumStockLevel,
    ).length;

    return {
      totalProducts: products.length,
      totalRevenue,
      estimatedProfit,
      totalCost,
      avgMargin,
      lowStockCount,
    };
  }, [filteredSales, products, inventory]);

  const revenueSeries = useMemo(() => {
    return filteredSales
      .slice()
      .sort((a, b) => new Date(a.saleDate).getTime() - new Date(b.saleDate).getTime())
      .map((s) => ({
        date: new Date(s.saleDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        revenue: s.totalRevenue,
        expenses: s.estimatedCost,
        profit: s.estimatedProfit,
      }));
  }, [filteredSales]);

  const productMarginData = useMemo(() => {
    return products.map((p) => ({
      name: p.name.length > 22 ? `${p.name.slice(0, 22)}...` : p.name,
      margin:
        p.sellingPrice > 0
          ? Number((((p.sellingPrice - p.unitCost) / p.sellingPrice) * 100).toFixed(1))
          : 0,
    }));
  }, [products]);

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    products.forEach((p) => {
      map.set(p.category, (map.get(p.category) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [products]);

  const materialComparisonData = useMemo(() => {
    const rows: Array<{ name: string; previous: number; current: number }> = [];
    suppliers.forEach((s) => {
      s.materials.forEach((m) => {
        rows.push({
          name: m.materialName.length > 18 ? `${m.materialName.slice(0, 18)}...` : m.materialName,
          previous: m.previousPrice ?? m.currentPrice,
          current: m.currentPrice,
        });
      });
    });
    return rows;
  }, [suppliers]);

  const pendingReviews = products.filter((p) => p.needsPriceReview);
  const needsBusinessOnboarding = Boolean(
    session && !demoMode && !workspaceLoading && !workspace?.business,
  );

  const handleMarkNotificationRead = async (id: string) => {
    if (!session || !activeBusinessId) return;
    await apiFetch(`/api/notifications/${id}/read`, {
      method: 'PATCH',
      accessToken: session.access_token,
      businessId: activeBusinessId,
    });
    await refreshWorkspace();
  };

  return (
    <AppShell>
      <SectionHeader
        title="Business Intelligence Dashboard"
        subtitle={
          workspace?.isSampleData
            ? 'Showing clearly labelled sample data for Madurai Handcraft Works (Currency: INR).'
            : 'Live business overview backed by your PostgreSQL workspace.'
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex border-2 border-[#171717] bg-white">
              {(['7d', '30d', '90d', 'all'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setDateRange(r)}
                  className={`px-3 py-1.5 text-xs font-bold uppercase cursor-pointer ${
                    dateRange === r ? 'bg-[#171717] text-white' : 'text-[#171717] hover:bg-[#EEECE5]'
                  }`}
                >
                  {r === 'all' ? 'All' : r}
                </button>
              ))}
            </div>
            <BrutalistButton size="sm" variant="secondary" onClick={() => void refreshWorkspace()}>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </BrutalistButton>
          </div>
        }
      />

      {workspaceError && (
        <StatusNotice tone="error" title="Workspace Error" message={workspaceError} />
      )}

      {unreadNotifications.length > 0 && (
        <BrutalistPanel className="bg-[#FDF4EC] space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#B65C3B]">
            <Bell className="w-4 h-4" />
            <span>Workspace Alerts ({unreadNotifications.length})</span>
          </div>
          <div className="space-y-2">
            {unreadNotifications.slice(0, 4).map((n) => (
              <div
                key={n.id}
                className="flex flex-wrap items-center justify-between gap-2 border-t border-[#171717]/15 pt-2 text-xs"
              >
                <div>
                  <span className="font-bold text-[#171717]">{n.title}: </span>
                  <span className="text-[#40403C]">{n.message}</span>
                </div>
                <div className="flex items-center gap-2">
                  {n.actionUrl && (
                    <button
                      type="button"
                      onClick={() => navigate(n.actionUrl!)}
                      className="font-bold underline text-[#252A52] cursor-pointer"
                    >
                      Open
                    </button>
                  )}
                  {session && (
                    <button
                      type="button"
                      onClick={() => void handleMarkNotificationRead(n.id)}
                      className="inline-flex items-center gap-1 border border-[#171717] bg-white px-2 py-0.5 font-semibold cursor-pointer hover:bg-[#EEECE5]"
                    >
                      <Check className="w-3 h-3" />
                      <span>Dismiss</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </BrutalistPanel>
      )}

      {workspaceLoading ? (
        <SkeletonRows count={6} />
      ) : needsBusinessOnboarding ? (
        <EmptyState
          title="Welcome to VoiceFirst — Complete Your Business Profile"
          description="Your email and session are verified! Set up your business name, city, and preferred voice language to start adding products, materials, and catalogues."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <BrutalistButton variant="accent" onClick={() => navigate('/onboarding')}>
                <span>Set Up Business Profile</span>
              </BrutalistButton>
              <BrutalistButton variant="secondary" onClick={() => navigate('/settings')}>
                <span>Account Settings</span>
              </BrutalistButton>
            </div>
          }
        />
      ) : products.length === 0 ? (
        <EmptyState
          title="Your workspace has no products yet"
          description="Use the Voice Assistant to describe your first product in Tamil, English, Hindi, or any regional language — or add one manually."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <BrutalistButton variant="accent" onClick={() => navigate('/assistant')}>
                <Mic className="w-4 h-4" />
                <span>Speak First Product</span>
              </BrutalistButton>
              <BrutalistButton variant="primary" onClick={() => navigate('/products/new')}>
                <Plus className="w-4 h-4" />
                <span>Add Product Manually</span>
              </BrutalistButton>
            </div>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <BrutalistPanel className="p-4">
              <p className="text-xs font-semibold text-[#4A4A45]">Total Products</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#171717] mt-1">
                {metrics.totalProducts}
              </p>
            </BrutalistPanel>
            <BrutalistPanel className="p-4">
              <p className="text-xs font-semibold text-[#4A4A45]">Recorded Revenue</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#252A52] mt-1">
                {formatINR(metrics.totalRevenue)}
              </p>
            </BrutalistPanel>
            <BrutalistPanel className="p-4">
              <p className="text-xs font-semibold text-[#4A4A45]">Estimated Profit</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#536B4E] mt-1">
                {formatINR(metrics.estimatedProfit)}
              </p>
            </BrutalistPanel>
            <BrutalistPanel className="p-4">
              <p className="text-xs font-semibold text-[#4A4A45]">Production Cost</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#171717] mt-1">
                {formatINR(metrics.totalCost)}
              </p>
            </BrutalistPanel>
            <BrutalistPanel className="p-4">
              <p className="text-xs font-semibold text-[#4A4A45]">Avg. Profit Margin</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#171717] mt-1">
                {metrics.avgMargin.toFixed(1)}%
              </p>
            </BrutalistPanel>
            <BrutalistPanel className="p-4">
              <p className="text-xs font-semibold text-[#4A4A45]">Low-Stock Items</p>
              <p
                className={`font-mono tabular-nums text-2xl font-bold mt-1 ${
                  metrics.lowStockCount > 0 ? 'text-[#B65C3B]' : 'text-[#536B4E]'
                }`}
              >
                {metrics.lowStockCount}
              </p>
            </BrutalistPanel>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <BrutalistPanel>
              <h2 className="text-base font-bold text-[#171717] mb-4">
                1. Recorded Revenue Over Time
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={revenueSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                    <Line type="monotone" dataKey="revenue" stroke="#252A52" strokeWidth={3} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </BrutalistPanel>

            <BrutalistPanel>
              <h2 className="text-base font-bold text-[#171717] mb-4">
                2. Production Cost vs Recorded Revenue
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revenueSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                    <Legend />
                    <Bar dataKey="revenue" name="Revenue" fill="#252A52" />
                    <Bar dataKey="expenses" name="Est. Cost" fill="#B65C3B" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </BrutalistPanel>

            <BrutalistPanel>
              <h2 className="text-base font-bold text-[#171717] mb-4">
                3. Profit Margin by Product (%)
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={productMarginData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E0" />
                    <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <YAxis dataKey="name" type="category" width={140} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v) => `${v ?? 0}%`} />
                    <Bar dataKey="margin" fill="#536B4E" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </BrutalistPanel>

            <BrutalistPanel>
              <h2 className="text-base font-bold text-[#171717] mb-4">
                4. Estimated Profit Performance Trend
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={revenueSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                    <Area
                      type="monotone"
                      dataKey="profit"
                      stroke="#536B4E"
                      fill="#536B4E"
                      fillOpacity={0.2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </BrutalistPanel>

            <BrutalistPanel>
              <h2 className="text-base font-bold text-[#171717] mb-4">
                5. Product Category Distribution
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={88}
                      paddingAngle={2}
                    >
                      {categoryData.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </BrutalistPanel>

            <BrutalistPanel>
              <h2 className="text-base font-bold text-[#171717] mb-4">
                6. Raw Material Cost Comparison (Previous vs Current ₹)
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={materialComparisonData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                    <Legend />
                    <Bar dataKey="previous" name="Previous Rate" fill="#9CA3AF" />
                    <Bar dataKey="current" name="Current Rate" fill="#B65C3B" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </BrutalistPanel>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <BrutalistPanel>
              <h3 className="text-base font-bold mb-3">Latest AI &amp; Pricing Recommendations</h3>
              {recommendations.length === 0 ? (
                <p className="text-sm text-[#4A4A45]">No pending pricing reviews right now.</p>
              ) : (
                <div className="space-y-3">
                  {recommendations.slice(0, 3).map((r) => (
                    <div key={r.id} className="border-t border-[#171717]/15 pt-3 text-sm">
                      <p className="font-bold">{r.productName || 'Product Pricing Update'}</p>
                      <p className="text-xs text-[#4A4A45] mt-0.5">{r.triggerReason}</p>
                      <div className="flex items-center justify-between mt-2">
                        <span className="font-mono tabular-nums font-bold text-[#252A52]">
                          Suggested: {formatINR(r.suggestedSellingPrice)}
                        </span>
                        <button
                          type="button"
                          onClick={() => navigate('/pricing-engine')}
                          className="text-xs font-bold underline flex items-center gap-1 cursor-pointer"
                        >
                          Review <ArrowUpRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </BrutalistPanel>

            <BrutalistPanel>
              <h3 className="text-base font-bold mb-3">Products Requiring Price Review</h3>
              {pendingReviews.length === 0 ? (
                <p className="text-sm text-[#4A4A45]">All product prices are aligned with current material costs.</p>
              ) : (
                <div className="space-y-3">
                  {pendingReviews.map((p) => (
                    <div key={p.id} className="border-t border-[#171717]/15 pt-3 flex items-center justify-between gap-2 text-sm">
                      <div>
                        <p className="font-bold">{p.name}</p>
                        <p className="text-xs text-[#4A4A45] font-mono tabular-nums">
                          Unit Cost: {formatINR(p.unitCost)} · Current: {formatINR(p.sellingPrice)}
                        </p>
                      </div>
                      <BrutalistButton size="sm" variant="accent" onClick={() => navigate('/pricing-engine')}>
                        Review
                      </BrutalistButton>
                    </div>
                  ))}
                </div>
              )}
            </BrutalistPanel>

            <BrutalistPanel>
              <h3 className="text-base font-bold mb-3">Quick Actions</h3>
              <div className="grid grid-cols-1 gap-2.5">
                <BrutalistButton variant="accent" onClick={() => navigate('/assistant')}>
                  <Mic className="w-4 h-4" />
                  <span>Add Product by Voice</span>
                </BrutalistButton>
                <BrutalistButton variant="secondary" onClick={() => navigate('/suppliers')}>
                  <span>Log Supplier Rate Update</span>
                </BrutalistButton>
                <BrutalistButton variant="secondary" onClick={() => navigate('/catalogue')}>
                  <span>Export Digital Catalogue PDF</span>
                </BrutalistButton>
              </div>
            </BrutalistPanel>
          </div>
        </>
      )}
    </AppShell>
  );
}
