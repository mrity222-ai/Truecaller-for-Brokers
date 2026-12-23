import React, { useState } from 'react';
import { apiRequest } from '../../api/apiClient';

export default function AdminTeamTab({ brokers, onRefresh, showToast }) {
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [role, setRole] = useState('BROKER');
  const [pinOrPassword, setPinOrPassword] = useState('1234');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filtered = brokers.filter((b) =>
    `${b.fullName} ${b.phoneNumber} ${b.role}`.toLowerCase().includes(search.toLowerCase())
  );

  async function handleCreateBroker(e) {
    e.preventDefault();
    if (submitting) return;
    setFormError('');
    setSubmitting(true);
    try {
      await apiRequest('/api/v1/admin/brokers', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          phoneNumber: phoneNumber.trim(),
          role,
          pinOrPassword: pinOrPassword.trim(),
        }),
      });
      setShowModal(false);
      setFullName('');
      setPhoneNumber('');
      setRole('BROKER');
      setPinOrPassword('1234');
      showToast('Broker created successfully', 'success');
      await onRefresh();
    } catch (err) {
      setFormError(err.message || 'Could not create broker');
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleStatus(id, active) {
    try {
      await apiRequest(`/api/v1/admin/brokers/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ active }),
      });
      showToast(active ? 'Broker activated' : 'Broker blocked', 'info');
      onRefresh();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function resetPin(id, name) {
    const newPin = window.prompt(`Enter new Login PIN / Password for ${name}:`, '1234');
    if (!newPin || !newPin.trim()) return;
    try {
      await apiRequest(`/api/v1/admin/brokers/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ pinOrPassword: newPin.trim() }),
      });
      showToast(`Login PIN updated for ${name}`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">Team & Broker Roster Management</h2>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800">
              {brokers.length} Members
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            placeholder=""
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-blue-600"
          />
          <button
            onClick={() => {
              setFormError('');
              setShowModal(true);
            }}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition"
          >
            Add New Broker
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[11px]">
            <tr>
              <th className="py-3 px-4">Broker Name</th>
              <th className="py-3 px-4">Mobile</th>
              <th className="py-3 px-4">Role</th>
              <th className="py-3 px-4">Sync Mode</th>
              <th className="py-3 px-4 text-center">Account Status</th>
              <th className="py-3 px-4 text-right">Admin Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((b) => (
              <tr key={b.id} className="hover:bg-slate-50 transition">
                <td className="py-3 px-4 font-bold text-slate-900">{b.fullName}</td>
                <td className="py-3 px-4 font-mono text-slate-700">{b.phoneNumber}</td>
                <td className="py-3 px-4">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                      b.role === 'ADMIN'
                        ? 'bg-amber-100 text-amber-900 border-amber-300'
                        : 'bg-blue-100 text-blue-900 border-blue-200'
                    }`}
                  >
                    {b.role}
                  </span>
                </td>
                <td className="py-3 px-4">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                      b.localOnlyMode ? 'bg-slate-100 text-slate-700' : 'bg-emerald-50 text-emerald-800'
                    }`}
                  >
                    {b.localOnlyMode ? 'Local-Only' : 'Cloud Sync'}
                  </span>
                </td>
                <td className="py-3 px-4 text-center">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      b.active ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {b.active ? 'Active' : 'Blocked'}
                  </span>
                </td>
                <td className="py-3 px-4 text-right space-x-1.5">
                  <button
                    onClick={() => resetPin(b.id, b.fullName)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition"
                  >
                    Reset PIN
                  </button>
                  {b.active ? (
                    <button
                      onClick={() => toggleStatus(b.id, false)}
                      className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-semibold border border-red-200 transition"
                    >
                      Block
                    </button>
                  ) : (
                    <button
                      onClick={() => toggleStatus(b.id, true)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold border border-emerald-200 transition"
                    >
                      Activate
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">Add New Broker Account</h3>
                <p className="text-[11px] text-slate-500">Broker can sign in immediately on Web & Mobile App</p>
              </div>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 text-2xl font-bold leading-none">
                &times;
              </button>
            </div>
            {formError && (
              <div className="mb-3 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs font-medium text-red-700">
                {formError}
              </div>
            )}
            <form onSubmit={handleCreateBroker} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder=""
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Registered Mobile Number *</label>
                <input
                  type="text"
                  required
                  placeholder=""
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Role *</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  >
                    <option value="BROKER">BROKER</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Login PIN / Password *</label>
                  <input
                    type="text"
                    required
                    placeholder=""
                    value={pinOrPassword}
                    onChange={(e) => setPinOrPassword(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold shadow-sm"
                >
                  {submitting ? 'Saving...' : 'Create Broker'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
