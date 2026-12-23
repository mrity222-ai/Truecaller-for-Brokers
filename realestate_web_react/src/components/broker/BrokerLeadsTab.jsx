import React, { useState } from 'react';
import { apiRequest } from '../../api/apiClient';
import { formatInrPrice } from '../../utils/formatters';

const STAGE_SLA_DAYS = { NEW: 1.0, VISIT: 3.0, TOKEN: 7.0, WON: 9999.0 };
const STAGE_TO_DB = {
  NEW: 'new_lead',
  VISIT: 'site_visit_scheduled',
  TOKEN: 'token_biana_pending',
  WON: 'deal_closed',
};

function parseBudgetToInr(str) {
  if (!str) return 0;
  const cleaned = String(str).replace(/,/g, '').trim();
  const num = parseFloat(cleaned.replace(/[^0-9.]/g, '')) || 0;
  const lower = cleaned.toLowerCase();
  if (lower.includes('cr')) return Math.round(num * 10000000);
  if (lower.includes('l')) return Math.round(num * 100000);
  return Math.round(num);
}
const STAGE_META = {
  NEW: { title: 'NEW LEAD', color: 'bg-blue-100 text-blue-800 border-blue-200', label: 'New Inquiry' },
  VISIT: { title: 'SITE VISIT', color: 'bg-amber-100 text-amber-800 border-amber-200', label: 'Site Visit Scheduled' },
  TOKEN: { title: 'TOKEN ADVANCE', color: 'bg-purple-100 text-purple-800 border-purple-200', label: 'Token / Biana Pending' },
  WON: { title: 'DEAL WON', color: 'bg-emerald-100 text-emerald-800 border-emerald-200', label: 'Deal Closed' },
};
const STAGE_ORDER = ['NEW', 'VISIT', 'TOKEN', 'WON'];

function parseBudgetToLakhs(str) {
  if (!str) return 0;
  const num = parseFloat(str.replace(/[^0-9.]/g, '')) || 0;
  return str.toLowerCase().includes('cr') ? num * 100 : num;
}

function formatLakhsToCr(lakhs) {
  if (lakhs >= 100) return `₹${(lakhs / 100).toFixed(2)} Cr`;
  return `₹${Math.round(lakhs)}L`;
}

const CUSTOM_OPTION = '__CUSTOM__';
const PROPERTY_TYPE_OPTIONS = ['2BHK', '3BHK', '4BHK', 'Plot', 'Villa'];
const POST_CALL_DISPOSITIONS = [
  'Site Visit Agreed',
  'Token / Biana Confirmed',
  'Budget Negotiation',
  'Callback Requested',
  'Not Interested',
];
const DRAWER_DISPOSITIONS = [
  'Site Visit Agreed',
  'Call Back Requested',
  'WhatsApp Brochure Sent',
  'Price Negotiation',
  'Token Confirmed',
  'Not Interested',
];
const FOLLOWUP_OPTIONS = ['Today, 5:00 PM', 'Tomorrow, 11:00 AM', 'Tomorrow, 4:00 PM', 'This Weekend', 'Not Scheduled'];

