import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { apiRequest } from '../../api/apiClient';
import { getInitials } from '../../utils/formatters';

export default function AdminInboxTab({ brokers, showToast }) {
  const [feed, setFeed] = useState([]);
  const [brokerFilter, setBrokerFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  const loadInbox = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/api/v1/admin/inbox');
      setFeed(data || []);
    } catch (err) {
      showToast(err.message || 'Failed to load inbox feed', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadInbox();
  }, [loadInbox]);

  const filteredFeed = useMemo(() => {
    return feed.filter((item) => {
      if (brokerFilter && item.brokerId !== brokerFilter) return false;
      if (search.trim()) {
        const hay = `${item.clientName} ${item.clientPhone} ${item.summary} ${item.actionItem} ${item.brokerName}`.toLowerCase();
        if (!hay.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [feed, brokerFilter, search]);

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            aria-label="Search inbox"
            placeholder=""
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
          />
          <select
            value={brokerFilter}
            onChange={(e) => setBrokerFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
          >
            <option value="">All Agents</option>
            {brokers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.fullName}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={loadInbox}
          className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 transition"
        >
          {loading ? 'Refreshing...' : 'Refresh Inbox'}
        </button>
      </div>

      <div className="space-y-3">
        {filteredFeed.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center text-xs text-slate-400 dark:text-slate-500 shadow-sm">
            No call logs or customer interaction notes found yet.
          </div>
        ) : (
          filteredFeed.map((item) => (
            <div
              key={item.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col sm:flex-row sm:items-start justify-between gap-4"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-full bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300 font-bold text-xs flex items-center justify-center shrink-0">
                  {getInitials(item.clientName, 'CL')}
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">{item.clientName}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{item.clientPhone}</span>
                    {item.preferredLocation && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {item.preferredLocation}
                      </span>
                    )}
                  </div>
                  {item.summary && (
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{item.summary}</p>
                  )}
                  {item.actionItem && (
                    <div className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                      Next Action: {item.actionItem}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 dark:text-slate-500 pt-1">
                    <span>Agent: {item.brokerName}</span>
                    <span>Duration: {item.durationSeconds || 0}s</span>
                    {item.createdAt && <span>{new Date(item.createdAt).toLocaleString()}</span>}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`https://wa.me/${(item.clientPhone || '').replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 text-xs font-bold rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                >
                  WhatsApp
                </a>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
