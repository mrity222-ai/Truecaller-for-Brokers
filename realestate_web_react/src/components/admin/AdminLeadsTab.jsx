import React, { useState } from 'react';
import { apiRequest } from '../../api/apiClient';
import { formatInrPrice, STAGE_LABELS } from '../../utils/formatters';

export default function AdminLeadsTab({ leads, brokers, onRefresh, showToast }) {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('ALL');
  const [brokerFilter, setBrokerFilter] = useState('ALL');

  const filtered = leads.filter((l) => {
    const matchText = `${l.clientName} ${l.clientPhone} ${l.preferredLocation} ${l.inventoryType}`
      .toLowerCase()
      .includes(search.toLowerCase());
    const matchStage = stageFilter === 'ALL' || l.currentStageId === stageFilter;
    const matchBroker = brokerFilter === 'ALL' || l.brokerId === brokerFilter;
    return matchText && matchStage && matchBroker;
  });

  async function handleReassign(leadId, newBrokerId) {
    try {
      await apiRequest(`/api/v1/admin/leads/${leadId}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ brokerId: newBrokerId }),
      });
      showToast('Lead re-assigned successfully', 'success');
      onRefresh();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleDeleteLead(lead) {
    if (!window.confirm(`Delete lead "${lead.clientName || lead.clientPhone}"? This cannot be undone.`)) {
      return;
    }
    try {
      await apiRequest(`/api/v1/admin/leads/${lead.id}`, {
        method: 'DELETE',
      });
      showToast('Lead deleted successfully', 'success');
      onRefresh();
    } catch (err) {
      showToast(err.message || 'Could not delete lead', 'error');
    }
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">All Company Leads & Transfer Control</h2>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
              {filtered.length} Leads
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            placeholder=""
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="text-xs px-3 py-1.5 rounded-lg border border-slate-300"
          />
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="text-xs px-3 py-1.5 rounded-lg border border-slate-300"
          >
            <option value="ALL">All Stages</option>
            <option value="new_lead">New Lead</option>
            <option value="site_visit_scheduled">Site Visit</option>
            <option value="token_biana_pending">Token / Biana</option>
            <option value="deal_closed">Deal Closed</option>
          </select>
          <select
            value={brokerFilter}
            onChange={(e) => setBrokerFilter(e.target.value)}
            className="text-xs px-3 py-1.5 rounded-lg border border-slate-300"
          >
            <option value="ALL">All Brokers</option>
            {brokers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.fullName}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[11px]">
            <tr>
              <th className="py-3 px-4">Client Name & Phone</th>
              <th className="py-3 px-4">Requirement & Locality</th>
              <th className="py-3 px-4">Budget</th>
              <th className="py-3 px-4 text-center">Pipeline Stage</th>
              <th className="py-3 px-4 text-right">Assigned Broker</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((l) => {
              const st = STAGE_LABELS[l.currentStageId] || { label: l.currentStageId || 'New', cls: 'bg-slate-100 text-slate-800' };
              return (
                <tr key={l.id} className="hover:bg-slate-50 transition">
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900">{l.clientName}</div>
                    <div className="text-[11px] font-mono text-slate-500">{l.clientPhone}</div>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-semibold text-slate-800">{l.inventoryType || 'Property'}</span>
                    <span className="text-slate-500"> • {l.preferredLocation || 'N/A'}</span>
                  </td>
                  <td className="py-3 px-4 font-black text-blue-950">{formatInrPrice(l.budgetInr || 0)}</td>
                  <td className="py-3 px-4 text-center">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${st.cls}`}>{st.label}</span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center justify-end gap-2">
                      <select
                        value={l.brokerId || ''}
                        onChange={(e) => handleReassign(l.id, e.target.value)}
                        className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:border-blue-500"
                      >
                        {brokers.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.fullName}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleDeleteLead(l)}
                        className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
