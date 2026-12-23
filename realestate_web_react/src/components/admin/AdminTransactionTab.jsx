import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { apiRequest } from '../../api/apiClient';
import { formatInrPrice } from '../../utils/formatters';

const TXN_TYPES = ['TOKEN_PAYMENT', 'BOOKING_INSTALLMENT', 'BROKER_COMMISSION', 'REFUND'];
const PAYMENT_MODES = ['UPI', 'NEFT', 'RTGS', 'CHEQUE', 'CASH'];
const TXN_STATUSES = ['PENDING', 'VERIFIED', 'SETTLED', 'FAILED'];

function txnStatusClass(status) {
  if (status === 'SETTLED' || status === 'VERIFIED') {
    return 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30';
  }
  if (status === 'PENDING') {
    return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30';
  }
  return 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30';
}

export default function AdminTransactionTab({ brokers, showToast }) {
  const [transactions, setTransactions] = useState([]);
  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [formState, setFormState] = useState({
    orderId: '',
    brokerId: '',
    payerName: '',
    transactionType: 'TOKEN_PAYMENT',
    paymentMode: 'UPI',
    amountInr: '',
    status: 'VERIFIED',
    transactionDate: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const loadData = useCallback(async () => {
    try {
      const [txnData, orderData] = await Promise.all([
        apiRequest('/api/v1/admin/transactions'),
        apiRequest('/api/v1/admin/orders'),
      ]);
      setTransactions(txnData || []);
      setOrders(orderData || []);
    } catch (err) {
      showToast(err.message || 'Failed to load transactions', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredTxns = useMemo(() => {
    return transactions.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (search.trim()) {
        const hay = `${t.referenceCode} ${t.payerName} ${t.transactionType} ${t.paymentMode}`.toLowerCase();
        if (!hay.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [transactions, statusFilter, search]);

  const totalVolume = transactions.reduce((sum, t) => sum + (t.amountInr || 0), 0);
  const settledVolume = transactions
    .filter((t) => t.status === 'SETTLED' || t.status === 'VERIFIED')
    .reduce((sum, t) => sum + (t.amountInr || 0), 0);
  const pendingCount = transactions.filter((t) => t.status === 'PENDING').length;
  const commissionVolume = transactions
    .filter((t) => t.transactionType === 'BROKER_COMMISSION')
    .reduce((sum, t) => sum + (t.amountInr || 0), 0);

  async function handleCreateTransaction(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/admin/transactions', {
        method: 'POST',
        body: JSON.stringify({
          orderId: formState.orderId || null,
          brokerId: formState.brokerId || null,
          payerName: formState.payerName.trim(),
          transactionType: formState.transactionType,
          paymentMode: formState.paymentMode,
          amountInr: Number(formState.amountInr),
          status: formState.status,
          transactionDate: formState.transactionDate,
          notes: formState.notes.trim(),
        }),
      });
      showToast('Transaction recorded', 'success');
      setModalOpen(false);
      setFormState({
        orderId: '',
        brokerId: '',
        payerName: '',
        transactionType: 'TOKEN_PAYMENT',
        paymentMode: 'UPI',
        amountInr: '',
        status: 'VERIFIED',
        transactionDate: new Date().toISOString().slice(0, 10),
        notes: '',
      });
      await loadData();
    } catch (err) {
      showToast(err.message || 'Failed to record transaction', 'error');
    }
  }

  async function handleStatusChange(id, newStatus) {
    try {
      await apiRequest(`/api/v1/admin/transactions/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });
      showToast('Transaction status updated', 'success');
      await loadData();
    } catch (err) {
      showToast(err.message || 'Failed to update transaction', 'error');
    }
  }

  async function handleDeleteTransaction(id) {
    try {
      await apiRequest(`/api/v1/admin/transactions/${id}`, { method: 'DELETE' });
      showToast('Transaction deleted', 'success');
      await loadData();
    } catch (err) {
      showToast(err.message || 'Failed to delete transaction', 'error');
    }
  }

  function getBrokerName(brokerId) {
    const b = brokers.find((item) => item.id === brokerId);
    return b ? b.fullName : '-';
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">TOTAL LEDGER VOLUME</div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
            {totalVolume > 0 ? formatInrPrice(totalVolume) : '₹0'}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">VERIFIED & SETTLED</div>
          <div className="mt-2 text-2xl font-black text-emerald-600">
            {settledVolume > 0 ? formatInrPrice(settledVolume) : '₹0'}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">PENDING CLEARANCE</div>
          <div className="mt-2 text-2xl font-black text-amber-600">{pendingCount}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">BROKER COMMISSIONS</div>
          <div className="mt-2 text-2xl font-black text-orange-600">
            {commissionVolume > 0 ? formatInrPrice(commissionVolume) : '₹0'}
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              aria-label="Search transactions"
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
              {TXN_STATUSES.map((s) => (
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
            + Record Transaction
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase font-semibold text-[11px]">
              <tr>
                <th className="py-3 px-4">Ref Code</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Payer / Party</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Mode</th>
                <th className="py-3 px-4">Agent</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredTxns.length === 0 ? (
                <tr>
                  <td colSpan="9" className="py-8 text-center text-slate-400 dark:text-slate-500">
                    No transactions recorded yet.
                  </td>
                </tr>
              ) : (
                filteredTxns.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{t.referenceCode}</td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400">{t.transactionDate}</td>
                    <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">{t.payerName}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{t.transactionType}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{t.paymentMode}</td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400">{getBrokerName(t.brokerId)}</td>
                    <td className="py-3 px-4 text-right font-black text-slate-900 dark:text-white">
                      {formatInrPrice(t.amountInr)}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={t.status}
                        onChange={(e) => handleStatusChange(t.id, e.target.value)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold border ${txnStatusClass(t.status)}`}
                      >
                        {TXN_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteTransaction(t.id)}
                        className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30"
                      >
                        Delete
                      </button>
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
            onSubmit={handleCreateTransaction}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Record Payment Transaction</h3>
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
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Link Order</label>
                <select
                  value={formState.orderId}
                  onChange={(e) => {
                    const order = orders.find((o) => o.id === e.target.value);
                    setFormState({
                      ...formState,
                      orderId: e.target.value,
                      payerName: order ? order.customerName : formState.payerName,
                      brokerId: order && order.brokerId ? order.brokerId : formState.brokerId,
                    });
                  }}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="">Standalone Entry</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderNumber} - {o.customerName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Payer / Party Name</label>
                <input
                  type="text"
                  required
                  placeholder=""
                  value={formState.payerName}
                  onChange={(e) => setFormState({ ...formState, payerName: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Type</label>
                <select
                  value={formState.transactionType}
                  onChange={(e) => setFormState({ ...formState, transactionType: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {TXN_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Mode</label>
                <select
                  value={formState.paymentMode}
                  onChange={(e) => setFormState({ ...formState, paymentMode: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={formState.transactionDate}
                  onChange={(e) => setFormState({ ...formState, transactionDate: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Amount INR</label>
                <input
                  type="number"
                  required
                  placeholder=""
                  value={formState.amountInr}
                  onChange={(e) => setFormState({ ...formState, amountInr: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Agent</label>
                <select
                  value={formState.brokerId}
                  onChange={(e) => setFormState({ ...formState, brokerId: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="">None</option>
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
                Save Transaction
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
