import { useMemo, useState } from 'react';
import { Download, ExternalLink, MapPin } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../../components/layout/AppShell';
import {
  BrutalistButton,
  BrutalistPanel,
  SectionHeader,
  StatusNotice,
} from '../../components/ui/BrutalistUI';
import { useAuth } from '../../lib/auth/AuthContext';
import { formatINR } from '../../lib/api/client';

export function AnalyticsPage() {
  const { workspace } = useAuth();
  const sales = workspace?.sales ?? [];
  const products = workspace?.products ?? [];
  const marketing = workspace?.marketing ?? [];
  const catalogues = workspace?.catalogues ?? [];

  const totals = useMemo(() => {
    const actualRevenue = sales.reduce((a, s) => a + s.totalRevenue, 0);
    const estCost = sales.reduce((a, s) => a + s.estimatedCost, 0);
    const estProfit = sales.reduce((a, s) => a + s.estimatedProfit, 0);
    return { actualRevenue, estCost, estProfit };
  }, [sales]);

  const exportCsv = () => {
    const header = 'Sale Date,Product,Channel,Qty,Unit Price INR,Recorded Revenue INR,Estimated Cost INR,Estimated Profit INR\n';
    const rows = sales
      .map(
        (s) =>
          `${s.saleDate},"${s.productName || 'Product'}","${s.channel}",${s.quantitySold},${s.unitSellingPrice},${s.totalRevenue},${s.estimatedCost},${s.estimatedProfit}`,
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'voicefirst-analytics-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell>
      <SectionHeader
        title="Business Analytics & Reports"
        subtitle="Actual recorded sales are clearly separated from estimated cost and profit projections."
        action={
          <BrutalistButton variant="secondary" onClick={exportCsv}>
            <Download className="w-4 h-4" />
            <span>Export CSV Report</span>
          </BrutalistButton>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <BrutalistPanel className="p-4">
          <p className="text-xs font-semibold text-[#4A4A45]">Actual Recorded Sales</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#252A52] mt-1">
            {formatINR(totals.actualRevenue)}
          </p>
        </BrutalistPanel>
        <BrutalistPanel className="p-4">
          <p className="text-xs font-semibold text-[#4A4A45]">Estimated Production Cost</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#B65C3B] mt-1">
            {formatINR(totals.estCost)}
          </p>
        </BrutalistPanel>
        <BrutalistPanel className="p-4">
          <p className="text-xs font-semibold text-[#4A4A45]">Estimated Net Profit</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#536B4E] mt-1">
            {formatINR(totals.estProfit)}
          </p>
        </BrutalistPanel>
        <BrutalistPanel className="p-4">
          <p className="text-xs font-semibold text-[#4A4A45]">Saved Marketing / Catalogues</p>
          <p className="font-mono tabular-nums text-2xl font-bold mt-1">
            {marketing.length} / {catalogues.length}
          </p>
        </BrutalistPanel>
      </div>

      <BrutalistPanel>
        <h2 className="text-base font-bold mb-4">Product Unit Economics Comparison</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={products}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E0" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
              <Bar dataKey="unitCost" name="Unit Cost (₹)" fill="#B65C3B" />
              <Bar dataKey="sellingPrice" name="Selling Price (₹)" fill="#252A52" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </BrutalistPanel>
    </AppShell>
  );
}

export function LocationsPage() {
  const { workspace, health } = useAuth();
  const biz = workspace?.business;
  const suppliers = workspace?.suppliers ?? [];
  const [filter, setFilter] = useState('');

  const filteredSuppliers = suppliers.filter(
    (s) =>
      !filter ||
      s.name.toLowerCase().includes(filter.toLowerCase()) ||
      (s.city || '').toLowerCase().includes(filter.toLowerCase()),
  );

  return (
    <AppShell>
      <SectionHeader
        title="Business & Supplier Locations"
        subtitle="Location coordinates are only stored and shown when explicit permission is granted."
      />

      {!health?.integrations.mapsProvider && (
        <StatusNotice
          tone="info"
          title="Interactive Map Provider Key Optional"
          message="MAPBOX_ACCESS_TOKEN or GOOGLE_MAPS_API_KEY is not configured. Showing coordinate directory and direct map direction links."
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <BrutalistPanel className="lg:col-span-5 space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[#B65C3B]" />
            <span>Your Business Location</span>
          </h2>
          {biz?.locationConsent ? (
            <div className="text-sm space-y-1">
              <p className="font-bold">{biz.name}</p>
              <p className="text-[#40403C]">
                {biz.address || `${biz.city || ''}, ${biz.state || ''}`}
              </p>
              {biz.latitude && biz.longitude && (
                <p className="font-mono text-xs text-[#252A52]">
                  {biz.latitude}, {biz.longitude}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-[#4A4A45]">
              Location sharing is disabled in your Business Profile. Enable consent in Settings to
              plot your workshop.
            </p>
          )}
        </BrutalistPanel>

        <BrutalistPanel className="lg:col-span-7 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Supplier Directory ({filteredSuppliers.length})</h2>
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter by city or supplier..."
              className="border-2 border-[#171717] px-3 py-1.5 text-sm"
            />
          </div>
          <div className="space-y-3">
            {filteredSuppliers.map((s) => {
              const query = encodeURIComponent(`${s.name} ${s.city || ''} ${s.state || 'India'}`);
              return (
                <div
                  key={s.id}
                  className="border-2 border-[#171717] bg-[#F8F7F2] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-bold text-sm">{s.name}</p>
                    <p className="text-xs text-[#4A4A45]">
                      {s.address || `${s.city || ''}, ${s.state || ''}`}
                    </p>
                  </div>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${query}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#252A52] underline shrink-0"
                  >
                    Directions <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              );
            })}
          </div>
        </BrutalistPanel>
      </div>
    </AppShell>
  );
}
