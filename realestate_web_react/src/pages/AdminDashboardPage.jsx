import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/apiClient';
import { useAuth } from '../context/AuthContext';
import { getInitials, formatInrPrice } from '../utils/formatters';
import AdminOverviewTab from '../components/admin/AdminOverviewTab';
import AdminTeamTab from '../components/admin/AdminTeamTab';
import AdminInventoryTab from '../components/admin/AdminInventoryTab';
import AdminLeadsTab from '../components/admin/AdminLeadsTab';
import AdminCalendarTab from '../components/admin/AdminCalendarTab';
import AdminOrderTab from '../components/admin/AdminOrderTab';
import AdminTransactionTab from '../components/admin/AdminTransactionTab';
import AdminInboxTab from '../components/admin/AdminInboxTab';
import AdminSidebar from '../components/admin/AdminSidebar';
import dashboardIcon from '../assets/icons/dashboard.png';
import agentsIcon from '../assets/icons/agents.png';
import customerIcon from '../assets/icons/customer.png';
import analyticsIcon from '../assets/icons/analytics.jpg';
import orderIcon from '../assets/icons/order.jpg';
import transactionIcon from '../assets/icons/transaction.jpg';
import calendarIcon from '../assets/icons/calendar.jpg';
import propertyIcon from '../assets/icons/property.jpg';
import inboxIcon from '../assets/icons/inbox.png';

const NAV_ICONS = {
  dashboard: dashboardIcon,
  property: propertyIcon,
  agents: agentsIcon,
  customer: customerIcon,
  analytics: analyticsIcon,
  order: orderIcon,
  transaction: transactionIcon,
  inbox: inboxIcon,
  calendar: calendarIcon,
};

const MAIN_NAV = [
  { id: 'dashboard', label: 'Dashboard', subtitle: 'Executive KPIs, broker scorecard, and story links' },
  { id: 'property', label: 'Property', subtitle: 'Company inventory units, pricing, and availability' },
  { id: 'agents', label: 'Agents', subtitle: 'Broker roster, privacy mode, and account controls' },
  { id: 'customer', label: 'Customer', subtitle: 'All buyer inquiries, pipeline stages, and SLA status' },
  { id: 'analytics', label: 'Analytics', subtitle: 'Macro sales funnel and spatial locality heatmap' },
  { id: 'order', label: 'Order', subtitle: 'Unit bookings, token locks, and deal pipeline' },
  { id: 'transaction', label: 'Transaction', subtitle: 'Booking payments, commission ledger, and settlements' },
];

const APPS_NAV = [
  { id: 'inbox', label: 'Inbox', subtitle: 'Unified broker call logs and customer follow-up feed' },
  { id: 'calendar', label: 'Calendar', subtitle: 'Site visits, team meetings, and follow-up schedule' },
];

const UPCOMING_MODULES = {
  order: {
    title: 'Order & Booking Pipeline',
    phase: 'Phase 3',
    description: 'Track unit token locks, booking confirmations, and deal closure milestones linked to inventory and customers.',
  },
  transaction: {
    title: 'Transaction & Commission Ledger',
    phase: 'Phase 3',
    description: 'Monitor token payments, broker commission splits, and settlement statuses across closed deals.',
  },
  inbox: {
    title: 'Unified Communication Inbox',
    phase: 'Phase 3',
    description: 'Centralized feed of broker call logs, WhatsApp follow-ups, and internal team notes.',
  },
};

