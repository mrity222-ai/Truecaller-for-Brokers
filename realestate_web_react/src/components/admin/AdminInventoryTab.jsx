import React, { useState } from 'react';
import { apiRequest, uploadPropertyImages } from '../../api/apiClient';
import { formatInrPrice } from '../../utils/formatters';

export default function AdminInventoryTab({ inventory, brokers, onRefresh, showToast }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showModal, setShowModal] = useState(false);

  const [projectName, setProjectName] = useState('');
  const [unitNumber, setUnitNumber] = useState('');
  const [unitType, setUnitType] = useState('3BHK');
  const [superAreaSqft, setSuperAreaSqft] = useState('1650');
  const [askingPriceInr, setAskingPriceInr] = useState('12500000');
  const [location, setLocation] = useState('');
  const [brokerId, setBrokerId] = useState('');
  const [priceLocked, setPriceLocked] = useState(false);
  const [imageUrls, setImageUrls] = useState([]);
  const [uploadingImages, setUploadingImages] = useState(false);

  const filtered = inventory.filter((u) => {
    const matchText = `${u.projectName} ${u.unitNumber} ${u.location}`.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'ALL' || u.status === statusFilter;
    return matchText && matchStatus;
  });

  async function updateUnit(id, patchPayload) {
    try {
      await apiRequest(`/api/v1/admin/inventory/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patchPayload),
      });
      showToast('Inventory updated', 'success');
      onRefresh();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleImageUpload(e) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadingImages(true);
    try {
      const urls = await uploadPropertyImages(files);
      setImageUrls((prev) => [...prev, ...urls]);
      showToast(`${urls.length} photo uploaded`, 'success');
    } catch (err) {
      showToast(err.message || 'Image upload failed', 'error');
    } finally {
      setUploadingImages(false);
    }
  }

  async function handleCreateUnit(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/admin/inventory', {
        method: 'POST',
        body: JSON.stringify({
          projectName: projectName.trim(),
          unitNumber: unitNumber.trim(),
          unitType,
          superAreaSqft: parseFloat(superAreaSqft),
          askingPriceInr: parseFloat(askingPriceInr),
          location: location.trim(),
          brokerId: brokerId || null,
          priceLocked,
          imageUrlsJson: JSON.stringify(imageUrls),
          status: 'AVAILABLE',
        }),
      });
      setShowModal(false);
      setProjectName('');
      setUnitNumber('');
      setLocation('');
      setImageUrls([]);
      showToast('Central inventory unit added', 'success');
      onRefresh();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">Company Master Inventory</h2>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
              {filtered.length} Units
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
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs px-3 py-1.5 rounded-lg border border-slate-300"
          >
            <option value="ALL">All Status</option>
            <option value="AVAILABLE">Available</option>
            <option value="BLOCKED">Blocked</option>
            <option value="SOLD">Sold</option>
          </select>
          <button
            onClick={() => setShowModal(true)}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm transition"
          >
            Add Central Unit
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[11px]">
            <tr>
              <th className="py-3 px-4">Project & Unit</th>
              <th className="py-3 px-4">Type & Area</th>
              <th className="py-3 px-4">Asking Price</th>
              <th className="py-3 px-4 text-center">Price Lock</th>
              <th className="py-3 px-4">Assigned Broker</th>
              <th className="py-3 px-4 text-right">Unit Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50 transition">
                <td className="py-3 px-4">
                  <div className="font-bold text-slate-900">
                    {u.projectName} • {u.unitNumber}
                  </div>
                  <div className="text-[11px] text-slate-500">{u.location}</div>
                </td>
                <td className="py-3 px-4">
                  <span className="font-semibold text-slate-800">{u.unitType}</span>
                  <span className="text-slate-500"> • {u.superAreaSqft} sq.ft.</span>
                </td>
                <td className="py-3 px-4 font-black text-blue-950">{formatInrPrice(u.askingPriceInr)}</td>
                <td className="py-3 px-4 text-center">
                  <button
                    onClick={() => updateUnit(u.id, { priceLocked: !u.priceLocked })}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition ${
                      u.priceLocked
                        ? 'bg-amber-100 text-amber-900 border-amber-300'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {u.priceLocked ? 'Locked' : 'Open'}
                  </button>
                </td>
                <td className="py-3 px-4">
                  <select
                    value={u.brokerId || ''}
                    onChange={(e) => updateUnit(u.id, { brokerId: e.target.value })}
                    className="text-[11px] px-2 py-1 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">Company-Wide</option>
                    {brokers.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.fullName}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-3 px-4 text-right">
                  <select
                    value={u.status}
                    onChange={(e) => updateUnit(u.id, { status: e.target.value })}
                    className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="AVAILABLE">AVAILABLE</option>
                    <option value="BLOCKED">BLOCKED</option>
                    <option value="SOLD">SOLD</option>
                  </select>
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
                <h3 className="font-extrabold text-base text-slate-900">Add Central Inventory Unit</h3>
                <p className="text-[11px] text-slate-500">Unit will sync to assigned broker or entire company</p>
              </div>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 text-2xl font-bold leading-none">
                &times;
              </button>
            </div>
            <form onSubmit={handleCreateUnit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Project Name *</label>
                  <input type="text" required placeholder="" value={projectName} onChange={(e) => setProjectName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Unit / Plot No. *</label>
                  <input type="text" required placeholder="" value={unitNumber} onChange={(e) => setUnitNumber(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Unit Type *</label>
                  <select value={unitType} onChange={(e) => setUnitType(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300">
                    <option value="2BHK">2BHK Flat</option>
                    <option value="3BHK">3BHK Flat</option>
                    <option value="4BHK">4BHK Luxury</option>
                    <option value="Villa">Villa</option>
                    <option value="Plot">Plot</option>
                    <option value="Commercial">Commercial</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Super Area *</label>
                  <input type="number" required placeholder="" value={superAreaSqft} onChange={(e) => setSuperAreaSqft(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Asking Price *</label>
                  <input type="number" required placeholder="" value={askingPriceInr} onChange={(e) => setAskingPriceInr(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Location *</label>
                  <input type="text" required placeholder="" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Assign to Broker</label>
                  <select value={brokerId} onChange={(e) => setBrokerId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300">
                    <option value="">Company-Wide</option>
                    {brokers.map((b) => (
                      <option key={b.id} value={b.id}>{b.fullName}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
                    <input type="checkbox" checked={priceLocked} onChange={(e) => setPriceLocked(e.target.checked)} className="rounded border-slate-300 text-indigo-600" />
                    <span>Lock Asking Price</span>
                  </label>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Property Photos</label>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                />
                {uploadingImages && <div className="text-[11px] text-indigo-600 mt-1">Uploading photos...</div>}
                {imageUrls.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {imageUrls.map((url, idx) => (
                      <div key={url + idx} className="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-200">
                        <img src={url} alt="Property" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setImageUrls((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-900/80 text-white text-[10px] font-bold flex items-center justify-center"
                        >
                          &times;
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-sm">Save Unit</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
