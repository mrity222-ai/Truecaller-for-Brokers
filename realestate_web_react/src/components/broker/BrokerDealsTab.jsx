import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { apiRequest } from '../../api/apiClient';
import { formatInrPrice } from '../../utils/formatters';

export default function BrokerDealsTab({ leads, user, showToast }) {
  const [orders, setOrders] = useState([]);

  const loadOrders = useCallback(async () => {
    try {
      const data = await apiRequest('/api/v1/admin/orders');
      const allOrders = data || [];
      if (user?.role === 'BROKER' && user?.userId) {
        setOrders(allOrders.filter((o) => o.brokerId === user.userId));
      } else {
        setOrders(allOrders);
      }
    } catch (err) {
      showToast(err.message || 'Failed to load deal orders', 'error');
    }
  }, [user, showToast]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const wonLeads = useMemo(() => leads.filter((l) => l.stage === 'WON'), [leads]);
  const closedVolume = wonLeads.reduce((sum, l) => sum + (l.budgetInr || 0), 0);
  const activePipelineVolume = leads
    .filter((l) => l.stage !== 'WON')
    .reduce((sum, l) => sum + (l.budgetInr || 0), 0);
  const ordersValue = orders.reduce((sum, o) => sum + (o.dealAmountInr || 0), 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">CLOSED DEALS</div>
          <div className="mt-2 text-2xl font-black text-emerald-700">{wonLeads.length}</div>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">CLOSED VOLUME</div>
          <div className="mt-2 text-2xl font-black text-slate-900">
            {closedVolume > 0 ? formatInrPrice(closedVolume) : '₹0'}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">ACTIVE PIPELINE</div>
          <div className="mt-2 text-2xl font-black text-orange-600">
            {activePipelineVolume > 0 ? formatInrPrice(activePipelineVolume) : '₹0'}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">BOOKING ORDERS</div>
          <div className="mt-2 text-2xl font-black text-blue-950">
            {orders.length} • {ordersValue > 0 ? formatInrPrice(ordersValue) : '₹0'}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <h3 className="text-sm font-extrabold text-slate-900">Won Deals</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[11px]">
              <tr>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Phone</th>
                <th className="py-3 px-4">Requirement</th>
                <th className="py-3 px-4">Location</th>
                <th className="py-3 px-4 text-right">Deal Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {wonLeads.length === 0 ? (
                <tr>
                  <td colSpan="5" className="py-8 text-center text-slate-400">
                    No closed deals yet.
                  </td>
                </tr>
              ) : (
                wonLeads.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-bold text-slate-900">{l.name}</td>
                    <td className="py-3 px-4 font-mono text-slate-500">{l.phone}</td>
                    <td className="py-3 px-4 text-slate-700">{l.type}</td>
                    <td className="py-3 px-4 text-slate-600">{l.location || '-'}</td>
                    <td className="py-3 px-4 text-right font-black text-emerald-700">{l.budget}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900">Booking Orders</h3>
          <button
            type="button"
            onClick={loadOrders}
            className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
          >
            Refresh
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[11px]">
              <tr>
                <th className="py-3 px-4">Order ID</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Property</th>
                <th className="py-3 px-4 text-right">Deal Amount</th>
                <th className="py-3 px-4 text-right">Token</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-slate-400">
                    No booking orders linked yet.
                  </td>
                </tr>
              ) : (
                orders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-bold text-slate-900">{o.orderNumber}</td>
                    <td className="py-3 px-4 font-semibold text-slate-800">{o.customerName}</td>
                    <td className="py-3 px-4 text-slate-600">{o.propertyLabel}</td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900">{formatInrPrice(o.dealAmountInr)}</td>
                    <td className="py-3 px-4 text-right font-semibold text-orange-600">{formatInrPrice(o.tokenAmountInr)}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-200">
                        {o.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
