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
import { MapboxLocationsMap, type MapLocationPin } from '../../components/maps/MapboxLocationsMap';

export function AnalyticsPage() {
  const { workspace } = useAuth();
  const sales = workspace?.sales ?? [];
  const products = workspace?.products ?? [];
  const marketing = workspace?.marketing ?? [];
  const catalogues = workspace?.catalogues ?? [];
  const expenses = workspace?.expenses ?? [];

  const totals = useMemo(() => {
    const actualRevenue = sales.reduce((a, s) => a + s.totalRevenue, 0);
    const estCost = sales.reduce((a, s) => a + s.estimatedCost, 0);
    const estProfit = sales.reduce((a, s) => a + s.estimatedProfit, 0);
    const operatingExpenses = expenses.reduce((a, e) => a + e.amount, 0);
    return { actualRevenue, estCost, estProfit, operatingExpenses };
  }, [sales, expenses]);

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

      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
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
          <p className="text-xs font-semibold text-[#4A4A45]">Recorded Expenses</p>
          <p className="font-mono tabular-nums text-2xl font-bold mt-1">
            {formatINR(totals.operatingExpenses)}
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
  const { workspace, mapboxAccessToken } = useAuth();
  const biz = workspace?.business;
  const suppliers = workspace?.suppliers ?? [];
  const [filter, setFilter] = useState('');
  const [focusedPinId, setFocusedPinId] = useState<string | null>(null);

  const filteredSuppliers = suppliers.filter(
    (s) =>
      !filter ||
      s.name.toLowerCase().includes(filter.toLowerCase()) ||
      (s.city || '').toLowerCase().includes(filter.toLowerCase()),
  );

  const mapPins = useMemo<MapLocationPin[]>(() => {
    const pins: MapLocationPin[] = [];
    if (
      biz?.locationConsent &&
      typeof biz.latitude === 'number' &&
      typeof biz.longitude === 'number'
    ) {
      pins.push({
        id: `biz-${biz.id}`,
        kind: 'business',
        title: biz.name,
        subtitle: biz.address || [biz.city, biz.state].filter(Boolean).join(', '),
        latitude: biz.latitude,
        longitude: biz.longitude,
      });
    }
    for (const s of filteredSuppliers) {
      if (typeof s.latitude === 'number' && typeof s.longitude === 'number') {
        pins.push({
          id: `sup-${s.id}`,
          kind: 'supplier',
          title: s.name,
          subtitle: s.address || [s.city, s.state].filter(Boolean).join(', '),
          latitude: s.latitude,
          longitude: s.longitude,
        });
      }
    }
    return pins;
  }, [biz, filteredSuppliers]);

  return (
    <AppShell>
      <SectionHeader
        title="Business & Supplier Locations"
        subtitle="Interactive Mapbox supply-chain view. Location coordinates are only stored and shown when explicit permission is granted."
      />

      <BrutalistPanel>
        <MapboxLocationsMap
          accessToken={mapboxAccessToken}
          pins={mapPins}
          focusedPinId={focusedPinId}
          onSelectPin={(pin) => setFocusedPinId(pin.id)}
        />
      </BrutalistPanel>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <BrutalistPanel className="lg:col-span-5 space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[#B65C3B]" />
            <span>Your Business Location</span>
          </h2>
          {biz?.locationConsent ? (
            <div className="text-sm space-y-2">
              <p className="font-bold">{biz.name}</p>
              <p className="text-[#40403C]">
                {biz.address || `${biz.city || ''}, ${biz.state || ''}`}
              </p>
              {typeof biz.latitude === 'number' && typeof biz.longitude === 'number' && (
                <div className="flex items-center justify-between gap-3 pt-1">
                  <p className="font-mono text-xs text-[#252A52]">
                    {biz.latitude}, {biz.longitude}
                  </p>
                  {mapboxAccessToken && (
                    <BrutalistButton
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setFocusedPinId(`biz-${biz.id}`)}
                    >
                      Center on Mapbox
                    </BrutalistButton>
                  )}
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-[#4A4A45]">
              Location sharing is disabled in your Business Profile. Enable consent in Settings or
              Business Profile to plot your workshop on Mapbox.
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
              const hasCoords = typeof s.latitude === 'number' && typeof s.longitude === 'number';
              const osmUrl = hasCoords
                ? `https://www.openstreetmap.org/?mlat=${s.latitude}&mlon=${s.longitude}#map=14/${s.latitude}/${s.longitude}`
                : `https://www.openstreetmap.org/search?query=${encodeURIComponent(`${s.name} ${s.city || ''} ${s.state || 'India'}`)}`;
              return (
                <div
                  key={s.id}
                  className={`border-2 border-[#171717] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    focusedPinId === `sup-${s.id}` ? 'bg-[#EEECE5]' : 'bg-[#F8F7F2]'
                  }`}
                >
                  <div>
                    <p className="font-bold text-sm">{s.name}</p>
                    <p className="text-xs text-[#4A4A45]">
                      {s.address || `${s.city || ''}, ${s.state || ''}`}
                    </p>
                    {hasCoords && (
                      <p className="font-mono text-[11px] text-[#252A52] mt-0.5">
                        {s.latitude}, {s.longitude}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {mapboxAccessToken && hasCoords && (
                      <BrutalistButton
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setFocusedPinId(`sup-${s.id}`)}
                      >
                        Pin on Map
                      </BrutalistButton>
                    )}
                    <a
                      href={osmUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#252A52] underline"
                    >
                      Open Map <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </BrutalistPanel>
      </div>
    </AppShell>
  );
}
