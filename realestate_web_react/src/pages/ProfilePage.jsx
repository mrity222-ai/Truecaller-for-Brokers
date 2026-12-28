import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/apiClient';
import { useAuth } from '../context/AuthContext';

export default function ProfilePage() {
  const { user, logout, updateUserSession, showToast } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [reraNumber, setReraNumber] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isCloudActive, setIsCloudActive] = useState(true);
  const [cloudAiEnabled, setCloudAiEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadProfile();
  }, []);

  async function loadProfile() {
    try {
      const p = await apiRequest('/api/v1/profile');
      setProfile(p);
      setFullName(p.fullName || '');
      setCompanyName(p.companyName || '');
      setReraNumber(p.reraRegistrationNumber || '');
      setIsCloudActive(!p.localOnlyMode);
      if (p.role === 'ADMIN') {
        try {
          const ai = await apiRequest('/api/v1/admin/ai/settings');
          if (typeof ai?.cloudSummaryEnabled === 'boolean') {
            setCloudAiEnabled(ai.cloudSummaryEnabled);
          }
        } catch (_) {}
      }
    } catch (err) {
      showToast(err.message || 'Failed to load profile', 'error');
    }
  }

  async function handleCloudSyncToggle(checked) {
    setIsCloudActive(checked);
    if (!profile) return;
    try {
      const payload = {
        fullName: fullName.trim() || profile.fullName,
        localOnlyMode: !checked,
        ...(profile.role === 'ADMIN' ? { cloudSyncEnforced: checked } : {}),
      };
      await apiRequest('/api/v1/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      showToast(checked ? 'Cloud Sync Active enabled' : 'Switched to Local-Only mode', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleCloudAiToggle(checked) {
    setCloudAiEnabled(checked);
    try {
      await apiRequest('/api/v1/admin/ai/settings', {
        method: 'PUT',
        body: JSON.stringify({ cloudSummaryEnabled: checked }),
      });
      showToast(
        checked
          ? 'Cloud AI call summary (Gemini) enabled'
          : 'Cloud AI call summary turned OFF — audio will not be sent to Gemini',
        'success'
      );
    } catch (err) {
      setCloudAiEnabled(!checked);
      showToast(err.message || 'Could not update AI setting', 'error');
    }
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        fullName: fullName.trim(),
        localOnlyMode: !isCloudActive,
        ...(newPassword.trim() ? { newPassword: newPassword.trim() } : {}),
        ...(profile?.role === 'ADMIN'
          ? {
              companyName: companyName.trim(),
              reraRegistrationNumber: reraNumber.trim(),
              cloudSyncEnforced: isCloudActive,
            }
          : {}),
      };
      const updated = await apiRequest('/api/v1/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      updateUserSession({ fullName: updated.fullName, companyName: updated.companyName });
      setNewPassword('');
      setProfile(updated);
      showToast('Profile updated successfully', 'success');
    } catch (err) {
      showToast(err.message || 'Could not update profile', 'error');
    } finally {
      setSaving(false);
    }
  }

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  const initials = (profile?.fullName || user?.fullName || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50 shadow-sm">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Account & Profile Settings</h1>
          </div>
          <Link
            to={user?.role === 'ADMIN' ? '/admin' : '/user'}
            className="px-4 py-2 text-xs font-bold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 transition"
          >
            Back to Dashboard
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 flex-1 w-full space-y-6">
        {/* Identity Summary */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-blue-900 to-indigo-700 text-white font-heading font-extrabold text-xl flex items-center justify-center shadow-md ring-4 ring-blue-50">
              {initials}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">{profile?.fullName || user?.fullName}</h2>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
                  {profile?.role || user?.role}
                </span>
              </div>
              <p className="text-xs font-mono text-slate-500 mt-0.5">{profile?.phoneNumber || ''}</p>
              <p className="text-xs font-semibold text-slate-700 mt-1">
                {profile?.companyName}
                {profile?.reraRegistrationNumber ? ` • ${profile.reraRegistrationNumber}` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="px-5 py-2.5 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white shadow-sm transition self-start sm:self-center"
          >
            Logout
          </button>
        </div>

        {/* Cloud Sync Status */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">Cloud Sync Status</h3>
                <span
                  className={`px-3 py-0.5 rounded-full text-xs font-bold border ${
                    isCloudActive
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                      : 'bg-purple-100 text-purple-800 border-purple-200'
                  }`}
                >
                  {isCloudActive ? 'Cloud Sync Active' : 'Local-Only Confidential'}
                </span>
              </div>
            </div>
            <label className="inline-flex items-center gap-2.5 cursor-pointer bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-200">
              <input
                type="checkbox"
                checked={isCloudActive}
                onChange={(e) => handleCloudSyncToggle(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-900"
              />
              <span className="text-xs font-bold text-slate-800">
                {isCloudActive ? 'Cloud Sync Active' : 'Local-Only Mode'}
              </span>
            </label>
          </div>
        </div>

        {/* Cloud AI Summary Control (Admin only) */}
        {profile?.role === 'ADMIN' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">Cloud AI Call Summary (Gemini)</h3>
                  <span
                    className={`px-3 py-0.5 rounded-full text-xs font-bold border ${
                      cloudAiEnabled
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : 'bg-slate-100 text-slate-700 border-slate-300'
                    }`}
                  >
                    {cloudAiEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1.5">
                  When disabled, call audio and transcripts are never sent to Gemini. Obtain broker and client consent before keeping this enabled.
                </p>
              </div>
              <label className="inline-flex items-center gap-2.5 cursor-pointer bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-200 shrink-0">
                <input
                  type="checkbox"
                  checked={cloudAiEnabled}
                  onChange={(e) => handleCloudAiToggle(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-900"
                />
                <span className="text-xs font-bold text-slate-800">
                  {cloudAiEnabled ? 'Cloud AI ON' : 'Cloud AI OFF'}
                </span>
              </label>
            </div>
          </div>
        )}

        {/* Profile & Security Form */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <div className="border-b border-slate-100 pb-3 mb-5">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">Profile & Security Details</h3>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder=""
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Registered Mobile Number</label>
                <input
                  type="text"
                  readOnly
                  placeholder=""
                  value={profile?.phoneNumber || ''}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 font-mono"
                />
              </div>
            </div>

            {profile?.role === 'ADMIN' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">Company / Agency Name *</label>
                  <input
                    type="text"
                    required
                    placeholder=""
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">Company RERA Registration No.</label>
                  <input
                    type="text"
                    placeholder=""
                    value={reraNumber}
                    onChange={(e) => setReraNumber(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            ) : (
              <div className="pt-2 border-t border-slate-100">
                <label className="block font-semibold text-slate-700 mb-1.5">Assigned Company</label>
                <input
                  type="text"
                  readOnly
                  placeholder=""
                  value={profile?.companyName || ''}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-500"
                />
              </div>
            )}

            <div className="pt-2 border-t border-slate-100">
              <label className="block font-semibold text-slate-700 mb-1.5">New Password / PIN</label>
              <input
                type="password"
                placeholder=""
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="pt-4 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-heading font-bold text-xs shadow-sm transition"
              >
                {saving ? 'Saving...' : 'Save Profile Changes'}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
