import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { apiRequest } from '../../api/apiClient';
import { getInitials } from '../../utils/formatters';

const SCHEDULE_TYPES = [
  'Site Visit',
  'Project Review',
  'Online Meeting',
  'Call Follow-up',
  'Other',
];

const CATEGORIES = [
  {
    name: 'Site Visit',
    dotClass: 'bg-orange-500',
    cardClass: 'bg-orange-50 border-t-4 border-t-orange-500 border border-orange-200 dark:bg-orange-500/15 dark:border-orange-500/30',
    badgeClass: 'bg-orange-500 text-white',
    pillClass: 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300',
  },
  {
    name: 'Follow-up',
    dotClass: 'bg-indigo-500',
    cardClass: 'bg-indigo-50 border-t-4 border-t-indigo-500 border border-indigo-200 dark:bg-indigo-500/15 dark:border-indigo-500/30',
    badgeClass: 'bg-indigo-500 text-white',
    pillClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-300',
  },
  {
    name: 'Booking',
    dotClass: 'bg-emerald-500',
    cardClass: 'bg-emerald-50 border-t-4 border-t-emerald-500 border border-emerald-200 dark:bg-emerald-500/15 dark:border-emerald-500/30',
    badgeClass: 'bg-emerald-500 text-white',
    pillClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
  {
    name: 'Internal Meeting',
    dotClass: 'bg-rose-500',
    cardClass: 'bg-rose-50 border-t-4 border-t-rose-500 border border-rose-200 dark:bg-rose-500/15 dark:border-rose-500/30',
    badgeClass: 'bg-rose-500 text-white',
    pillClass: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300',
  },
];

const HOURS = Array.from({ length: 12 }, (_, idx) => 9 + idx);
const ROW_HEIGHT = 64;

function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseMinutes(timeStr) {
  const [hStr, mStr] = (timeStr || '09:00').split(':');
  return Number(hStr || 9) * 60 + Number(mStr || 0);
}

function formatTime12(timeStr) {
  const [hStr, mStr] = (timeStr || '09:00').split(':');
  const h = Number(hStr || 0);
  const m = String(Number(mStr || 0)).padStart(2, '0');
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${suffix}`;
}

function formatHourLabel(hour) {
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}${suffix}`;
}

function formatDurationMinutes(totalMins) {
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
}

function getCategoryStyle(categoryName) {
  return CATEGORIES.find((c) => c.name === categoryName) || CATEGORIES[0];
}

export default function AdminCalendarTab({ brokers, leads, showToast, defaultBrokerId = '', showAgentScope = true }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [viewMode, setViewMode] = useState('week');
  const [brokerFilter, setBrokerFilter] = useState(defaultBrokerId);

  useEffect(() => {
    if (defaultBrokerId) {
      setBrokerFilter(defaultBrokerId);
    }
  }, [defaultBrokerId]);
  const [activeScheduleTypes, setActiveScheduleTypes] = useState(() => [...SCHEDULE_TYPES]);
  const [activeCategories, setActiveCategories] = useState(() => CATEGORIES.map((c) => c.name));

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formState, setFormState] = useState({
    title: '',
    category: 'Site Visit',
    scheduleType: 'Site Visit',
    eventDate: toIsoDate(new Date()),
    startTime: '11:00',
    endTime: '12:30',
    brokerId: '',
    leadId: '',
    participants: '',
    notes: '',
  });

  const loadSchedules = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/api/v1/admin/schedules');
      setEvents(data || []);
    } catch (err) {
      showToast(err.message || 'Failed to load schedules', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadSchedules();
  }, [loadSchedules]);

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (brokerFilter && ev.brokerId !== brokerFilter) return false;
      if (!activeScheduleTypes.includes(ev.scheduleType)) return false;
      if (!activeCategories.includes(ev.category)) return false;
      return true;
    });
  }, [events, brokerFilter, activeScheduleTypes, activeCategories]);

  const categoryCounts = useMemo(() => {
    const counts = {};
    CATEGORIES.forEach((c) => {
      counts[c.name] = 0;
    });
    events.forEach((ev) => {
      if (counts[ev.category] !== undefined) {
        counts[ev.category] += 1;
      }
    });
    return counts;
  }, [events]);

  const miniCalendarDays = useMemo(() => {
    const year = selectedDate.getFullYear();
    const month = selectedDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);
    return Array.from({ length: 42 }, (_, idx) => {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + idx);
      return d;
    });
  }, [selectedDate]);

  const weekDays = useMemo(() => {
    const start = new Date(selectedDate);
    start.setDate(selectedDate.getDate() - selectedDate.getDay());
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(start);
      d.setDate(start.getDate() + idx);
      return d;
    });
  }, [selectedDate]);

  const eventsByDate = useMemo(() => {
    const map = {};
    filteredEvents.forEach((ev) => {
      const key = ev.eventDate;
      if (!map[key]) map[key] = [];
      map[key].push(ev);
    });
    return map;
  }, [filteredEvents]);

  function toggleScheduleType(typeName) {
    setActiveScheduleTypes((prev) =>
      prev.includes(typeName) ? prev.filter((item) => item !== typeName) : [...prev, typeName]
    );
  }

  function toggleCategory(catName) {
    setActiveCategories((prev) =>
      prev.includes(catName) ? prev.filter((item) => item !== catName) : [...prev, catName]
    );
  }

  function shiftCalendar(direction) {
    const next = new Date(selectedDate);
    if (viewMode === 'day') {
      next.setDate(next.getDate() + direction);
    } else if (viewMode === 'week') {
      next.setDate(next.getDate() + direction * 7);
    } else {
      next.setMonth(next.getMonth() + direction);
    }
    setSelectedDate(next);
  }

  function shiftMiniMonth(direction) {
    const next = new Date(selectedDate);
    next.setMonth(next.getMonth() + direction);
    setSelectedDate(next);
  }

  function openCreateModal(dateObj) {
    const targetDate = dateObj ? toIsoDate(dateObj) : toIsoDate(selectedDate);
    setEditingId(null);
    setFormState({
      title: '',
      category: 'Site Visit',
      scheduleType: 'Site Visit',
      eventDate: targetDate,
      startTime: '11:00',
      endTime: '12:30',
      brokerId: brokerFilter || '',
      leadId: '',
      participants: '',
      notes: '',
    });
    setModalOpen(true);
  }

  function openEditModal(ev) {
    setEditingId(ev.id);
    setFormState({
      title: ev.title || '',
      category: ev.category || 'Site Visit',
      scheduleType: ev.scheduleType || 'Site Visit',
      eventDate: ev.eventDate || toIsoDate(selectedDate),
      startTime: ev.startTime || '11:00',
      endTime: ev.endTime || '12:30',
      brokerId: ev.brokerId || '',
      leadId: ev.leadId || '',
      participants: ev.participants || '',
      notes: ev.notes || '',
    });
    setModalOpen(true);
  }

  async function handleSaveSchedule(e) {
    e.preventDefault();
    if (!formState.title.trim()) {
      showToast('Schedule title is required', 'error');
      return;
    }
    if (parseMinutes(formState.endTime) <= parseMinutes(formState.startTime)) {
      showToast('End time must be after start time', 'error');
      return;
    }
    const payload = {
      title: formState.title.trim(),
      category: formState.category,
      scheduleType: formState.scheduleType,
      eventDate: formState.eventDate,
      startTime: formState.startTime,
      endTime: formState.endTime,
      brokerId: formState.brokerId || null,
      leadId: formState.leadId || null,
      participants: formState.participants.trim(),
      notes: formState.notes.trim(),
    };

    try {
      if (editingId) {
        await apiRequest(`/api/v1/admin/schedules/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Schedule updated', 'success');
      } else {
        await apiRequest('/api/v1/admin/schedules', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Schedule added', 'success');
      }
      setModalOpen(false);
      await loadSchedules();
    } catch (err) {
      showToast(err.message || 'Failed to save schedule', 'error');
    }
  }

  async function handleDeleteSchedule(id) {
    try {
      await apiRequest(`/api/v1/admin/schedules/${id}`, { method: 'DELETE' });
      showToast('Schedule deleted', 'success');
      setModalOpen(false);
      await loadSchedules();
    } catch (err) {
      showToast(err.message || 'Failed to delete schedule', 'error');
    }
  }

  function getBrokerName(brokerId) {
    const found = brokers.find((b) => b.id === brokerId);
    return found ? found.fullName : '';
  }

  function getLeadName(leadId) {
    const found = leads.find((l) => l.id === leadId);
    return found ? found.clientName || found.phoneNumber || '' : '';
  }

  const brokerEventCounts = useMemo(() => {
    const counts = {};
    brokers.forEach((b) => {
      counts[b.id] = 0;
    });
    events.forEach((ev) => {
      if (ev.brokerId && counts[ev.brokerId] !== undefined) {
        counts[ev.brokerId] += 1;
      }
    });
    return counts;
  }, [events, brokers]);

  function getParticipantChips(ev) {
    const names = [];
    const brokerName = getBrokerName(ev.brokerId);
    if (brokerName) names.push(brokerName);
    if (ev.participants) {
      ev.participants
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
        .forEach((p) => names.push(p));
    }
    return names;
  }

  const selectedIso = toIsoDate(selectedDate);
  const monthYearLabel = selectedDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const monthLabel = selectedDate.toLocaleDateString('en-US', { month: 'long' });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {loading ? 'Syncing schedules...' : `${filteredEvents.length} scheduled items visible`}
        </div>
        <button
          type="button"
          onClick={() => openCreateModal(selectedDate)}
          className="px-4 py-2.5 text-xs font-bold rounded-xl bg-orange-500 hover:bg-orange-600 text-white shadow-sm transition"
        >
          + Add New Schedule
        </button>
      </div>

      <div className="flex flex-col lg:flex-row gap-5 items-start">
        <div className="w-full lg:w-72 shrink-0 space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-4">
            {showAgentScope && (
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
                  Calendar Scope
                </label>
                <select
                  value={brokerFilter}
                  onChange={(e) => setBrokerFilter(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none"
                >
                  <option value="">All Calendar</option>
                  {brokers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.fullName}
                    </option>
                  ))}
                </select>

                {brokers.length > 0 && (
                  <div className="mt-3 space-y-1">
                    <button
                      type="button"
                      onClick={() => setBrokerFilter('')}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-medium transition ${
                        !brokerFilter
                          ? 'bg-orange-50 text-orange-700 font-bold dark:bg-orange-500/20 dark:text-orange-300'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>All Agents</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                        {events.length}
                      </span>
                    </button>
                    {brokers.map((b) => {
                      const isSelectedBroker = brokerFilter === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setBrokerFilter(isSelectedBroker ? '' : b.id)}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-medium transition ${
                            isSelectedBroker
                              ? 'bg-orange-50 text-orange-700 font-bold dark:bg-orange-500/20 dark:text-orange-300'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span className="truncate">{b.fullName}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0">
                            {brokerEventCounts[b.id] || 0}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className={showAgentScope ? 'border-t border-slate-100 dark:border-slate-800 pt-4' : ''}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-900 dark:text-white">{monthYearLabel}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => shiftMiniMonth(-1)}
                    className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    &lt;
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftMiniMonth(1)}
                    className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    &gt;
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-400 dark:text-slate-500 mb-1.5">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 text-center">
                {miniCalendarDays.map((dayObj) => {
                  const iso = toIsoDate(dayObj);
                  const isCurrentMonth = dayObj.getMonth() === selectedDate.getMonth();
                  const isSelected = iso === selectedIso;
                  const hasEvents = (eventsByDate[iso] || []).length > 0;

                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => setSelectedDate(dayObj)}
                      className={`relative h-8 rounded-full text-xs font-semibold flex items-center justify-center transition ${
                        isSelected
                          ? 'bg-orange-500 text-white shadow-sm'
                          : isCurrentMonth
                            ? 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                            : 'text-slate-300 dark:text-slate-600'
                      }`}
                    >
                      <span>{dayObj.getDate()}</span>
                      {hasEvents && !isSelected && (
                        <span className="absolute bottom-1 w-1 h-1 rounded-full bg-orange-500" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2.5">
            <div className="text-xs font-bold text-slate-900 dark:text-white">My Schedule</div>
            {SCHEDULE_TYPES.map((typeName) => {
              const checked = activeScheduleTypes.includes(typeName);
              return (
                <label
                  key={typeName}
                  className="flex items-center gap-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleScheduleType(typeName)}
                    className="rounded border-slate-300 text-orange-500 focus:ring-orange-500"
                  />
                  <span>{typeName}</span>
                </label>
              );
            })}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2.5">
            <div className="text-xs font-bold text-slate-900 dark:text-white">Categories</div>
            {CATEGORIES.map((cat) => {
              const active = activeCategories.includes(cat.name);
              return (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => toggleCategory(cat.name)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-medium transition ${
                    active
                      ? 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                      : 'opacity-45 text-slate-500 dark:text-slate-500'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded ${cat.dotClass}`} />
                    <span>{cat.name}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                    {categoryCounts[cat.name] || 0}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 min-w-0 w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => shiftCalendar(-1)}
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                &lt;
              </button>
              <span className="text-base font-extrabold text-slate-900 dark:text-white px-2">{monthLabel}</span>
              <button
                type="button"
                onClick={() => shiftCalendar(1)}
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                &gt;
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(new Date())}
                className="ml-2 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Today
              </button>
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-1 bg-slate-50 dark:bg-slate-800">
              {['day', 'week', 'month'].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`px-3.5 py-1.5 text-xs font-bold rounded-lg capitalize transition ${
                    viewMode === mode
                      ? 'bg-slate-900 text-white dark:bg-orange-500 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {viewMode === 'week' && (
            <div className="overflow-x-auto">
              <div className="min-w-[820px]">
                <div className="grid grid-cols-8 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                  <div className="py-3 px-2 text-center text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                    Time
                  </div>
                  {weekDays.map((dayObj) => {
                    const iso = toIsoDate(dayObj);
                    const dayEvents = eventsByDate[iso] || [];
                    const totalMins = dayEvents.reduce(
                      (sum, ev) => sum + Math.max(30, parseMinutes(ev.endTime) - parseMinutes(ev.startTime)),
                      0
                    );
                    const isSelected = iso === selectedIso;
                    return (
                      <div
                        key={iso}
                        onClick={() => setSelectedDate(dayObj)}
                        className={`py-3 px-2 text-center border-l border-slate-200 dark:border-slate-800 cursor-pointer ${
                          isSelected ? 'bg-orange-50/60 dark:bg-orange-500/10' : ''
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {dayObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                        </div>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                          {formatDurationMinutes(totalMins)}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-8 relative">
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {HOURS.map((hour) => (
                      <div
                        key={hour}
                        style={{ height: `${ROW_HEIGHT}px` }}
                        className="px-2 pt-2 text-right text-[11px] font-semibold text-slate-400 dark:text-slate-500"
                      >
                        {formatHourLabel(hour)}
                      </div>
                    ))}
                  </div>

                  {weekDays.map((dayObj) => {
                    const iso = toIsoDate(dayObj);
                    const dayEvents = eventsByDate[iso] || [];
                    return (
                      <div
                        key={iso}
                        className="relative border-l border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800"
                      >
                        {HOURS.map((hour) => (
                          <div
                            key={hour}
                            onClick={() => openCreateModal(dayObj)}
                            style={{ height: `${ROW_HEIGHT}px` }}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 cursor-pointer"
                          />
                        ))}

                        {dayEvents.map((ev) => {
                          const startMins = Math.max(9 * 60, parseMinutes(ev.startTime));
                          const endMins = Math.min(21 * 60, Math.max(startMins + 45, parseMinutes(ev.endTime)));
                          const topPx = ((startMins - 9 * 60) / 60) * ROW_HEIGHT + 2;
                          const heightPx = Math.max(66, ((endMins - startMins) / 60) * ROW_HEIGHT - 4);
                          const style = getCategoryStyle(ev.category);
                          const chips = getParticipantChips(ev);
                          const brokerName = getBrokerName(ev.brokerId);
                          const leadName = getLeadName(ev.leadId);

                          return (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditModal(ev);
                              }}
                              style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                              className={`absolute left-1.5 right-1.5 rounded-xl p-2 text-left shadow-sm overflow-hidden flex flex-col justify-between transition hover:shadow-md ${style.cardClass}`}
                            >
                              <div className="min-w-0">
                                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-300">
                                  {formatTime12(ev.startTime)}
                                </div>
                                <div className="text-xs font-bold text-slate-900 dark:text-white leading-snug line-clamp-1 mt-0.5">
                                  {ev.title}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-1">
                                  <span className="inline-block px-1.5 py-0.5 rounded bg-white/85 dark:bg-slate-900/70 text-[10px] font-bold text-slate-800 dark:text-slate-100 truncate max-w-full">
                                    Agent: {brokerName || 'Unassigned'}
                                  </span>
                                  {leadName && (
                                    <span className="inline-block px-1.5 py-0.5 rounded bg-white/60 dark:bg-slate-900/50 text-[10px] font-semibold text-slate-700 dark:text-slate-200 truncate max-w-full">
                                      Client: {leadName}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {chips.length > 0 && (
                                <div className="flex items-center -space-x-1.5 mt-1">
                                  {chips.slice(0, 2).map((name, idx) => (
                                    <span
                                      key={`${ev.id}-p-${idx}`}
                                      className="w-6 h-6 rounded-full bg-slate-800 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-slate-900"
                                    >
                                      {getInitials(name, 'U')}
                                    </span>
                                  ))}
                                  {chips.length > 2 && (
                                    <span className={`w-6 h-6 rounded-full text-[9px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-slate-900 ${style.badgeClass}`}>
                                      +{chips.length - 2}
                                    </span>
                                  )}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {viewMode === 'day' && (
            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {selectedDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                </div>
                <button
                  type="button"
                  onClick={() => openCreateModal(selectedDate)}
                  className="text-xs font-bold text-orange-600 hover:text-orange-700"
                >
                  + Add Event on This Day
                </button>
              </div>
              {(eventsByDate[selectedIso] || []).length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400 dark:text-slate-500">
                  No schedules found for this day.
                </div>
              ) : (
                (eventsByDate[selectedIso] || []).map((ev) => {
                  const style = getCategoryStyle(ev.category);
                  const brokerName = getBrokerName(ev.brokerId);
                  const leadName = getLeadName(ev.leadId);
                  return (
                    <div
                      key={ev.id}
                      className={`rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${style.cardClass}`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${style.pillClass}`}>
                            {ev.category}
                          </span>
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            {formatTime12(ev.startTime)} - {formatTime12(ev.endTime)}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white mt-1">{ev.title}</div>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Agent: {brokerName || 'Unassigned'}
                          </span>
                          {leadName && (
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              Client: {leadName}
                            </span>
                          )}
                        </div>
                        {ev.notes && <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">{ev.notes}</div>}
                      </div>
                      <button
                        type="button"
                        onClick={() => openEditModal(ev)}
                        className="px-3 py-1.5 text-xs font-bold rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                      >
                        Edit
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {viewMode === 'month' && (
            <div className="p-4">
              <div className="grid grid-cols-7 gap-2 text-center text-xs font-bold text-slate-400 dark:text-slate-500 mb-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-2">
                {miniCalendarDays.map((dayObj) => {
                  const iso = toIsoDate(dayObj);
                  const dayEvents = eventsByDate[iso] || [];
                  const isCurrentMonth = dayObj.getMonth() === selectedDate.getMonth();
                  const isSelected = iso === selectedIso;

                  return (
                    <div
                      key={iso}
                      onClick={() => setSelectedDate(dayObj)}
                      className={`min-h-[96px] rounded-xl border p-2 cursor-pointer transition ${
                        isSelected
                          ? 'border-orange-500 bg-orange-50/40 dark:bg-orange-500/10'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span
                          className={`text-xs font-bold ${
                            isCurrentMonth ? 'text-slate-800 dark:text-slate-100' : 'text-slate-300 dark:text-slate-600'
                          }`}
                        >
                          {dayObj.getDate()}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openCreateModal(dayObj);
                          }}
                          className="text-[11px] font-bold text-orange-500 hover:text-orange-600"
                        >
                          +
                        </button>
                      </div>
                      <div className="space-y-1">
                        {dayEvents.slice(0, 3).map((ev) => {
                          const style = getCategoryStyle(ev.category);
                          const brokerName = getBrokerName(ev.brokerId);
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditModal(ev);
                              }}
                              className={`w-full text-left px-1.5 py-1 rounded text-[10px] font-semibold ${style.pillClass}`}
                            >
                              <div className="truncate">{formatTime12(ev.startTime)} {ev.title}</div>
                              <div className="text-[9px] opacity-80 truncate">Agent: {brokerName || 'Unassigned'}</div>
                            </button>
                          );
                        })}
                        {dayEvents.length > 3 && (
                          <div className="text-[10px] font-semibold text-slate-400">+{dayEvents.length - 3} more</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSchedule}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {editingId ? 'Edit Schedule' : 'Add New Schedule'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              >
                Close
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Title</label>
              <input
                type="text"
                required
                placeholder=""
                value={formState.title}
                onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/40"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={formState.eventDate}
                  onChange={(e) => setFormState({ ...formState, eventDate: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Start Time</label>
                <input
                  type="time"
                  required
                  value={formState.startTime}
                  onChange={(e) => setFormState({ ...formState, startTime: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">End Time</label>
                <input
                  type="time"
                  required
                  value={formState.endTime}
                  onChange={(e) => setFormState({ ...formState, endTime: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Category</label>
                <select
                  value={formState.category}
                  onChange={(e) => setFormState({ ...formState, category: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Schedule Type</label>
                <select
                  value={formState.scheduleType}
                  onChange={(e) => setFormState({ ...formState, scheduleType: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {SCHEDULE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Assigned Agent</label>
                <select
                  value={formState.brokerId}
                  onChange={(e) => setFormState({ ...formState, brokerId: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="">Unassigned</option>
                  {brokers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Linked Customer</label>
                <select
                  value={formState.leadId}
                  onChange={(e) => setFormState({ ...formState, leadId: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="">None</option>
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.clientName || l.phoneNumber}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Participants</label>
              <input
                type="text"
                placeholder=""
                value={formState.participants}
                onChange={(e) => setFormState({ ...formState, participants: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Notes</label>
              <textarea
                rows={2}
                placeholder=""
                value={formState.notes}
                onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              {editingId ? (
                <button
                  type="button"
                  onClick={() => handleDeleteSchedule(editingId)}
                  className="px-3.5 py-2 text-xs font-bold rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200"
                >
                  Delete
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-orange-500 hover:bg-orange-600 text-white shadow-sm"
                >
                  {editingId ? 'Save Changes' : 'Create Schedule'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
