import React, { useState, useMemo } from 'react';

export default function BrokerFollowupsTab({ leads, onOpenLeads }) {
  const [filterMode, setFilterMode] = useState('ALL');
  const [search, setSearch] = useState('');

  const activeLeads = useMemo(() => leads.filter((l) => l.stage !== 'WON'), [leads]);

  const filteredLeads = useMemo(() => {
    return activeLeads.filter((l) => {
      if (filterMode === 'TODAY' && !l.isTodayFollowUp) return false;
      if (filterMode === 'SITE_VISIT' && l.stage !== 'VISIT') return false;
      if (search.trim()) {
        const hay = `${l.name} ${l.phone} ${l.location} ${l.notes}`.toLowerCase();
        if (!hay.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [activeLeads, filterMode, search]);

  const recentInteractions = useMemo(() => {
    const items = [];
    leads.forEach((l) => {
      (l.interactions || []).forEach((inter) => {
        items.push({
          ...inter,
          leadId: l.id,
          leadName: l.name,
          leadPhone: l.phone,
        });
      });
    });
    return items.slice(0, 15);
  }, [leads]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'ALL', label: `All Active (${activeLeads.length})` },
              { id: 'TODAY', label: 'Today Due' },
              { id: 'SITE_VISIT', label: 'Site Visits' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`px-3 py-1.5 text-xs font-bold rounded-xl transition ${
                  filterMode === tab.id
                    ? 'bg-orange-500 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <input
            type="text"
            aria-label="Search follow-ups"
            placeholder=""
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-300"
          />
        </div>

        <div className="divide-y divide-slate-100">
          {filteredLeads.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No pending follow-ups in this filter.
            </div>
          ) : (
            filteredLeads.map((lead) => (
              <div key={lead.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{lead.name}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${lead.stageColor}`}>
                      {lead.stageLabel}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {lead.phone} • {lead.type} • {lead.location || lead.budget}
                  </div>
                  {lead.notes && <div className="text-xs text-slate-700">{lead.notes}</div>}
                  <div className="text-[11px] font-semibold text-amber-800">
                    Next Follow-Up: {lead.nextFollowUp || 'Not Scheduled'}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={`https://wa.me/${(lead.phone || '').replace(/[^0-9]/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 text-xs font-bold rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200"
                  >
                    WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={onOpenLeads}
                    className="px-3 py-1.5 text-xs font-bold rounded-xl bg-slate-900 text-white"
                  >
                    Open Pipeline
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <h3 className="text-sm font-extrabold text-slate-900">Recent Conversation Feed</h3>
        </div>
        <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
          {recentInteractions.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No conversation notes logged yet.
            </div>
          ) : (
            recentInteractions.map((item) => (
              <div key={item.id} className="p-4 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">{item.leadName}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                    {item.disposition}
                  </span>
                </div>
                <p className="text-xs text-slate-700">{item.note}</p>
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>{item.followUp ? `Follow-up: ${item.followUp}` : item.leadPhone}</span>
                  <span>{item.timestamp}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
