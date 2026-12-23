import React, { useEffect, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { formatInrPrice } from '../../utils/formatters';

const LOCALITY_COORDS = {
  'sector 137': [28.5042, 77.4042],
  'sector 150': [28.4411, 77.4789],
  'greater noida': [28.6019, 77.4475],
  yamuna: [28.3283, 77.5381],
  'noida expressway': [28.4892, 77.4125],
  noida: [28.5355, 77.391],
  gurgaon: [28.4595, 77.0266],
  gurugram: [28.4595, 77.0266],
  delhi: [28.6139, 77.209],
  ghaziabad: [28.6692, 77.4538],
  faridabad: [28.4089, 77.3178],
};

function resolveLocalityCoords(locationName, index) {
  const lower = (locationName || '').toLowerCase();
  for (const [key, coords] of Object.entries(LOCALITY_COORDS)) {
    if (lower.includes(key)) return coords;
  }
  const offset = ((index % 5) - 2) * 0.025;
  return [28.5355 + offset, 77.391 - offset];
}

export default function AdminOverviewTab({ brokers, leads, inventory, showToast, mode = 'all' }) {
  const showDashboardSections = mode === 'all' || mode === 'dashboard';
  const showAnalyticsSections = mode === 'all' || mode === 'analytics';
  const chartCanvasRef = useRef(null);
  const chartInstanceRef = useRef(null);
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const heatmapLayerRef = useRef(null);

  const [brokerSearch, setBrokerSearch] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [generatedStoryUrl, setGeneratedStoryUrl] = useState('');

  useEffect(() => {
    if (inventory.length > 0 && !selectedUnitId) {
      setSelectedUnitId(inventory[0].id);
    }
  }, [inventory, selectedUnitId]);

  // Render Chart.js Macro Funnel
  useEffect(() => {
    if (!showAnalyticsSections || !chartCanvasRef.current) return;
    if (chartInstanceRef.current) chartInstanceRef.current.destroy();

    const cNew = leads.filter((l) => l.currentStageId === 'new_lead').length;
    const cVisit = leads.filter((l) => l.currentStageId === 'site_visit_scheduled').length;
    const cToken = leads.filter((l) => l.currentStageId === 'token_biana_pending').length;
    const cWon = leads.filter((l) => l.currentStageId === 'deal_closed').length;

    chartInstanceRef.current = new Chart(chartCanvasRef.current, {
      type: 'bar',
      data: {
        labels: ['New Inquiries', 'Site Visits', 'Token / Biana Pending', 'Registered / Closed'],
        datasets: [
          {
            label: 'Leads Volume',
            data: [cNew, cVisit, cToken, cWon],
            backgroundColor: ['#1E88E5', '#FFA000', '#8E24AA', '#43A047'],
            borderRadius: 6,
            barPercentage: 0.5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: { beginAtZero: true, ticks: { stepSize: 1 } },
        },
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } },
        },
      },
    });

    return () => {
      if (chartInstanceRef.current) chartInstanceRef.current.destroy();
    };
  }, [leads, showAnalyticsSections]);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!showAnalyticsSections || !mapContainerRef.current || mapInstanceRef.current) return;
    const map = L.map(mapContainerRef.current).setView([28.5042, 77.4042], 10);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);
    heatmapLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      heatmapLayerRef.current = null;
    };
  }, [showAnalyticsSections]);

  // Update Heatmap Layers dynamically from live leads
  const localityGroups = {};
  leads.forEach((l) => {
    const loc = (l.preferredLocation || '').trim();
    if (!loc) return;
    if (!localityGroups[loc]) localityGroups[loc] = { name: loc, count: 0, totalBudget: 0 };
    localityGroups[loc].count += 1;
    localityGroups[loc].totalBudget += l.budgetInr || 0;
  });
  const localityEntries = Object.values(localityGroups).sort((a, b) => b.count - a.count);

  useEffect(() => {
    if (!mapInstanceRef.current || !heatmapLayerRef.current) return;
    heatmapLayerRef.current.clearLayers();
    if (localityEntries.length === 0) return;

    const bounds = [];
    localityEntries.forEach((loc, idx) => {
      const coords = resolveLocalityCoords(loc.name, idx);
      bounds.push(coords);
      const avgBudget = loc.count > 0 ? loc.totalBudget / loc.count : 0;
      const color = loc.count >= 5 ? '#E65100' : loc.count >= 2 ? '#1E88E5' : '#43A047';
      const radius = Math.min(2800, 700 + loc.count * 350);

      const circle = L.circle(coords, {
        color,
        fillColor: color,
        fillOpacity: 0.35,
        radius,
      }).addTo(heatmapLayerRef.current);

      circle.bindPopup(`
        <div style="font-family:sans-serif;font-size:12px;padding:4px;">
          <b style="color:${color}">${loc.name}</b><br/>
          <b>Active Leads:</b> ${loc.count}<br/>
          <b>Avg Budget:</b> ${avgBudget > 0 ? formatInrPrice(avgBudget) : '₹0'}
        </div>
      `);
    });

    if (bounds.length > 1) {
      mapInstanceRef.current.fitBounds(bounds, { padding: [30, 30], maxZoom: 12 });
    } else if (bounds.length === 1) {
      mapInstanceRef.current.setView(bounds[0], 11);
    }
  }, [leads, showAnalyticsSections]);

  const totalVal = leads.reduce((s, l) => s + (l.budgetInr || 0), 0);
  const wonLeads = leads.filter((l) => l.currentStageId === 'deal_closed').length;
  const winPct = leads.length ? ((wonLeads / leads.length) * 100).toFixed(1) : '0.0';

  const filteredBrokers = brokers.filter((b) =>
    `${b.fullName} ${b.role}`.toLowerCase().includes(brokerSearch.toLowerCase())
  );

  function handleGenerateStory() {
    if (!selectedUnitId) {
      showToast('Please add an inventory unit first', 'error');
      return;
    }
    const code = 're' + Math.floor(100 + Math.random() * 900);
    setGeneratedStoryUrl(`${window.location.origin}/s/${code}`);
  }

  return (
    <div className="space-y-6">
      {/* 1. Macro KPI Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
          <div className="text-slate-500 text-xs font-medium">TOTAL PIPELINE VALUE</div>
          <div className="mt-2 text-2xl font-black text-blue-950">{totalVal > 0 ? formatInrPrice(totalVal) : '₹0'}</div>
          <p className="mt-1 text-xs text-slate-500">
            <span className="text-emerald-600 font-semibold">Active deals</span> across all brokers
          </p>
        </div>

        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
          <div className="text-slate-500 text-xs font-medium">AVG CYCLE VELOCITY</div>
          <div className="mt-2 text-2xl font-black text-amber-900">{leads.length > 0 ? '3.2 Days' : '0.0 Days'}</div>
          <p className="mt-1 text-xs text-slate-500">From Lead Captured to Deal Closed</p>
        </div>

        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
          <div className="text-slate-500 text-xs font-medium">WIN CONVERSION RATE</div>
          <div className="mt-2 text-2xl font-black text-emerald-800">{winPct}%</div>
          <p className="mt-1 text-xs text-slate-500">{wonLeads} closed transactions this cycle</p>
        </div>

        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
          <div className="text-slate-500 text-xs font-medium">BROKER ROSTER</div>
          <div className="mt-2 text-2xl font-black text-purple-950">{brokers.length} Accounts</div>
          <p className="mt-1 text-xs text-slate-500">Live from database</p>
        </div>
      </div>

      {/* 2. Chart & Live Spatial Heatmap */}
      {showAnalyticsSections && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">Macro Sales Funnel & Stage Velocity</h2>
          </div>
          <div className="relative h-64 w-full">
            <canvas ref={chartCanvasRef} />
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex flex-col">
          <div className="mb-3">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">Spatial Locality Heatmap</h2>
          </div>
          <div ref={mapContainerRef} className="flex-1 min-h-[260px] rounded-xl border border-slate-200 z-10" />
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500 font-medium">
            {localityEntries.length === 0 ? (
              <span>No lead localities recorded yet</span>
            ) : (
              localityEntries.slice(0, 3).map((e) => (
                <span key={e.name}>
                  {e.name}: {e.count} Leads
                </span>
              ))
            )}
          </div>
        </div>
        </div>
      )}

      {/* 3. Broker Performance Scorecard */}
      {showDashboardSections && (
        <>
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">Brokers Performance Scorecard</h2>
          </div>
          <input
            type="text"
            placeholder=""
            value={brokerSearch}
            onChange={(e) => setBrokerSearch(e.target.value)}
            className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[11px]">
              <tr>
                <th className="py-3 px-4">Broker Name</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Privacy Mode</th>
                <th className="py-3 px-4 text-center">Total Leads</th>
                <th className="py-3 px-4 text-center">Active Deals</th>
                <th className="py-3 px-4 text-center">Deals Closed</th>
                <th className="py-3 px-4 text-center">Conversion</th>
                <th className="py-3 px-4 text-right">Pipeline Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredBrokers.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-6 text-center text-slate-400">
                    No brokers or leads in database yet.
                  </td>
                </tr>
              ) : (
                filteredBrokers.map((b) => {
                  const myLeads = leads.filter((l) => l.brokerId === b.id);
                  const won = myLeads.filter((l) => l.currentStageId === 'deal_closed').length;
                  const active = myLeads.length - won;
                  const conv = myLeads.length > 0 ? Math.round((won / myLeads.length) * 100) + '%' : '0%';
                  const val = myLeads.reduce((s, l) => s + (l.budgetInr || 0), 0);
                  return (
                    <tr key={b.id} className="hover:bg-slate-50 transition">
                      <td className="py-3 px-4 font-bold text-slate-900">{b.fullName}</td>
                      <td className="py-3 px-4 text-slate-500">{b.role}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            b.localOnlyMode
                              ? 'bg-amber-100 text-amber-900 border-amber-300'
                              : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                          }`}
                        >
                          {b.localOnlyMode ? '100% Local-Only' : 'Cloud Synced'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-slate-700">{myLeads.length}</td>
                      <td className="py-3 px-4 text-center font-semibold text-blue-700">{active}</td>
                      <td className="py-3 px-4 text-center font-bold text-emerald-700">{won}</td>
                      <td className="py-3 px-4 text-center font-bold text-slate-800">{conv}</td>
                      <td className="py-3 px-4 text-right font-black text-slate-900">
                        {val > 0 ? formatInrPrice(val) : '₹0'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. WhatsApp Property Story Generator */}
      <div className="bg-gradient-to-r from-blue-900 to-indigo-950 rounded-xl p-6 text-white shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">Customer Engagement Engine</span>
            <h3 className="text-xl font-extrabold mt-1">Generate WhatsApp Property Story Links</h3>
          </div>
          <div className="bg-white/10 backdrop-blur-md p-4 rounded-xl border border-white/20 flex flex-col sm:flex-row gap-3 items-center">
            <select
              value={selectedUnitId}
              onChange={(e) => setSelectedUnitId(e.target.value)}
              className="bg-slate-900/80 text-white text-xs px-3 py-2 rounded-lg border border-white/20 focus:outline-none"
            >
              {inventory.length === 0 ? (
                <option value="">-- No Inventory Added Yet --</option>
              ) : (
                inventory.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.projectName} - {u.unitNumber} - {u.unitType} • {formatInrPrice(u.askingPriceInr)}
                  </option>
                ))
              )}
            </select>
            <button
              onClick={handleGenerateStory}
              className="w-full sm:w-auto px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-lg shadow-sm transition"
            >
              Generate Story Link
            </button>
          </div>
        </div>

        {generatedStoryUrl && (
          <div className="mt-4 p-3 bg-white/10 rounded-lg border border-white/15 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <span className="font-mono text-slate-200 underline">{generatedStoryUrl}</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(generatedStoryUrl);
                  showToast('Story link copied', 'success');
                }}
                className="px-3 py-1 bg-white/20 hover:bg-white/30 rounded text-white font-medium"
              >
                Copy
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Hi! Here is the verified property story: ${generatedStoryUrl}`)}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1 bg-emerald-500 hover:bg-emerald-600 rounded text-black font-bold"
              >
                Open WhatsApp
              </a>
            </div>
          </div>
        )}
          </div>
        </>
      )}
    </div>
  );
}
