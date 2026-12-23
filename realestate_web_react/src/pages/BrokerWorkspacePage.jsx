import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/apiClient';
import { useAuth } from '../context/AuthContext';
import { formatInrPrice, getInitials } from '../utils/formatters';
import BrokerLeadsTab from '../components/broker/BrokerLeadsTab';
import BrokerInventoryTab from '../components/broker/BrokerInventoryTab';
import BrokerFollowupsTab from '../components/broker/BrokerFollowupsTab';
import BrokerDealsTab from '../components/broker/BrokerDealsTab';
import AdminCalendarTab from '../components/admin/AdminCalendarTab';

const WORKSPACE_NAV = [
  { id: 'leads', label: 'My Leads', subtitle: 'Kanban, Grid, Contacts list, and Customer 360 drawer' },
  { id: 'calendar', label: 'My Calendar', subtitle: 'Personal site visits and follow-up schedule' },
  { id: 'inventory', label: 'Inventory', subtitle: 'Available units, pricing, and story links' },
];

const ACTIVITY_NAV = [
  { id: 'followups', label: 'Follow-ups', subtitle: 'Pending callbacks and recent conversation feed' },
  { id: 'deals', label: 'My Deals', subtitle: 'Closed deals and pipeline commission summary' },
];

export default function BrokerWorkspacePage() {
  const { user, logout, showToast } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('leads');
  const [leads, setLeads] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [sidebarFilter, setSidebarFilter] = useState('');
  const [globalSearch, setGlobalSearch] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('broker_dark_mode') === 'true');

  const [schemaFields, setSchemaFields] = useState([
    {
      key: 'buyerPersona',
      label: 'Buyer Persona',
      options: ['End-User', 'HNI Investor', 'NRI Buyer', 'Rental Yield Seeker'],
      showBadgeOnCard: true,
    },
    {
      key: 'possessionTimeline',
      label: 'Possession Timeline',
      options: ['Ready to Move', 'Within 6 Months', 'Under Construction', 'New Launch'],
      showBadgeOnCard: true,
    },
    {
      key: 'facingVastu',
      label: 'Facing / Vastu',
      options: ['Park Facing', 'East Facing', 'Corner Unit', 'Road Facing'],
      showBadgeOnCard: true,
    },
  ]);

  useEffect(() => {
    localStorage.setItem('broker_dark_mode', String(darkMode));
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    return () => {
      document.documentElement.classList.remove('dark');
    };
  }, [darkMode]);

  const loadBrokerData = useCallback(async () => {
    try {
      const [dbLeads, dbInv] = await Promise.all([
        apiRequest('/api/v1/broker/leads'),
        apiRequest('/api/v1/admin/inventory'),
      ]);

      const stageMap = {
        new_lead: { stage: 'NEW', label: 'New Inquiry', color: 'bg-blue-100 text-blue-800 border-blue-200' },
        site_visit_scheduled: { stage: 'VISIT', label: 'Site Visit Scheduled', color: 'bg-amber-100 text-amber-800 border-amber-200' },
        token_biana_pending: { stage: 'TOKEN', label: 'Token / Biana Pending', color: 'bg-purple-100 text-purple-800 border-purple-200' },
        deal_closed: { stage: 'WON', label: 'Deal Closed', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
      };

      setLeads(
        (dbLeads || []).map((l) => {
          const st = stageMap[l.currentStageId] || stageMap.new_lead;
          let parsedCustom = {};
          try {
            parsedCustom = l.customStageDataJson ? JSON.parse(l.customStageDataJson) : {};
          } catch {
            parsedCustom = {};
          }
          const mappedInteractions = (l.interactions || []).map((item) => {
            const parts = (item.actionItem || '').split('|');
            return {
              id: item.id,
              disposition: (parts[0] || 'Call Logged').trim(),
              followUp: (parts[1] || '').trim(),
              note: item.hindiSummary || '',
              timestamp: item.createdAt ? new Date(item.createdAt).toLocaleString() : 'Synced',
            };
          });
          const latest = mappedInteractions[0];
          const nextFollowUpVal = latest?.followUp || 'Not Scheduled';
          return {
            id: l.id,
            brokerId: l.brokerId,
            name: l.clientName,
            phone: l.clientPhone,
            budgetInr: l.budgetInr || 0,
            budget: formatInrPrice(l.budgetInr || 0),
            location: l.preferredLocation || '',
            type: l.inventoryType || '3BHK',
            stage: st.stage,
            stageLabel: st.label,
            stageColor: st.color,
            stageDays: 0.5,
            nextFollowUp: nextFollowUpVal,
            isTodayFollowUp: nextFollowUpVal.toLowerCase().includes('today'),
            lastDisposition: latest?.disposition || '',
            customAttributes: parsedCustom,
            notes: latest?.note || '',
            interactions: mappedInteractions,
            lastActive: l.lastContactedAt ? new Date(l.lastContactedAt).toLocaleString() : 'Synced from DB',
          };
        })
      );

      setInventory(
        (dbInv || []).map((u) => {
          let imageUrls = [];
          try {
            imageUrls = u.imageUrlsJson ? JSON.parse(u.imageUrlsJson) : [];
          } catch {
            imageUrls = [];
          }
          return {
            id: u.id,
            brokerId: u.brokerId,
            project: u.projectName,
            location: u.location,
            unit: u.unitNumber,
            type: u.unitType,
            superAreaSqft: u.superAreaSqft,
            askingPriceInr: u.askingPriceInr,
            area: `${u.superAreaSqft} sq.ft.`,
            price: formatInrPrice(u.askingPriceInr || 0),
            status: u.status,
            imageUrls: Array.isArray(imageUrls) ? imageUrls : [],
          };
        })
      );
    } catch (err) {
      showToast(err.message || 'Could not load workspace data', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadBrokerData();
  }, [loadBrokerData]);

  function handleConvertAiToLead(aiLead) {
    setLeads((prev) => [
      {
        id: 'lead-ai-' + Date.now(),
        ...aiLead,
        stageLabel: aiLead.stage === 'TOKEN' ? 'Token / Biana Pending' : 'New Inquiry',
        stageColor: aiLead.stage === 'TOKEN' ? 'bg-purple-100 text-purple-800 border-purple-200' : 'bg-blue-100 text-blue-800 border-blue-200',
        stageDays: 0.1,
        nextFollowUp: 'Today, 5:00 PM',
        isTodayFollowUp: true,
        customAttributes: {},
        interactions: [],
        lastActive: 'AI Extracted',
      },
      ...prev,
    ]);
    setActiveTab('leads');
    showToast(`Converted ${aiLead.name} to Kanban Lead`, 'success');
  }

  const initials = getInitials(user?.fullName, 'BR');
  const wonCount = leads.filter((l) => l.stage === 'WON').length;
  const todayFollowUps = useMemo(() => leads.filter((l) => l.isTodayFollowUp && l.stage !== 'WON'), [leads]);
  const activeLeads = useMemo(() => leads.filter((l) => l.stage !== 'WON'), [leads]);

  const allNavItems = useMemo(() => [...WORKSPACE_NAV, ...ACTIVITY_NAV], []);
  const activeNav = allNavItems.find((item) => item.id === activeTab) || WORKSPACE_NAV[0];

  const filterQuery = sidebarFilter.trim().toLowerCase();
  const visibleWorkspaceNav = WORKSPACE_NAV.filter((item) => item.label.toLowerCase().includes(filterQuery));
  const visibleActivityNav = ACTIVITY_NAV.filter((item) => item.label.toLowerCase().includes(filterQuery));

  const searchQuery = globalSearch.trim().toLowerCase();
  const searchResults = useMemo(() => {
    if (!searchQuery) return [];
    const matchedLeads = leads
      .filter((l) => `${l.name} ${l.phone} ${l.location}`.toLowerCase().includes(searchQuery))
      .slice(0, 4)
      .map((l) => ({
        key: `lead-${l.id}`,
        type: 'Lead',
        title: l.name,
        meta: l.location || l.budget,
        targetTab: 'leads',
      }));
    const matchedUnits = inventory
      .filter((u) => `${u.project} ${u.unit} ${u.location}`.toLowerCase().includes(searchQuery))
      .slice(0, 4)
      .map((u) => ({
        key: `unit-${u.id}`,
        type: 'Unit',
        title: `${u.project} - ${u.unit}`,
        meta: u.price,
        targetTab: 'inventory',
      }));
    return [...matchedLeads, ...matchedUnits];
  }, [searchQuery, leads, inventory]);

  function selectTab(tabId) {
    setActiveTab(tabId);
    setMobileNavOpen(false);
    setAlertsOpen(false);
  }

  function renderNavButton(item) {
    const isActive = activeTab === item.id;
    const badgeCount =
      item.id === 'leads'
        ? leads.length
        : item.id === 'inventory'
          ? inventory.length
          : item.id === 'deals'
            ? wonCount
            : null;

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => selectTab(item.id)}
        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition ${
          isActive
            ? 'bg-slate-100 text-slate-950 font-semibold border border-slate-200 dark:bg-slate-800 dark:text-white dark:border-slate-700'
            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
        }`}
      >
        <span className="flex items-center gap-2.5">
          <span
            className={`w-2 h-2 rounded-full ${
              isActive ? 'bg-orange-500' : 'bg-slate-300 dark:bg-slate-600'
            }`}
          />
          <span>{item.label}</span>
        </span>
        {badgeCount !== null && (
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
              isActive
                ? 'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            {badgeCount}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-800 dark:bg-slate-950 dark:text-slate-100 transition-colors">
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden"
        />
      )}

      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between transition-transform duration-200 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-4 space-y-5 overflow-y-auto">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-orange-500 shrink-0" />
                <h1 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                  Broker Workspace
                </h1>
              </div>
              <span className="mt-1 inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30">
                {user?.role === 'ADMIN' ? 'Admin Mode' : 'Sales Consultant'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden px-2 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            >
              Close
            </button>
          </div>

          <div className="space-y-1">
            <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
              WORKSPACE
            </div>
            {visibleWorkspaceNav.map(renderNavButton)}
          </div>

          <div className="space-y-1">
            <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
              ACTIVITY
            </div>
            {visibleActivityNav.map(renderNavButton)}
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login', { replace: true });
            }}
            className="block w-full text-center px-3 py-2 text-xs font-semibold rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30 transition"
          >
            Logout
          </button>

          <div className="flex items-center justify-between px-2 py-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Dark Mode</span>
            <button
              type="button"
              role="switch"
              aria-checked={darkMode}
              onClick={() => setDarkMode((prev) => !prev)}
              className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
                darkMode ? 'bg-orange-500' : 'bg-slate-200'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform ${
                  darkMode ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              Menu
            </button>
          </div>

          <div className="flex items-center gap-3 relative">
            <div className="relative">
              <button
                type="button"
                onClick={() => setAlertsOpen((prev) => !prev)}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30 transition"
              >
                <span>Follow-ups</span>
                <span className="font-bold">{todayFollowUps.length}</span>
              </button>

              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">Today's Action Queue</span>
                    <button
                      type="button"
                      onClick={() => setAlertsOpen(false)}
                      className="text-[11px] font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {activeLeads.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                        No pending leads right now.
                      </div>
                    ) : (
                      activeLeads.slice(0, 5).map((lead) => (
                        <button
                          key={lead.id}
                          type="button"
                          onClick={() => selectTab('leads')}
                          className="w-full px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">{lead.name}</span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300">
                              {lead.nextFollowUp}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {lead.type} • {lead.location || lead.budget}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={loadBrokerData}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 transition"
            >
              Refresh
            </button>

            <Link
              to="/profile"
              className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <span className="w-9 h-9 rounded-full bg-orange-500 text-white font-heading font-bold text-xs flex items-center justify-center shadow-sm">
                {initials}
              </span>
              <span className="hidden md:block text-left">
                <span className="block text-xs font-bold text-slate-900 dark:text-white leading-tight">
                  {user?.fullName || 'Broker'}
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                  {user?.phoneNumber || 'Agent Portal'}
                </span>
              </span>
            </Link>
          </div>
        </header>

        <main className="admin-dark-scope flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">{activeNav.label}</h2>
            </div>
          </div>

          {/* Today's Action Queue */}
          {(activeTab === 'leads' || activeTab === 'deals') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
                <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">My Active Leads</div>
                <div className="text-2xl font-black text-blue-950 mt-1">{activeLeads.length}</div>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
                <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Today's Follow-ups</div>
                <div className="text-2xl font-black text-orange-600 mt-1">{todayFollowUps.length}</div>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
                <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Deals Closed</div>
                <div className="text-2xl font-black text-emerald-700 mt-1">{wonCount} Won</div>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
                <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Available Units</div>
                <div className="text-2xl font-black text-slate-900 mt-1">{inventory.length}</div>
              </div>
            </div>
          )}

          {activeTab === 'leads' && (
            <BrokerLeadsTab
              leads={leads}
              setLeads={setLeads}
              inventory={inventory}
              currentUserId={user?.userId}
              onRefreshLeads={loadBrokerData}
              schemaFields={schemaFields}
              setSchemaFields={setSchemaFields}
              showToast={showToast}
            />
          )}

          {activeTab === 'inventory' && (
            <BrokerInventoryTab
              inventory={inventory}
              setInventory={setInventory}
              leads={leads}
              currentUserId={user?.userId}
              onRefreshInventory={loadBrokerData}
              showToast={showToast}
            />
          )}

          {activeTab === 'calendar' && (
            <AdminCalendarTab
              brokers={user?.userId ? [{ id: user.userId, fullName: user.fullName || 'Me' }] : []}
              leads={leads.map((l) => ({ id: l.id, clientName: l.name, phoneNumber: l.phone }))}
              defaultBrokerId={user?.role === 'BROKER' ? user?.userId || '' : ''}
              showAgentScope={false}
              showToast={showToast}
            />
          )}

          {activeTab === 'followups' && (
            <BrokerFollowupsTab leads={leads} onOpenLeads={() => selectTab('leads')} />
          )}

          {activeTab === 'deals' && (
            <BrokerDealsTab leads={leads} user={user} showToast={showToast} />
          )}
        </main>
      </div>
    </div>
  );
}
