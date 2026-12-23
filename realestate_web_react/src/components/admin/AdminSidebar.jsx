import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

const SIDEBAR_STORAGE_KEY = 'admin_sidebar_collapsed';

export default function AdminSidebar({
  companyInfo,
  visibleMainNav,
  visibleAppsNav,
  activeTab,
  navIcons,
  inventoryCount,
  brokersCount,
  leadsCount,
  mobileNavOpen,
  setMobileNavOpen,
  onSelectTab,
  onLogout,
  darkMode,
  setDarkMode,
}) {
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true'
  );
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );

  useEffect(() => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const effectiveCollapsed = isDesktop && collapsed;

  function renderNavButton(item) {
    const isActive = activeTab === item.id;
    const badgeCount =
      item.id === 'property'
        ? inventoryCount
        : item.id === 'agents'
          ? brokersCount
          : item.id === 'customer'
            ? leadsCount
            : null;
    const iconSrc = navIcons[item.id];

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectTab(item.id)}
        title={effectiveCollapsed ? item.label : undefined}
        className={`relative group w-full flex items-center ${
          effectiveCollapsed ? 'justify-center px-2' : 'justify-between px-3'
        } py-2.5 rounded-xl text-sm font-medium transition-colors ${
          isActive
            ? 'text-slate-950 font-semibold dark:text-white'
            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
        }`}
      >
        {isActive && (
          <motion.span
            layoutId="adminActivePill"
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="absolute inset-0 rounded-xl bg-slate-100 border border-slate-200 dark:bg-slate-800 dark:border-slate-700"
          />
        )}

        <span className="relative z-10 flex items-center gap-2.5 min-w-0">
          {iconSrc ? (
            <img
              src={iconSrc}
              alt=""
              className="w-5 h-5 rounded-md object-contain bg-white shrink-0"
            />
          ) : (
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isActive ? 'bg-orange-500' : 'bg-slate-300 dark:bg-slate-600'
              }`}
            />
          )}
          <AnimatePresence initial={false}>
            {!effectiveCollapsed && (
              <motion.span
                key="label"
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -4 }}
                transition={{ duration: 0.16 }}
                className="truncate"
              >
                {item.label}
              </motion.span>
            )}
          </AnimatePresence>
        </span>

        {!effectiveCollapsed && badgeCount !== null && (
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.16 }}
            className={`relative z-10 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
              isActive
                ? 'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            {badgeCount}
          </motion.span>
        )}

        {effectiveCollapsed && (
          <span
            role="tooltip"
            className="pointer-events-none hidden lg:group-hover:flex items-center gap-1.5 absolute left-full top-1/2 -translate-y-1/2 ml-2.5 z-50 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-800 text-xs font-semibold whitespace-nowrap shadow-lg border border-slate-700"
          >
            <span>{item.label}</span>
            {badgeCount !== null && (
              <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-orange-500/20 text-orange-300">
                {badgeCount}
              </span>
            )}
          </span>
        )}
      </button>
    );
  }

  return (
    <>
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden"
        />
      )}

      <motion.aside
        initial={false}
        animate={{ width: isDesktop ? (collapsed ? 72 : 240) : 256 }}
        transition={{ duration: 0.22, ease: 'easeInOut' }}
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between transition-transform duration-200 lg:transition-none ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className={`${effectiveCollapsed ? 'p-2.5 overflow-visible' : 'p-4 overflow-y-auto'} space-y-5`}>
          <div className={`flex items-center ${effectiveCollapsed ? 'justify-center' : 'justify-between'} gap-2 px-1`}>
            {!effectiveCollapsed ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.18 }}
                className="min-w-0"
              >
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-orange-500 shrink-0" />
                  <h1 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                    {companyInfo.companyName}
                  </h1>
                </div>
                <span className="mt-1 inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30">
                  {companyInfo.reraRegistrationNumber}
                </span>
              </motion.div>
            ) : (
              <span className="w-3 h-3 rounded-full bg-orange-500 shrink-0 lg:hidden" />
            )}

            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition shrink-0"
            >
              <svg
                className={`w-4 h-4 transition-transform duration-200 ${collapsed ? 'rotate-180' : ''}`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>

            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden px-2 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            >
              Close
            </button>
          </div>

          <div className="space-y-1">
            {!effectiveCollapsed && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.16 }}
                className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5"
              >
                MAIN
              </motion.div>
            )}
            {visibleMainNav.map(renderNavButton)}
          </div>

          <div className="space-y-1">
            {!effectiveCollapsed && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.16 }}
                className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5"
              >
                APPS
              </motion.div>
            )}
            {visibleAppsNav.map(renderNavButton)}
          </div>
        </div>

        <div className={`${effectiveCollapsed ? 'p-2.5' : 'p-4'} border-t border-slate-200 dark:border-slate-800 space-y-3`}>
          <button
            type="button"
            onClick={onLogout}
            title={effectiveCollapsed ? 'Logout' : undefined}
            className="block w-full text-center px-2 py-2 text-xs font-semibold rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30 transition truncate"
          >
            {effectiveCollapsed ? 'Exit' : 'Logout'}
          </button>

          <div className={`flex items-center ${effectiveCollapsed ? 'justify-center' : 'justify-between px-2'} py-1`}>
            {!effectiveCollapsed && (
              <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.16 }}
                className="text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Dark Mode
              </motion.span>
            )}
            <button
              type="button"
              role="switch"
              aria-checked={darkMode}
              title="Dark Mode"
              onClick={() => setDarkMode((prev) => !prev)}
              className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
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
      </motion.aside>
    </>
  );
}