function FlexibleSelect({ value, onChange, options, emptyLabel, className = 'w-full px-3 py-2 rounded-lg border border-slate-300' }) {
  const [manualMode, setManualMode] = useState(false);
  const isPreset = options.includes(value);
  const showManualInput = manualMode || (Boolean(value) && !isPreset);
  const selectValue = showManualInput ? CUSTOM_OPTION : value || '';

  return (
    <div className="space-y-1.5">
      <select
        value={selectValue}
        onChange={(e) => {
          const next = e.target.value;
          if (next === CUSTOM_OPTION) {
            setManualMode(true);
            if (isPreset || !value) onChange('');
          } else {
            setManualMode(false);
            onChange(next);
          }
        }}
        className={className}
      >
        {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
        <option value={CUSTOM_OPTION}>Custom / Manual</option>
      </select>
      {showManualInput && (
        <input
          type="text"
          placeholder=""
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          className="w-full px-3 py-1.5 rounded-lg border border-orange-300 bg-orange-50/40 focus:outline-none focus:ring-2 focus:ring-orange-500/30"
        />
      )}
    </div>
  );
}

function getSlaInfo(lead) {
  const sla = STAGE_SLA_DAYS[lead.stage] || 3.0;
  const days = lead.stageDays ?? 0.5;
  if (lead.stage === 'WON') {
    return { isOverdue: false, border: 'border-l-4 border-l-emerald-500', text: `Won ${days}d`, cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
  }
  if (days > sla) {
    return { isOverdue: true, border: 'border-l-4 border-l-red-500', text: `Overdue +${(days - sla).toFixed(1)}d`, cls: 'bg-red-100 text-red-800 border-red-300 font-bold' };
  }
  return { isOverdue: false, border: 'border-l-4 border-l-blue-500', text: `${days}d in stage`, cls: 'bg-slate-100 text-slate-600 border-slate-200' };
}

export default function BrokerLeadsTab({
  leads,
  setLeads,
  inventory = [],
  currentUserId,
  onRefreshLeads,
  schemaFields,
  setSchemaFields,
  showToast,
}) {
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('kanban');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [todayOnly, setTodayOnly] = useState(false);
  const [personaFilter, setPersonaFilter] = useState('ALL');
  const [draggedId, setDraggedId] = useState(null);

  // Customer 360 Detail Drawer State
  const [selectedLeadId, setSelectedLeadId] = useState(null);
  const [drawerForm, setDrawerForm] = useState({
    phone: '',
    budget: '',
    location: '',
    type: '3BHK',
    nextFollowUp: '',
    customAttributes: {},
  });
  const [drawerDisposition, setDrawerDisposition] = useState('Site Visit Agreed');
  const [drawerNote, setDrawerNote] = useState('');
  const [drawerFollowUp, setDrawerFollowUp] = useState('Tomorrow, 11:00 AM');
  const [drawerAutoAdvance, setDrawerAutoAdvance] = useState(false);

  // 1-Click Site Visit Scheduler State
  const [visitDate, setVisitDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [visitStart, setVisitStart] = useState('16:00');
  const [visitEnd, setVisitEnd] = useState('17:00');
  const [visitNotes, setVisitNotes] = useState('');

  // Add Lead Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newBudget, setNewBudget] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newType, setNewType] = useState('3BHK');
  const [newStage, setNewStage] = useState('NEW');
  const [newNotes, setNewNotes] = useState('');
  const [newCustomAttrs, setNewCustomAttrs] = useState({});

  // Post-Call Modal State
  const [postCallLead, setPostCallLead] = useState(null);
  const [disposition, setDisposition] = useState('Site Visit Agreed');
  const [callNotes, setCallNotes] = useState('');
  const [followUpLabel, setFollowUpLabel] = useState('Today, 5:00 PM');
  const [autoAdvance, setAutoAdvance] = useState(true);

  // Schema Manager Modal State
  const [showSchemaModal, setShowSchemaModal] = useState(false);
  const [fieldLabel, setFieldLabel] = useState('');
  const [fieldOptions, setFieldOptions] = useState('');

  const filteredLeads = leads.filter((l) => {
    const matchText = `${l.name} ${l.phone} ${l.location} ${l.type}`.toLowerCase().includes(search.toLowerCase());
    const sla = getSlaInfo(l);
    const matchOverdue = !overdueOnly || sla.isOverdue;
    const matchToday = !todayOnly || l.isTodayFollowUp;
    const matchPersona = personaFilter === 'ALL' || l.customAttributes?.buyerPersona === personaFilter;
    return matchText && matchOverdue && matchToday && matchPersona;
  });

  const overdueCount = leads.filter((l) => getSlaInfo(l).isOverdue).length;
  const todayCount = leads.filter((l) => l.isTodayFollowUp).length;

  async function moveStage(leadId, targetStage) {
    const meta = STAGE_META[targetStage];
    setLeads((prev) =>
      prev.map((l) =>
        l.id === leadId
          ? { ...l, stage: targetStage, stageLabel: meta.label, stageColor: meta.color, stageDays: 0.1 }
          : l
      )
    );
    if (!String(leadId).startsWith('lead-')) {
      try {
        await apiRequest(`/api/v1/broker/leads/${leadId}`, {
          method: 'PATCH',
          body: JSON.stringify({ currentStageId: STAGE_TO_DB[targetStage] }),
        });
      } catch (err) {
        showToast(err.message || 'Stage sync failed', 'error');
      }
    }
    showToast(`Moved to ${meta.title}`, 'success');
  }

  async function handleDeleteLead(lead) {
    if (!lead) return;
    if (!window.confirm(`Delete lead "${lead.name || lead.phone}"? This cannot be undone.`)) {
      return;
    }
    if (!String(lead.id).startsWith('lead-')) {
      try {
        await apiRequest(`/api/v1/broker/leads/${lead.id}`, {
          method: 'DELETE',
        });
      } catch (err) {
        showToast(err.message || 'Could not delete lead', 'error');
        return;
      }
    }
    setLeads((prev) => prev.filter((l) => l.id !== lead.id));
    if (selectedLeadId === lead.id) {
      setSelectedLeadId(null);
    }
    showToast('Lead deleted', 'success');
  }

  async function handleSaveLead(e) {
    e.preventDefault();
    const budgetInr = parseBudgetToInr(newBudget);
    try {
      const saved = await apiRequest('/api/v1/broker/leads', {
        method: 'POST',
        body: JSON.stringify({
          clientName: newName.trim(),
          clientPhone: newPhone.trim(),
          currentStageId: STAGE_TO_DB[newStage],
          budgetInr,
          preferredLocation: newLocation.trim(),
          inventoryType: newType,
          customStageDataJson: JSON.stringify(newCustomAttrs),
          notes: newNotes.trim(),
        }),
      });
      setShowAddModal(false);
      setNewName('');
      setNewPhone('');
      setNewBudget('');
      setNewLocation('');
      setNewNotes('');
      setNewCustomAttrs({});
      if (onRefreshLeads) {
        await onRefreshLeads();
      }
      showToast(`Lead ${saved?.clientName || newName.trim()} saved to database`, 'success');
    } catch (err) {
      showToast(err.message || 'Could not save lead', 'error');
    }
  }

  async function handleSavePostCall() {
    if (!postCallLead) return;
    let nextStage = postCallLead.stage;
    if (autoAdvance && postCallLead.stage !== 'WON') {
      const idx = STAGE_ORDER.indexOf(postCallLead.stage);
      if (idx >= 0 && idx < STAGE_ORDER.length - 1) nextStage = STAGE_ORDER[idx + 1];
    }
    const entry = {
      id: 'int-' + Date.now(),
      disposition,
      note: callNotes.trim() || disposition,
      followUp: followUpLabel,
      timestamp: new Date().toLocaleString(),
    };
    const meta = STAGE_META[nextStage];
    setLeads((prev) =>
      prev.map((l) =>
        l.id === postCallLead.id
          ? {
              ...l,
              stage: nextStage,
              stageLabel: meta.label,
              stageColor: meta.color,
              lastDisposition: disposition,
              notes: callNotes.trim() || l.notes,
              interactions: [entry, ...(l.interactions || [])],
              nextFollowUp: followUpLabel,
              isTodayFollowUp: followUpLabel.toLowerCase().includes('today'),
              stageDays: 0.1,
              lastActive: 'Just now',
            }
          : l
      )
    );
    if (!String(postCallLead.id).startsWith('lead-')) {
      try {
        await apiRequest(`/api/v1/broker/leads/${postCallLead.id}/interactions`, {
          method: 'POST',
          body: JSON.stringify({
            disposition,
            note: callNotes.trim() || disposition,
            followUp: followUpLabel,
            nextStageId: STAGE_TO_DB[nextStage],
          }),
        });
      } catch (err) {
        showToast(err.message || 'Failed to sync call log', 'error');
      }
    }
    setPostCallLead(null);
    showToast('Call review logged & saved', 'success');
  }

  const selectedLead = leads.find((l) => l.id === selectedLeadId) || null;

  function openCustomerDrawer(lead) {
    setSelectedLeadId(lead.id);
    setDrawerForm({
      phone: lead.phone || '',
      budget: lead.budget || '',
      location: lead.location || '',
      type: lead.type || '3BHK',
      nextFollowUp: lead.nextFollowUp || 'Not Scheduled',
      customAttributes: { ...(lead.customAttributes || {}) },
    });
    setDrawerNote('');
    setDrawerDisposition('Site Visit Agreed');
  }

  async function handleSaveDrawerDetails(e) {
    e.preventDefault();
    if (!selectedLead) return;
    const budgetInr = parseBudgetToInr(drawerForm.budget);
    setLeads((prev) =>
      prev.map((l) =>
        l.id === selectedLead.id
          ? {
              ...l,
              phone: drawerForm.phone.trim(),
              budgetInr,
              budget: budgetInr > 0 ? formatInrPrice(budgetInr) : drawerForm.budget.trim(),
              location: drawerForm.location.trim(),
              type: drawerForm.type,
              nextFollowUp: drawerForm.nextFollowUp.trim() || 'Not Scheduled',
              isTodayFollowUp: (drawerForm.nextFollowUp || '').toLowerCase().includes('today'),
              customAttributes: { ...drawerForm.customAttributes },
              lastActive: 'Updated just now',
            }
          : l
      )
    );
    if (!String(selectedLead.id).startsWith('lead-')) {
      try {
        await apiRequest(`/api/v1/broker/leads/${selectedLead.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            clientPhone: drawerForm.phone.trim(),
            budgetInr,
            preferredLocation: drawerForm.location.trim(),
            inventoryType: drawerForm.type,
            customStageDataJson: JSON.stringify(drawerForm.customAttributes || {}),
          }),
        });
      } catch (err) {
        showToast(err.message || 'Failed to save customer details', 'error');
        return;
      }
    }
    showToast('Customer details saved to database', 'success');
  }

  async function handleAddDrawerInteraction(e) {
    e.preventDefault();
    if (!selectedLead) return;
    const noteText = drawerNote.trim() || drawerDisposition;
    let nextStage = selectedLead.stage;
    if (drawerAutoAdvance && selectedLead.stage !== 'WON') {
      const idx = STAGE_ORDER.indexOf(selectedLead.stage);
      if (idx >= 0 && idx < STAGE_ORDER.length - 1) nextStage = STAGE_ORDER[idx + 1];
    }
    const meta = STAGE_META[nextStage];
    const entry = {
      id: 'int-' + Date.now(),
      disposition: drawerDisposition,
      note: noteText,
      followUp: drawerFollowUp,
      timestamp: new Date().toLocaleString(),
    };
    setLeads((prev) =>
      prev.map((l) =>
        l.id === selectedLead.id
          ? {
              ...l,
              stage: nextStage,
              stageLabel: meta.label,
              stageColor: meta.color,
              lastDisposition: drawerDisposition,
              notes: noteText,
              interactions: [entry, ...(l.interactions || [])],
              nextFollowUp: drawerFollowUp,
              isTodayFollowUp: drawerFollowUp.toLowerCase().includes('today'),
              stageDays: 0.1,
              lastActive: 'Just now',
            }
          : l
      )
    );
    if (!String(selectedLead.id).startsWith('lead-')) {
      try {
        await apiRequest(`/api/v1/broker/leads/${selectedLead.id}/interactions`, {
          method: 'POST',
          body: JSON.stringify({
            disposition: drawerDisposition,
            note: noteText,
            followUp: drawerFollowUp,
            nextStageId: STAGE_TO_DB[nextStage],
          }),
        });
      } catch (err) {
        showToast(err.message || 'Failed to save conversation note', 'error');
        return;
      }
    }
    setDrawerForm((prev) => ({ ...prev, nextFollowUp: drawerFollowUp }));
    setDrawerNote('');
    showToast('Conversation note saved to database', 'success');
  }

  async function handleBookSiteVisit(e) {
    e.preventDefault();
    if (!selectedLead) return;
    try {
      await apiRequest('/api/v1/admin/schedules', {
        method: 'POST',
        body: JSON.stringify({
          title: `Site Visit - ${selectedLead.name}`,
          category: 'Site Visit',
          scheduleType: 'Site Visit',
          eventDate: visitDate,
          startTime: visitStart,
          endTime: visitEnd,
          brokerId: selectedLead.brokerId || currentUserId || null,
          leadId: !String(selectedLead.id).startsWith('lead-') ? selectedLead.id : null,
          participants: selectedLead.name,
          notes: visitNotes.trim() || `${selectedLead.type} in ${selectedLead.location}`,
        }),
      });
      if (selectedLead.stage === 'NEW') {
        await moveStage(selectedLead.id, 'VISIT');
      }
      setVisitNotes('');
      showToast('Site Visit booked on Calendar', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to book site visit', 'error');
    }
  }

  function handleAddSchemaField(e) {
    e.preventDefault();
    const opts = fieldOptions
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!fieldLabel.trim() || opts.length === 0) return;
    setSchemaFields((prev) => [
      ...prev,
      {
        key: 'custom_' + Date.now(),
        label: fieldLabel.trim(),
        options: opts,
        showBadgeOnCard: true,
      },
    ]);
    setFieldLabel('');
    setFieldOptions('');
    showToast('Custom qualification field added', 'success');
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            placeholder=""
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 w-48"
          />
          <button
            onClick={() => setOverdueOnly(!overdueOnly)}
            className={`text-xs px-3 py-1.5 rounded-lg font-bold border transition ${
              overdueOnly ? 'bg-red-600 text-white border-red-700' : 'bg-red-50 text-red-700 border-red-200'
            }`}
          >
            Overdue {overdueCount}
          </button>
          <button
            onClick={() => setTodayOnly(!todayOnly)}
            className={`text-xs px-3 py-1.5 rounded-lg font-bold border transition ${
              todayOnly ? 'bg-amber-600 text-white border-amber-700' : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            Today's Calls {todayCount}
          </button>
          <select
            value={personaFilter}
            onChange={(e) => setPersonaFilter(e.target.value)}
            className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700"
          >
            <option value="ALL">All Personas</option>
            <option value="End-User">End-User</option>
            <option value="HNI Investor">HNI Investor</option>
            <option value="NRI Buyer">NRI Buyer</option>
            <option value="Rental Yield Seeker">Rental Yield Seeker</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 text-xs">
            <button
              onClick={() => setViewMode('kanban')}
              className={`px-2.5 py-1 rounded-md font-bold transition ${viewMode === 'kanban' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              Kanban
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`px-2.5 py-1 rounded-md font-bold transition ${viewMode === 'grid' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              Grid
            </button>
            <button
              onClick={() => setViewMode('contacts')}
              className={`px-2.5 py-1 rounded-md font-bold transition ${viewMode === 'contacts' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              Contacts
            </button>
          </div>
          <button
            onClick={() => setShowSchemaModal(true)}
            className="px-3 py-2 text-xs font-bold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 transition"
          >
            Custom Fields
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 text-xs font-bold rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-sm transition"
          >
            Add Lead
          </button>
        </div>
      </div>

      {viewMode === 'contacts' ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[11px]">
                <tr>
                  <th className="py-3 px-4">Customer & Contact</th>
                  <th className="py-3 px-4">Requirement</th>
                  <th className="py-3 px-4">Last Conversation</th>
                  <th className="py-3 px-4">Next Follow-Up</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLeads.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="py-8 text-center text-slate-400">
                      No matching customers found.
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map((lead) => {
                    const sla = getSlaInfo(lead);
                    const latestTalk = lead.interactions?.[0]?.note || lead.notes || lead.lastDisposition || 'No conversation logged yet';
                    return (
                      <tr
                        key={lead.id}
                        onClick={() => openCustomerDrawer(lead)}
                        className="hover:bg-slate-50 cursor-pointer transition"
                      >
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{lead.name}</div>
                          <div className="text-[11px] font-mono text-slate-500">{lead.phone}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-blue-950">{lead.budget || 'N/A'}</div>
                          <div className="text-[11px] text-slate-500">{lead.type} • {lead.location || 'Any'}</div>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="text-slate-700 truncate">{latestTalk}</div>
                          {lead.lastDisposition && (
                            <div className="text-[10px] font-semibold text-slate-400 mt-0.5">{lead.lastDisposition}</div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            {lead.nextFollowUp || 'Not Scheduled'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col gap-1 items-start">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${lead.stageColor}`}>
                              {lead.stageLabel}
                            </span>
                            <span className={`px-2 py-0.5 rounded border text-[10px] ${sla.cls}`}>{sla.text}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => openCustomerDrawer(lead)}
                              className="px-2 py-1 rounded bg-blue-50 text-blue-800 font-bold border border-blue-200"
                            >
                              Details
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPostCallLead(lead);
                                setCallNotes(lead.notes || '');
                              }}
                              className="px-2 py-1 rounded bg-emerald-50 text-emerald-800 font-bold border border-emerald-200"
                            >
                              Log
                            </button>
                            <a
                              href={`https://wa.me/${(lead.phone || '').replace(/[^0-9]/g, '')}`}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2 py-1 rounded bg-slate-900 text-white font-bold"
                            >
                              WhatsApp
                            </a>
                            <button
                              type="button"
                              onClick={() => handleDeleteLead(lead)}
                              className="px-2 py-1 rounded bg-red-50 text-red-700 font-bold border border-red-200 hover:bg-red-100"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredLeads.map((lead) => {
            const sla = getSlaInfo(lead);
            const idx = STAGE_ORDER.indexOf(lead.stage);
            return (
              <div
                key={lead.id}
                onClick={() => openCustomerDrawer(lead)}
                className={`bg-white rounded-xl p-4 shadow-sm border border-slate-200 cursor-pointer hover:shadow-md transition ${sla.border}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-slate-900">{lead.name}</div>
                    <div className="text-[11px] font-mono text-slate-500">{lead.phone}</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded border text-[10px] ${sla.cls}`}>{sla.text}</span>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="font-black text-blue-950">{lead.budget}</span>
                  <span className="text-slate-600 font-medium">{lead.type} • {lead.location}</span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${lead.stageColor}`}>{lead.stageLabel}</span>
                  <span className="text-[10px] font-semibold text-blue-700">View 360</span>
                </div>
                {lead.notes && <p className="mt-2 text-[11px] text-slate-500 line-clamp-2">{lead.notes}</p>}
                <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]" onClick={(e) => e.stopPropagation()}>
                  <div className="flex gap-1">
                    {idx > 0 && <button onClick={() => moveStage(lead.id, STAGE_ORDER[idx - 1])} className="px-2 py-1 rounded bg-slate-100 font-bold">Prev</button>}
                    {idx < STAGE_ORDER.length - 1 && <button onClick={() => moveStage(lead.id, STAGE_ORDER[idx + 1])} className="px-2 py-1 rounded bg-blue-50 text-blue-800 font-bold">Next</button>}
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => { setPostCallLead(lead); setCallNotes(lead.notes || ''); }} className="px-2 py-1 rounded bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">Log</button>
                    <a href={`https://wa.me/${(lead.phone || '').replace(/[^0-9]/g, '')}`} target="_blank" rel="noreferrer" className="px-2 py-1 rounded bg-slate-900 text-white font-bold">WhatsApp</a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
      /* 4-Column Kanban Board */
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {STAGE_ORDER.map((stageKey) => {
          const colLeads = filteredLeads.filter((l) => l.stage === stageKey);
          const colSumLakhs = colLeads.reduce((s, l) => s + parseBudgetToLakhs(l.budget), 0);
          return (
            <div
              key={stageKey}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (draggedId) {
                  moveStage(draggedId, stageKey);
                  setDraggedId(null);
                }
              }}
              className="bg-slate-100/80 rounded-xl border border-slate-200 p-3 flex flex-col min-h-[420px]"
            >
              <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-slate-200">
                <span className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">
                  {STAGE_META[stageKey].title}
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
                  {colLeads.length} • {formatLakhsToCr(colSumLakhs)}
                </span>
              </div>

              <div className="space-y-3 flex-1">
                {colLeads.map((lead) => {
                  const sla = getSlaInfo(lead);
                  const idx = STAGE_ORDER.indexOf(lead.stage);
                  return (
                    <div
                      key={lead.id}
                      draggable
                      onDragStart={() => setDraggedId(lead.id)}
                      onClick={() => openCustomerDrawer(lead)}
                      className={`bg-white rounded-xl p-3.5 shadow-sm border border-slate-200 cursor-pointer hover:shadow-md transition ${sla.border}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-sm text-slate-900">{lead.name}</div>
                          <div className="text-[11px] font-mono text-slate-500">{lead.phone}</div>
                        </div>
                        <span className={`px-2 py-0.5 rounded border text-[10px] ${sla.cls}`}>{sla.text}</span>
                      </div>

                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className="font-black text-blue-950">{lead.budget}</span>
                        <span className="text-slate-600 font-medium">
                          {lead.type} • {lead.location}
                        </span>
                      </div>

                      {lead.notes && <p className="mt-2 text-[11px] text-slate-500 line-clamp-2">{lead.notes}</p>}

                      {lead.nextFollowUp && (
                        <div className="mt-2 text-[10px] font-semibold text-amber-800 bg-amber-50 px-2 py-1 rounded border border-amber-200">
                          Next: {lead.nextFollowUp}
                        </div>
                      )}

                      {lead.lastDisposition && (
                        <div className="mt-1.5 text-[10px] font-semibold text-blue-700">
                          Last: {lead.lastDisposition}
                        </div>
                      )}

                      <div
                        className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between gap-1 text-[11px]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-1">
                          {idx > 0 && (
                            <button
                              onClick={() => moveStage(lead.id, STAGE_ORDER[idx - 1])}
                              className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-bold text-slate-700"
                            >
                              Prev
                            </button>
                          )}
                          {idx < STAGE_ORDER.length - 1 && (
                            <button
                              onClick={() => moveStage(lead.id, STAGE_ORDER[idx + 1])}
                              className="px-2 py-1 rounded bg-blue-50 hover:bg-blue-100 font-bold text-blue-800"
                            >
                              Next
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              setPostCallLead(lead);
                              setCallNotes(lead.notes || '');
                            }}
                            className="px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold border border-emerald-200"
                          >
                            Log
                          </button>
                          <a
                            href={`https://wa.me/${(lead.phone || '').replace(/[^0-9]/g, '')}`}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2 py-1 rounded bg-slate-900 text-white font-bold"
                          >
                            WhatsApp
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Add Lead Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-extrabold text-base text-slate-900">Add New Client Lead</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600 text-2xl font-bold">
                &times;
              </button>
            </div>
            <form onSubmit={handleSaveLead} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Client Full Name *</label>
                <input type="text" required placeholder="" value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone Number *</label>
                  <input type="text" required placeholder="" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Budget *</label>
                  <input type="text" required placeholder="" value={newBudget} onChange={(e) => setNewBudget(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Preferred Locality</label>
                  <input type="text" placeholder="" value={newLocation} onChange={(e) => setNewLocation(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Inventory Type</label>
                  <FlexibleSelect
                    value={newType}
                    onChange={setNewType}
                    options={PROPERTY_TYPE_OPTIONS}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Sales Stage</label>
                <select value={newStage} onChange={(e) => setNewStage(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300">
                  <option value="NEW">New Inquiry</option>
                  <option value="VISIT">Site Visit Scheduled</option>
                  <option value="TOKEN">Token / Biana Pending</option>
                  <option value="WON">Deal Closed</option>
                </select>
              </div>
              {schemaFields.map((f) => (
                <div key={f.key}>
                  <label className="block font-semibold text-slate-700 mb-1">{f.label}</label>
                  <FlexibleSelect
                    value={newCustomAttrs[f.key] || ''}
                    onChange={(val) => setNewCustomAttrs((prev) => ({ ...prev, [f.key]: val }))}
                    options={f.options}
                    emptyLabel="Select"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              ))}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes & Requirements</label>
                <textarea rows="2" placeholder="" value={newNotes} onChange={(e) => setNewNotes(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 rounded-lg bg-slate-100 font-semibold">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-blue-900 text-white font-bold">Save Lead</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Post-Call Review Modal */}
      {postCallLead && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">Post-Call Review: {postCallLead.name}</h3>
                <p className="text-[11px] text-slate-500">{postCallLead.phone}</p>
              </div>
              <button onClick={() => setPostCallLead(null)} className="text-slate-400 text-2xl font-bold">&times;</button>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1.5">1. Call Outcome / Disposition *</label>
              <FlexibleSelect
                value={disposition}
                onChange={setDisposition}
                options={POST_CALL_DISPOSITIONS}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1.5">2. Quick Notes</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {['Site visit Sunday 4 PM', 'Token cheque ready', 'SBI Loan approved', 'Wants East Facing'].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setCallNotes((prev) => (prev ? `${prev}. ${chip}` : chip))}
                    className="px-2 py-1 rounded bg-blue-50 text-blue-800 border border-blue-200 font-semibold"
                  >
                    {chip}
                  </button>
                ))}
              </div>
              <textarea rows="2" placeholder="" value={callNotes} onChange={(e) => setCallNotes(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1.5">3. Next Follow-Up Schedule</label>
              <div className="grid grid-cols-2 gap-2">
                {['Today, 5:00 PM', 'Tomorrow, 11:00 AM', 'Tomorrow, 4:00 PM', 'This Weekend'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setFollowUpLabel(preset)}
                    className={`px-3 py-1.5 rounded-lg border font-semibold ${
                      followUpLabel === preset ? 'bg-amber-500 text-slate-950 border-amber-600' : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                placeholder=""
                value={followUpLabel}
                onChange={(e) => setFollowUpLabel(e.target.value)}
                className="mt-2 w-full px-3 py-1.5 rounded-lg border border-slate-300"
              />
            </div>
            <label className="flex items-center gap-2 font-semibold text-slate-700">
              <input type="checkbox" checked={autoAdvance} onChange={(e) => setAutoAdvance(e.target.checked)} />
              <span>Auto-Advance Lead to Next Stage</span>
            </label>
            <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
              <button type="button" onClick={() => setPostCallLead(null)} className="px-4 py-2 rounded-lg bg-slate-100 font-semibold">Cancel</button>
              <button type="button" onClick={handleSavePostCall} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-bold">Save Call Log</button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Schema Manager Modal */}
      {showSchemaModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-base text-slate-900">Dynamic Custom Schema</h3>
              <button onClick={() => setShowSchemaModal(false)} className="text-slate-400 text-2xl font-bold">&times;</button>
            </div>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {schemaFields.map((f) => (
                <div key={f.key} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-900">{f.label}</div>
                    <div className="text-[10px] text-slate-500">{f.options.join(', ')}</div>
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddSchemaField} className="space-y-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Field Name *</label>
                <input type="text" required placeholder="" value={fieldLabel} onChange={(e) => setFieldLabel(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Dropdown Options *</label>
                <input type="text" required placeholder="" value={fieldOptions} onChange={(e) => setFieldOptions(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowSchemaModal(false)} className="px-4 py-2 rounded-lg bg-slate-100 font-semibold">Close</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-blue-900 text-white font-bold">Add Field</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer 360 Detail Drawer */}
      {selectedLead && (
        <div
          onClick={() => setSelectedLeadId(null)}
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex justify-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-2xl h-full overflow-y-auto shadow-2xl border-l border-slate-200 flex flex-col"
          >
            <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-extrabold text-slate-900">{selectedLead.name}</h3>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${selectedLead.stageColor}`}>
                    {selectedLead.stageLabel}
                  </span>
                </div>
                <div className="text-xs font-mono text-slate-500 mt-0.5">
                  {selectedLead.phone} • {selectedLead.lastActive || 'Active'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`https://wa.me/${(selectedLead.phone || '').replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => handleDeleteLead(selectedLead)}
                  className="px-3 py-1.5 text-xs font-bold rounded-lg bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedLeadId(null)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6 text-xs">
              {/* Stage Stepper */}
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                  Pipeline Stage Control
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {STAGE_ORDER.map((stKey) => {
                    const isCurrent = selectedLead.stage === stKey;
                    return (
                      <button
                        key={stKey}
                        type="button"
                        onClick={() => moveStage(selectedLead.id, stKey)}
                        className={`px-3 py-2 rounded-lg font-bold border text-center transition ${
                          isCurrent
                            ? 'bg-blue-900 text-white border-blue-950 shadow-sm'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {STAGE_META[stKey].title}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Contact & Requirement Details */}
              <form onSubmit={handleSaveDrawerDetails} className="bg-white rounded-xl p-4 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Contact & Requirement Details
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px]"
                  >
                    Save Details
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Phone</label>
                    <input
                      type="text"
                      placeholder=""
                      value={drawerForm.phone}
                      onChange={(e) => setDrawerForm({ ...drawerForm, phone: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Budget</label>
                    <input
                      type="text"
                      placeholder=""
                      value={drawerForm.budget}
                      onChange={(e) => setDrawerForm({ ...drawerForm, budget: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Preferred Locality</label>
                    <input
                      type="text"
                      placeholder=""
                      value={drawerForm.location}
                      onChange={(e) => setDrawerForm({ ...drawerForm, location: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Property Type</label>
                    <FlexibleSelect
                      value={drawerForm.type}
                      onChange={(val) => setDrawerForm({ ...drawerForm, type: val })}
                      options={PROPERTY_TYPE_OPTIONS}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Next Follow-Up</label>
                    <input
                      type="text"
                      placeholder=""
                      value={drawerForm.nextFollowUp}
                      onChange={(e) => setDrawerForm({ ...drawerForm, nextFollowUp: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  {schemaFields.map((f) => (
                    <div key={f.key}>
                      <label className="block font-semibold text-slate-600 mb-1">{f.label}</label>
                      <FlexibleSelect
                        value={drawerForm.customAttributes?.[f.key] || ''}
                        onChange={(val) =>
                          setDrawerForm({
                            ...drawerForm,
                            customAttributes: { ...(drawerForm.customAttributes || {}), [f.key]: val },
                          })
                        }
                        options={f.options}
                        emptyLabel="Not Set"
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                      />
                    </div>
                  ))}
                </div>
              </form>

              {/* Conversation & Call Timeline */}
              <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Conversation & Call History
                </div>

                <form onSubmit={handleAddDrawerInteraction} className="bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <FlexibleSelect
                      value={drawerDisposition}
                      onChange={setDrawerDisposition}
                      options={DRAWER_DISPOSITIONS}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                    />
                    <FlexibleSelect
                      value={drawerFollowUp}
                      onChange={setDrawerFollowUp}
                      options={FOLLOWUP_OPTIONS}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                    />
                  </div>
                  <textarea
                    rows="2"
                    placeholder=""
                    value={drawerNote}
                    onChange={(e) => setDrawerNote(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={drawerAutoAdvance}
                        onChange={(e) => setDrawerAutoAdvance(e.target.checked)}
                      />
                      <span>Advance Stage</span>
                    </label>
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                    >
                      Add Conversation Note
                    </button>
                  </div>
                </form>

                <div className="space-y-2.5 max-h-60 overflow-y-auto">
                  {(selectedLead.interactions || []).length === 0 ? (
                    <div className="p-4 text-center text-slate-400 bg-slate-50 rounded-lg border border-slate-100">
                      {selectedLead.notes ? `Initial Note: ${selectedLead.notes}` : 'No conversation logs yet.'}
                    </div>
                  ) : (
                    (selectedLead.interactions || []).map((item) => (
                      <div key={item.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold text-[10px]">
                            {item.disposition}
                          </span>
                          <span className="text-[10px] text-slate-400">{item.timestamp}</span>
                        </div>
                        <p className="text-slate-700 font-medium">{item.note}</p>
                        {item.followUp && (
                          <div className="text-[10px] font-semibold text-amber-800">
                            Follow-up: {item.followUp}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* 1-Click Site Visit Scheduler */}
              <form onSubmit={handleBookSiteVisit} className="bg-white rounded-xl p-4 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Schedule Site Visit
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-bold text-[11px]"
                  >
                    Book Site Visit
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="date"
                    required
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300"
                  />
                  <input
                    type="time"
                    required
                    value={visitStart}
                    onChange={(e) => setVisitStart(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300"
                  />
                  <input
                    type="time"
                    required
                    value={visitEnd}
                    onChange={(e) => setVisitEnd(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300"
                  />
                </div>
                <input
                  type="text"
                  placeholder=""
                  value={visitNotes}
                  onChange={(e) => setVisitNotes(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                />
              </form>

              {/* Matched Inventory */}
              <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Matched Properties
                </div>
                {(() => {
                  const locLower = (selectedLead.location || '').toLowerCase();
                  const typeLower = (selectedLead.type || '').toLowerCase();
                  const matched = inventory.filter((u) => {
                    const uLoc = (u.location || '').toLowerCase();
                    const uType = (u.type || u.unitType || '').toLowerCase();
                    return (locLower && uLoc.includes(locLower)) || (typeLower && uType === typeLower);
                  });
                  const displayUnits = (matched.length > 0 ? matched : inventory).slice(0, 3);
                  if (displayUnits.length === 0) {
                    return <div className="text-slate-400">No inventory units available yet.</div>;
                  }
                  return displayUnits.map((u) => {
                    const proj = u.project || u.projectName || 'Property';
                    const unitNo = u.unit || u.unitNumber || '';
                    const uType = u.type || u.unitType || '';
                    const uPrice = u.price || (u.askingPriceInr ? formatInrPrice(u.askingPriceInr) : '');
                    const storyUrl = `${window.location.origin}/s/re-${u.id}`;
                    const waText = `Hi ${selectedLead.name}, sharing ${proj} ${unitNo} ${uType} details: ${storyUrl}`;
                    return (
                      <div key={u.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-bold text-slate-900">
                            {proj} - {unitNo}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {uType} • {u.location} • {uPrice}
                          </div>
                        </div>
                        <a
                          href={`https://wa.me/${(selectedLead.phone || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(waText)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white font-bold text-[11px] shrink-0"
                        >
                          Send Story
                        </a>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
