import React, { useState } from 'react';
import { apiRequest, uploadPropertyImages } from '../../api/apiClient';

function parsePriceToInr(str) {
  if (!str) return 0;
  const cleaned = String(str).replace(/,/g, '').trim();
  const num = parseFloat(cleaned.replace(/[^0-9.]/g, '')) || 0;
  const lower = cleaned.toLowerCase();
  if (lower.includes('cr')) return Math.round(num * 10000000);
  if (lower.includes('l')) return Math.round(num * 100000);
  return Math.round(num);
}

function parseAreaSqft(str) {
  const num = parseFloat(String(str || '').replace(/[^0-9.]/g, '')) || 1200;
  return num > 0 ? num : 1200;
}

export default function BrokerInventoryTab({
  inventory,
  setInventory,
  leads,
  currentUserId,
  onRefreshInventory,
  showToast,
}) {
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [matchUnit, setMatchUnit] = useState(null);

  const [project, setProject] = useState('');
  const [unit, setUnit] = useState('');
  const [location, setLocation] = useState('');
  const [type, setType] = useState('3BHK');
  const [area, setArea] = useState('');
  const [price, setPrice] = useState('');
  const [status, setStatus] = useState('AVAILABLE');
  const [imageUrls, setImageUrls] = useState([]);
  const [uploadingImages, setUploadingImages] = useState(false);

  const filtered = inventory.filter((u) => {
    const matchType = typeFilter === 'ALL' || u.type === typeFilter;
    const matchStatus = statusFilter === 'ALL' || u.status === statusFilter;
    return matchType && matchStatus;
  });

  function openCreateModal() {
    setEditingId(null);
    setProject('');
    setUnit('');
    setLocation('');
    setType('3BHK');
    setArea('');
    setPrice('');
    setStatus('AVAILABLE');
    setImageUrls([]);
    setShowModal(true);
  }

  function openEditModal(u) {
    setEditingId(u.id);
    setProject(u.project || '');
    setUnit(u.unit || '');
    setLocation(u.location || '');
    setType(u.type || '3BHK');
    setArea(u.superAreaSqft ? String(u.superAreaSqft) : u.area || '');
    setPrice(u.askingPriceInr ? String(u.askingPriceInr) : u.price || '');
    setStatus(u.status || 'AVAILABLE');
    setImageUrls(Array.isArray(u.imageUrls) ? u.imageUrls : []);
    setShowModal(true);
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

  async function handleSaveUnit(e) {
    e.preventDefault();
    const payload = {
      projectName: project.trim(),
      unitNumber: unit.trim(),
      location: location.trim(),
      unitType: type,
      superAreaSqft: parseAreaSqft(area),
      askingPriceInr: parsePriceToInr(price),
      status,
      imageUrlsJson: JSON.stringify(imageUrls),
    };

    try {
      if (editingId && !String(editingId).startsWith('unit-')) {
        await apiRequest(`/api/v1/broker/inventory/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        showToast('Property unit updated in database', 'success');
      } else {
        await apiRequest('/api/v1/broker/inventory', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Property unit saved to database', 'success');
      }
      setShowModal(false);
      if (onRefreshInventory) {
        await onRefreshInventory();
      }
    } catch (err) {
      showToast(err.message || 'Failed to save unit', 'error');
    }
  }

  async function handleDeleteUnit(id) {
    if (String(id).startsWith('unit-')) {
      setInventory((prev) => prev.filter((u) => u.id !== id));
      return;
    }
    try {
      await apiRequest(`/api/v1/broker/inventory/${id}`, { method: 'DELETE' });
      showToast('Property unit deleted', 'info');
      if (onRefreshInventory) {
        await onRefreshInventory();
      }
    } catch (err) {
      showToast(err.message || 'Failed to delete unit', 'error');
    }
  }

  async function copyStoryLink(u) {
    try {
      const brokerParam = currentUserId || u.brokerId || u.id;
      const res = await apiRequest(`/api/v1/stories/generate?unitId=${u.id}&brokerId=${brokerParam}`, {
        method: 'POST',
      });
      const storyUrl = res?.shortCode ? `${window.location.origin}/s/${res.shortCode}` : `${window.location.origin}/s/${u.id}`;
      await navigator.clipboard.writeText(storyUrl);
      showToast('Story link copied to clipboard', 'success');
    } catch (err) {
      const fallbackUrl = `${window.location.origin}/s/${u.id}`;
      navigator.clipboard.writeText(fallbackUrl);
      showToast(err.message || 'Story link copied', 'info');
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wide">Available Units & Story Generator</h3>
          <div className="flex flex-wrap items-center gap-2">
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="text-xs px-3 py-1.5 rounded-lg border border-slate-300">
              <option value="ALL">All Types</option>
              <option value="2BHK">2BHK</option>
              <option value="3BHK">3BHK</option>
              <option value="4BHK">4BHK</option>
              <option value="Villa">Villa</option>
              <option value="PLOT">Plot</option>
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="text-xs px-3 py-1.5 rounded-lg border border-slate-300">
              <option value="ALL">All Status</option>
              <option value="AVAILABLE">AVAILABLE</option>
              <option value="UNDER_TOKEN">UNDER_TOKEN</option>
              <option value="SOLD">SOLD</option>
            </select>
            <button onClick={openCreateModal} className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs">
              Add Unit
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
          {filtered.length === 0 ? (
            <div className="col-span-full py-10 text-center text-xs text-slate-400">
              No inventory units yet. Click Add Unit to create one.
            </div>
          ) : (
            filtered.map((u) => (
              <div key={u.id} className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between bg-slate-50/40">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800">{u.type}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">{u.status}</span>
                  </div>
                  <h4 className="font-bold text-sm text-slate-900 mt-2">{u.project}</h4>
                  <p className="text-xs text-slate-500">{u.unit} • {u.location}</p>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="font-black text-blue-950">{u.price}</span>
                    <span className="text-slate-600">{u.area}</span>
                  </div>
                  {Array.isArray(u.imageUrls) && u.imageUrls.length > 0 && (
                    <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
                      {u.imageUrls.map((imgUrl, idx) => (
                        <img
                          key={imgUrl + idx}
                          src={imgUrl}
                          alt={u.project}
                          className="w-16 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                      ))}
                    </div>
                  )}
                </div>
                <div className="mt-4 pt-3 border-t border-slate-200 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between gap-1.5">
                    <button onClick={() => setMatchUnit(u)} className="px-2.5 py-1 rounded bg-amber-100 text-amber-900 font-bold">
                      Match Leads
                    </button>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(`${u.project} - ${u.unit} ${u.type} at ${u.price} in ${u.location}`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold"
                    >
                      WhatsApp Pitch
                    </a>
                  </div>
                  <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-100">
                    <button onClick={() => copyStoryLink(u)} className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold">
                      Story Link
                    </button>
                    <div className="flex gap-1">
                      <button onClick={() => openEditModal(u)} className="px-2 py-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-800 font-semibold">
                        Edit
                      </button>
                      <button onClick={() => handleDeleteUnit(u.id)} className="px-2 py-1 rounded bg-red-50 hover:bg-red-100 text-red-700 font-semibold">
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Add / Edit Unit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-extrabold text-base text-slate-900">{editingId ? 'Edit Property Unit' : 'Add New Property Unit'}</h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 text-2xl font-bold">&times;</button>
            </div>
            <form onSubmit={handleSaveUnit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Project Name *</label>
                  <input type="text" required placeholder="" value={project} onChange={(e) => setProject(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Unit / Flat No. *</label>
                  <input type="text" required placeholder="" value={unit} onChange={(e) => setUnit(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Location *</label>
                  <input type="text" required placeholder="" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Unit Type</label>
                  <select value={type} onChange={(e) => setType(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300">
                    <option value="2BHK">2BHK</option>
                    <option value="3BHK">3BHK</option>
                    <option value="4BHK">4BHK</option>
                    <option value="Villa">Villa</option>
                    <option value="PLOT">Plot</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Area *</label>
                  <input type="text" required placeholder="" value={area} onChange={(e) => setArea(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Price *</label>
                  <input type="text" required placeholder="" value={price} onChange={(e) => setPrice(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300">
                    <option value="AVAILABLE">AVAILABLE</option>
                    <option value="UNDER_TOKEN">UNDER_TOKEN</option>
                    <option value="SOLD">SOLD</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Property Photos</label>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
                />
                {uploadingImages && <div className="text-[11px] text-emerald-600 mt-1">Uploading photos...</div>}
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
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg bg-slate-100 font-semibold">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-bold">Save Unit</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Match Buyers Modal */}
      {matchUnit && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">Matching Pipeline Buyers</h3>
                <p className="text-[11px] text-slate-500">{matchUnit.project} • {matchUnit.price}</p>
              </div>
              <button onClick={() => setMatchUnit(null)} className="text-slate-400 text-2xl font-bold">&times;</button>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {leads.length === 0 ? (
                <p className="text-slate-400 text-center py-4">No active buyer leads in pipeline yet.</p>
              ) : (
                leads.map((l) => (
                  <div key={l.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900">{l.name}</div>
                      <div className="text-[11px] text-slate-500">{l.budget} • {l.type} • {l.location}</div>
                    </div>
                    <a
                      href={`https://wa.me/${(l.phone || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Hi ${l.name}, check out ${matchUnit.project} at ${matchUnit.price}`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1 rounded bg-emerald-600 text-white font-bold"
                    >
                      Send
                    </a>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