export default function AdminDashboardPage() {
  const { user, logout, showToast } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [brokers, setBrokers] = useState([]);
  const [leads, setLeads] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [sidebarFilter, setSidebarFilter] = useState('');
  const [globalSearch, setGlobalSearch] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('admin_dark_mode') === 'true');
  const [companyInfo, setCompanyInfo] = useState({
    companyName: user?.companyName || 'Truecaller-for-Brokers',
    reraRegistrationNumber: 'RERA-PENDING',
  });

  useEffect(() => {
    localStorage.setItem('admin_dark_mode', String(darkMode));
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    return () => {
      document.documentElement.classList.remove('dark');
    };
  }, [darkMode]);

  const loadAllData = useCallback(async () => {
    const [bRes, lRes, iRes, pRes] = await Promise.allSettled([
      apiRequest('/api/v1/admin/brokers'),
      apiRequest('/api/v1/admin/leads'),
      apiRequest('/api/v1/admin/inventory'),
      apiRequest('/api/v1/profile'),
    ]);

    if (bRes.status === 'fulfilled') setBrokers(bRes.value || []);
    if (lRes.status === 'fulfilled') setLeads(lRes.value || []);
    if (iRes.status === 'fulfilled') setInventory(iRes.value || []);

    if (pRes.status === 'fulfilled' && pRes.value) {
      setCompanyInfo({
        companyName: pRes.value.companyName || 'Truecaller-for-Brokers',
        reraRegistrationNumber: pRes.value.reraRegistrationNumber || 'RERA-PENDING',
      });
    } else if (pRes.status === 'rejected' && /not found/i.test(pRes.reason?.message || '')) {
      logout();
      navigate('/login', { replace: true });
      return;
    }

    const firstRejected = [bRes, lRes, iRes, pRes].find((r) => r.status === 'rejected');
    if (firstRejected) {
      showToast(firstRejected.reason?.message || 'Failed to load some dashboard data', 'error');
    }
  }, [logout, navigate, showToast]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  const initials = getInitials(user?.fullName, 'AD');

  const allNavItems = useMemo(() => [...MAIN_NAV, ...APPS_NAV], []);
  const activeNav = allNavItems.find((item) => item.id === activeTab) || MAIN_NAV[0];

  const filterQuery = sidebarFilter.trim().toLowerCase();
  const visibleMainNav = MAIN_NAV.filter((item) => item.label.toLowerCase().includes(filterQuery));
  const visibleAppsNav = APPS_NAV.filter((item) => item.label.toLowerCase().includes(filterQuery));

  const searchQuery = globalSearch.trim().toLowerCase();
  const searchResults = useMemo(() => {
    if (!searchQuery) return [];
    const matchedLeads = leads
      .filter((l) => `${l.clientName} ${l.phoneNumber} ${l.preferredLocation}`.toLowerCase().includes(searchQuery))
      .slice(0, 4)
      .map((l) => ({
        key: `lead-${l.id}`,
        type: 'Customer',
        title: l.clientName || l.phoneNumber,
        meta: l.preferredLocation || l.currentStageId,
        targetTab: 'customer',
      }));
    const matchedUnits = inventory
      .filter((u) => `${u.projectName} ${u.unitNumber} ${u.locality}`.toLowerCase().includes(searchQuery))
      .slice(0, 4)
      .map((u) => ({
        key: `unit-${u.id}`,
        type: 'Property',
        title: `${u.projectName} - ${u.unitNumber}`,
        meta: u.askingPriceInr ? formatInrPrice(u.askingPriceInr) : u.locality || 'Unit',
        targetTab: 'property',
      }));
    const matchedBrokers = brokers
      .filter((b) => `${b.fullName} ${b.phoneNumber} ${b.role}`.toLowerCase().includes(searchQuery))
      .slice(0, 3)
      .map((b) => ({
        key: `broker-${b.id}`,
        type: 'Agent',
        title: b.fullName,
        meta: b.role,
        targetTab: 'agents',
      }));
    return [...matchedLeads, ...matchedUnits, ...matchedBrokers];
  }, [searchQuery, leads, inventory, brokers]);

  const activeLeads = useMemo(
    () => leads.filter((l) => l.currentStageId !== 'deal_closed'),
    [leads]
  );
  const activeLeadsCount = activeLeads.length;

  function selectTab(tabId) {
    setActiveTab(tabId);
    setMobileNavOpen(false);
    setNotificationsOpen(false);
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-800 dark:bg-slate-950 dark:text-slate-100 transition-colors">
      <AdminSidebar
        companyInfo={companyInfo}
        visibleMainNav={visibleMainNav}
        visibleAppsNav={visibleAppsNav}
        activeTab={activeTab}
        navIcons={NAV_ICONS}
        inventoryCount={inventory.length}
        brokersCount={brokers.length}
        leadsCount={leads.length}
        mobileNavOpen={mobileNavOpen}
        setMobileNavOpen={setMobileNavOpen}
        onSelectTab={selectTab}
        onLogout={() => {
          logout();
          navigate('/login', { replace: true });
        }}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
      />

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
                onClick={() => setNotificationsOpen((prev) => !prev)}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30 transition"
              >
                <span>Alerts</span>
                <span className="font-bold">{activeLeadsCount}</span>
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">Pipeline Alerts</span>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-[11px] font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {activeLeads.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                        All leads are closed. No pending alerts.
                      </div>
                    ) : (
                      activeLeads.slice(0, 5).map((lead) => (
                        <button
                          key={lead.id}
                          type="button"
                          onClick={() => selectTab('customer')}
                          className="w-full px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {lead.clientName || lead.phoneNumber}
                            </span>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300">
                              {lead.currentStageId}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {lead.preferredLocation || 'Follow-up pending'}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => selectTab('calendar')}
                      className="text-orange-600 hover:text-orange-700 dark:text-orange-400"
                    >
                      Open Calendar
                    </button>
                    <button
                      type="button"
                      onClick={() => selectTab('inbox')}
                      className="text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                    >
                      View Inbox
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={loadAllData}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 transition"
            >
              Refresh Data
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
                  {user?.fullName || 'Admin'}
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                  {user?.phoneNumber || 'Enterprise Admin'}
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
            {(activeTab === 'dashboard' || activeTab === 'property') && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => selectTab('property')}
                  className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-orange-500 hover:bg-orange-600 text-white shadow-sm transition"
                >
                  Manage Property
                </button>
              </div>
            )}
          </div>

          {activeTab === 'dashboard' && (
            <AdminOverviewTab
              key="dashboard"
              mode="dashboard"
              brokers={brokers}
              leads={leads}
              inventory={inventory}
              showToast={showToast}
            />
          )}

          {activeTab === 'analytics' && (
            <AdminOverviewTab
              key="analytics"
              mode="analytics"
              brokers={brokers}
              leads={leads}
              inventory={inventory}
              showToast={showToast}
            />
          )}

          {activeTab === 'property' && (
            <AdminInventoryTab
              inventory={inventory}
              brokers={brokers}
              onRefresh={loadAllData}
              showToast={showToast}
            />
          )}

          {activeTab === 'agents' && (
            <AdminTeamTab brokers={brokers} onRefresh={loadAllData} showToast={showToast} />
          )}

          {activeTab === 'customer' && (
            <AdminLeadsTab leads={leads} brokers={brokers} onRefresh={loadAllData} showToast={showToast} />
          )}

          {activeTab === 'calendar' && (
            <AdminCalendarTab brokers={brokers} leads={leads} showToast={showToast} />
          )}

          {activeTab === 'order' && (
            <AdminOrderTab
              brokers={brokers}
              leads={leads}
              inventory={inventory}
              showToast={showToast}
              onOpenTransactions={() => selectTab('transaction')}
            />
          )}

          {activeTab === 'transaction' && (
            <AdminTransactionTab brokers={brokers} showToast={showToast} />
          )}

          {activeTab === 'inbox' && (
            <AdminInboxTab brokers={brokers} showToast={showToast} />
          )}
        </main>
      </div>
    </div>
  );
}
