import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { apiRequest } from '../../api/apiClient';
import { formatInrPrice } from '../../utils/formatters';

const ORDER_STATUSES = ['TOKEN_LOCKED', 'AGREEMENT_PENDING', 'BOOKED', 'CANCELLED'];

function statusBadgeClass(status) {
  if (status === 'BOOKED') return 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30';
  if (status === 'TOKEN_LOCKED') return 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/30';
  if (status === 'AGREEMENT_PENDING') return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30';
  return 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30';
}

export default function AdminOrderTab({ brokers, leads, inventory, showToast, onOpenTransactions }) {
  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [paymentOrder, setPaymentOrder] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    transactionType: 'TOKEN_PAYMENT',
    paymentMode: 'UPI',
    amountInr: '',
    status: 'VERIFIED',
    transactionDate: new Date().toISOString().slice(0, 10),
    notes: '',
  });
  const [formState, setFormState] = useState({
    leadId: '',
    unitId: '',
    brokerId: '',
    customerName: '',
    propertyLabel: '',
    dealAmountInr: '',
    tokenAmountInr: '',
    status: 'TOKEN_LOCKED',
    notes: '',
  });

  const loadOrders = useCallback(async () => {
    try {
      const data = await apiRequest('/api/v1/admin/orders');
      setOrders(data || []);
    } catch (err) {
      showToast(err.message || 'Failed to load orders', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (search.trim()) {
        const hay = `${o.orderNumber} ${o.customerName} ${o.propertyLabel}`.toLowerCase();
        if (!hay.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [orders, statusFilter, search]);

  const totalDealValue = orders.reduce((sum, o) => sum + (o.dealAmountInr || 0), 0);
  const tokenLockedCount = orders.filter((o) => o.status === 'TOKEN_LOCKED').length;
  const bookedCount = orders.filter((o) => o.status === 'BOOKED').length;

  function handleSelectLead(leadId) {
    const found = leads.find((l) => l.id === leadId);
    setFormState((prev) => ({
      ...prev,
      leadId,
      customerName: found ? found.clientName || found.phoneNumber : prev.customerName,
      brokerId: found && found.brokerId ? found.brokerId : prev.brokerId,
    }));
  }

  function handleSelectUnit(unitId) {
    const found = inventory.find((u) => u.id === unitId);
    setFormState((prev) => ({
      ...prev,
      unitId,
      propertyLabel: found ? `${found.projectName} - ${found.unitNumber}` : prev.propertyLabel,
      dealAmountInr: found && found.askingPriceInr ? String(found.askingPriceInr) : prev.dealAmountInr,
    }));
  }

  async function handleCreateOrder(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/admin/orders', {
        method: 'POST',
        body: JSON.stringify({
          leadId: formState.leadId || null,
          unitId: formState.unitId || null,
          brokerId: formState.brokerId || null,
          customerName: formState.customerName.trim(),
          propertyLabel: formState.propertyLabel.trim(),
          dealAmountInr: Number(formState.dealAmountInr),
          tokenAmountInr: Number(formState.tokenAmountInr),
          status: formState.status,
          notes: formState.notes.trim(),
        }),
      });
      showToast('Order created', 'success');
      setModalOpen(false);
      setFormState({
        leadId: '',
        unitId: '',
        brokerId: '',
        customerName: '',
        propertyLabel: '',
        dealAmountInr: '',
        tokenAmountInr: '',
        status: 'TOKEN_LOCKED',
        notes: '',
      });
      await loadOrders();
    } catch (err) {
      showToast(err.message || 'Failed to create order', 'error');
    }
  }

  async function handleStatusChange(orderId, newStatus) {
    try {
      await apiRequest(`/api/v1/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });
      showToast('Order status updated', 'success');
      await loadOrders();
    } catch (err) {
      showToast(err.message || 'Failed to update status', 'error');
    }
  }

  async function handleDeleteOrder(orderId) {
    try {
      await apiRequest(`/api/v1/admin/orders/${orderId}`, { method: 'DELETE' });
      showToast('Order removed', 'success');
      await loadOrders();
    } catch (err) {
      showToast(err.message || 'Failed to delete order', 'error');
    }
  }

  function openPaymentModal(order) {
    setPaymentOrder(order);
    setPaymentForm({
      transactionType: 'TOKEN_PAYMENT',
      paymentMode: 'UPI',
      amountInr: order.tokenAmountInr > 0 ? String(order.tokenAmountInr) : '',
      status: 'VERIFIED',
      transactionDate: new Date().toISOString().slice(0, 10),
      notes: `Payment for ${order.orderNumber}`,
    });
  }

  async function handleRecordPayment(e) {
    e.preventDefault();
    if (!paymentOrder) return;
    try {
      await apiRequest('/api/v1/admin/transactions', {
        method: 'POST',
        body: JSON.stringify({
          orderId: paymentOrder.id,
          brokerId: paymentOrder.brokerId || null,
          payerName: paymentOrder.customerName,
          transactionType: paymentForm.transactionType,
          paymentMode: paymentForm.paymentMode,
          amountInr: Number(paymentForm.amountInr),
          status: paymentForm.status,
          transactionDate: paymentForm.transactionDate,
          notes: paymentForm.notes.trim(),
        }),
      });
      setPaymentOrder(null);
      showToast('Payment recorded in Transaction ledger', 'success');
      if (onOpenTransactions) {
        onOpenTransactions();
      }
    } catch (err) {
      showToast(err.message || 'Failed to record payment', 'error');
    }
  }

  function getBrokerName(brokerId) {
    const b = brokers.find((item) => item.id === brokerId);
    return b ? b.fullName : 'Unassigned';
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">TOTAL ORDERS</div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{orders.length}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">TOTAL DEAL VALUE</div>
          <div className="mt-2 text-2xl font-black text-orange-600">
            {totalDealValue > 0 ? formatInrPrice(totalDealValue) : '₹0'}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">TOKEN LOCKED</div>
          <div className="mt-2 text-2xl font-black text-amber-600">{tokenLockedCount}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">CONFIRMED BOOKINGS</div>
          <div className="mt-2 text-2xl font-black text-emerald-600">{bookedCount}</div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              aria-label="Search orders"
              placeholder=""
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">All Statuses</option>
              {ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-4 py-2 text-xs font-bold rounded-xl bg-orange-500 hover:bg-orange-600 text-white shadow-sm transition"
          >
            + Create Order
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase font-semibold text-[11px]">
              <tr>
                <th className="py-3 px-4">Order ID</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Property</th>
                <th className="py-3 px-4">Agent</th>
                <th className="py-3 px-4 text-right">Deal Value</th>
                <th className="py-3 px-4 text-right">Token</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-8 text-center text-slate-400 dark:text-slate-500">
                    No booking orders recorded yet.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{o.orderNumber}</td>
                    <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">{o.customerName}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{o.propertyLabel}</td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400">{getBrokerName(o.brokerId)}</td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900 dark:text-white">
                      {formatInrPrice(o.dealAmountInr)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-orange-600">
                      {formatInrPrice(o.tokenAmountInr)}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={o.status}
                        onChange={(e) => handleStatusChange(o.id, e.target.value)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold border ${statusBadgeClass(o.status)}`}
                      >
                        {ORDER_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openPaymentModal(o)}
                          className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                        >
                          Record Payment
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOrder(o.id)}
                          className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateOrder}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Create Booking Order</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Link Customer</label>
                <select
                  value={formState.leadId}
                  onChange={(e) => handleSelectLead(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="">Manual Entry</option>
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.clientName || l.phoneNumber}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Link Property</label>
                <select
                  value={formState.unitId}
                  onChange={(e) => handleSelectUnit(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="">Manual Entry</option>
                  {inventory.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.projectName} - {u.unitNumber}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Customer Name</label>
                <input
                  type="text"
                  required
                  placeholder=""
                  value={formState.customerName}
                  onChange={(e) => setFormState({ ...formState, customerName: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Property Label</label>
                <input
                  type="text"
                  required
                  placeholder=""
                  value={formState.propertyLabel}
                  onChange={(e) => setFormState({ ...formState, propertyLabel: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Deal Amount</label>
                <input
                  type="number"
                  required
                  placeholder=""
                  value={formState.dealAmountInr}
                  onChange={(e) => setFormState({ ...formState, dealAmountInr: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Token Amount</label>
                <input
                  type="number"
                  required
                  placeholder=""
                  value={formState.tokenAmountInr}
                  onChange={(e) => setFormState({ ...formState, tokenAmountInr: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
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

            <div className="flex justify-end gap-2 pt-2">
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
                Save Order
              </button>
            </div>
          </form>
        </div>
      )}

      {paymentOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleRecordPayment}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Record Payment</h3>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {paymentOrder.orderNumber} • {paymentOrder.customerName}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPaymentOrder(null)}
                className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Type</label>
                <select
                  value={paymentForm.transactionType}
                  onChange={(e) => setPaymentForm({ ...paymentForm, transactionType: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="TOKEN_PAYMENT">TOKEN_PAYMENT</option>
                  <option value="BOOKING_INSTALLMENT">BOOKING_INSTALLMENT</option>
                  <option value="BROKER_COMMISSION">BROKER_COMMISSION</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Mode</label>
                <select
                  value={paymentForm.paymentMode}
                  onChange={(e) => setPaymentForm({ ...paymentForm, paymentMode: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="UPI">UPI</option>
                  <option value="NEFT">NEFT</option>
                  <option value="RTGS">RTGS</option>
                  <option value="CHEQUE">CHEQUE</option>
                  <option value="CASH">CASH</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Amount INR</label>
                <input
                  type="number"
                  required
                  placeholder=""
                  value={paymentForm.amountInr}
                  onChange={(e) => setPaymentForm({ ...paymentForm, amountInr: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={paymentForm.transactionDate}
                  onChange={(e) => setPaymentForm({ ...paymentForm, transactionDate: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Notes</label>
              <input
                type="text"
                placeholder=""
                value={paymentForm.notes}
                onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPaymentOrder(null)}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
              >
                Proceed to Transaction
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
