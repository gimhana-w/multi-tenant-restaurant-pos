import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Clock, Search, CheckCircle2, X, Banknote, Smartphone, Calendar, Wallet } from 'lucide-react';

export default function DeferredPaymentsTab() {
  const { authFetch, settings } = useAuth();
  const currency = settings.currency_symbol || 'Rs.';

  const [dueOrders, setDueOrders] = useState([]);
  const [filteredTotalDue, setFilteredTotalDue] = useState(0);
  const [totalDueAllTime, setTotalDueAllTime] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const [dateFilter, setDateFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);

  // Settlement Modal state
  const [settleModalOrders, setSettleModalOrders] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [settleMethod, setSettleMethod] = useState('cash');
  const [bankName, setBankName] = useState('');
  const [transferRef, setTransferRef] = useState('');
  const [settling, setSettling] = useState(false);

  let bankOptions = [];
  try {
    bankOptions = settings.bank_transfer_options ? JSON.parse(settings.bank_transfer_options) : [];
  } catch {
    bankOptions = [];
  }

  const fetchDuePayments = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (dateFilter) params.append('date', dateFilter);
      if (searchQuery.trim()) params.append('search', searchQuery.trim());

      const res = await authFetch(`/api/payments/due?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setDueOrders(data.orders || []);
        setFilteredTotalDue(data.filtered_total_due || 0);
        setTotalDueAllTime(data.total_due_all_time || 0);
        setPendingCount(data.pending_count || 0);
        setSelectedIds([]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDuePayments();
  }, [dateFilter]);

  const toggleSelect = (id) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === dueOrders.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(dueOrders.map(o => o.id));
    }
  };

  const openSettleModal = (ordersToSettle) => {
    const total = ordersToSettle.reduce(
      (sum, o) => sum + parseFloat(o.due_amount || o.total_amount || 0),
      0
    );
    setSettleModalOrders(ordersToSettle);
    setPayAmount(total.toFixed(2));
    setSettleMethod('cash');
    setBankName(bankOptions[0]?.bank || '');
    setTransferRef('');
  };

  const handleConfirmSettle = async () => {
    if (!settleModalOrders || settleModalOrders.length === 0) return;
    const paidNum = parseFloat(payAmount);
    if (isNaN(paidNum) || paidNum <= 0) {
      alert('Please enter a valid payment amount greater than 0');
      return;
    }
    if (paidNum > modalTotal + 0.01) {
      alert(`Payment amount cannot exceed total due (${currency} ${modalTotal.toFixed(2)})`);
      return;
    }
    try {
      setSettling(true);
      const res = await authFetch('/api/payments/settle', {
        method: 'POST',
        body: JSON.stringify({
          order_ids: settleModalOrders.map(o => o.id),
          paid_amount: paidNum,
          payment_method: settleMethod,
          bank_name: settleMethod === 'online_transfer' ? bankName : null,
          transfer_ref: settleMethod === 'online_transfer' ? transferRef : null
        })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to settle due payment');
        return;
      }
      alert(data.message || 'Due payment settled successfully!');
      setSettleModalOrders(null);
      fetchDuePayments();
    } catch (err) {
      console.error(err);
      alert('Network error while settling due payment');
    } finally {
      setSettling(false);
    }
  };

  const modalTotal = (settleModalOrders || []).reduce(
    (sum, o) => sum + parseFloat(o.due_amount || o.total_amount || 0),
    0
  );
  const parsedPayAmount = parseFloat(payAmount) || 0;
  const remainingAfterPay = Math.max(0, modalTotal - parsedPayAmount);
  const isPartialPay = parsedPayAmount > 0 && remainingAfterPay > 0.01;

  const selectedOrders = dueOrders.filter(o => selectedIds.includes(o.id));
  const selectedTotal = selectedOrders.reduce(
    (sum, o) => sum + parseFloat(o.due_amount || o.total_amount || 0),
    0
  );

  return (
    <div className="space-y-4">
      {/* Total Due Payment Summary Window */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-gradient-to-br from-amber-500 to-orange-600 text-white p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-100">Total Outstanding Due</span>
            <Wallet className="w-5 h-5 text-amber-100" />
          </div>
          <div className="text-3xl font-black mt-2">
            {currency} {totalDueAllTime.toFixed(2)}
          </div>
          <div className="text-xs text-amber-100 mt-1">
            {pendingCount} unpaid Pay Later bill{pendingCount === 1 ? '' : 's'} across all days
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Filtered View Due</span>
            <Clock className="w-5 h-5 text-slate-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {currency} {filteredTotalDue.toFixed(2)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {dueOrders.length} bill{dueOrders.length === 1 ? '' : 's'} matching current filter
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Selected to Settle</span>
            <div className="text-2xl font-black text-emerald-700 mt-1">
              {currency} {selectedTotal.toFixed(2)}
            </div>
          </div>
          <button
            onClick={() => openSettleModal(selectedOrders)}
            disabled={selectedOrders.length === 0}
            className="mt-3 w-full py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Settle Selected ({selectedOrders.length})</span>
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search customer name or order #..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchDuePayments()}
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-slate-400" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
            {dateFilter && (
              <button
                onClick={() => setDateFilter('')}
                className="text-xs text-slate-500 hover:text-slate-800 px-2 py-1 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <button
            onClick={fetchDuePayments}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
          >
            Search
          </button>
        </div>
      </div>

      {/* Due Orders Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase">
              <tr>
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={dueOrders.length > 0 && selectedIds.length === dueOrders.length}
                    onChange={toggleSelectAll}
                    className="rounded border-slate-300 cursor-pointer"
                  />
                </th>
                <th className="py-3 px-4">Date & Time</th>
                <th className="py-3 px-4">Order #</th>
                <th className="py-3 px-4">Customer Name</th>
                <th className="py-3 px-4">Cashier</th>
                <th className="py-3 px-4 text-right">Due Amount</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">Loading due payments...</td>
                </tr>
              ) : dueOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No pending Pay Later dues found.
                  </td>
                </tr>
              ) : (
                dueOrders.map(order => (
                  <tr key={order.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(order.id)}
                        onChange={() => toggleSelect(order.id)}
                        className="rounded border-slate-300 cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {new Date(order.created_at).toLocaleString([], {
                        year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                      })}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{order.order_number}</td>
                    <td className="py-3 px-4 font-bold text-slate-800">{order.customer_name || 'Walk-in Customer'}</td>
                    <td className="py-3 px-4 text-slate-600">{order.cashier_name}</td>
                    <td className="py-3 px-4 text-right font-black text-orange-600">
                      {currency} {parseFloat(order.due_amount || order.total_amount).toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => openSettleModal([order])}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs cursor-pointer transition"
                      >
                        Settle Due
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Settle Due Modal */}
      {settleModalOrders && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="font-extrabold text-slate-900 text-sm">Settle Due Payment</h3>
              <button onClick={() => setSettleModalOrders(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-center">
                <div className="text-xs font-bold uppercase text-amber-800">
                  Total Due for {settleModalOrders.length} Order{settleModalOrders.length > 1 ? 's' : ''}
                </div>
                <div className="text-3xl font-black text-amber-900 mt-1">
                  {currency} {modalTotal.toFixed(2)}
                </div>
                <div className="text-xs text-amber-700 mt-1">
                  {settleModalOrders.map(o => `${o.customer_name || 'Walk-in'} (${o.order_number})`).join(', ')}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Amount Paying Now ({currency})
                  </label>
                  <button
                    type="button"
                    onClick={() => setPayAmount(modalTotal.toFixed(2))}
                    className="text-[11px] font-bold text-orange-600 hover:underline cursor-pointer"
                  >
                    Full Amount ({currency} {modalTotal.toFixed(2)})
                  </button>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={modalTotal.toFixed(2)}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3 py-2.5 border-2 border-slate-300 focus:border-emerald-500 rounded-xl text-base font-black text-slate-900 focus:outline-none"
                />
                <div className="mt-1.5 flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-semibold">Remaining Due Balance:</span>
                  <span className={`font-black ${isPartialPay ? 'text-orange-600' : 'text-emerald-600'}`}>
                    {currency} {remainingAfterPay.toFixed(2)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">Payment Method</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSettleMethod('cash')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      settleMethod === 'cash'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <Banknote className="w-4 h-4" />
                    <span>Cash</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettleMethod('online_transfer')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      settleMethod === 'online_transfer'
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>Online Transfer</span>
                  </button>
                </div>
              </div>

              {settleMethod === 'online_transfer' && (
                <div className="space-y-3 bg-blue-50/50 p-3 rounded-xl border border-blue-100">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Bank</label>
                    <select
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                    >
                      {bankOptions.length > 0 ? (
                        bankOptions.map((b, i) => (
                          <option key={i} value={b.bank}>{b.bank} ({b.account_number})</option>
                        ))
                      ) : (
                        <option value="Bank Transfer">Bank Transfer</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Transfer Reference #</label>
                    <input
                      type="text"
                      placeholder="Optional ref number"
                      value={transferRef}
                      onChange={(e) => setTransferRef(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-100 flex justify-end gap-2 bg-slate-50">
              <button
                onClick={() => setSettleModalOrders(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmSettle}
                disabled={settling || parsedPayAmount <= 0 || parsedPayAmount > modalTotal + 0.01}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {settling
                  ? 'Processing...'
                  : isPartialPay
                    ? `Update Due & Pay (${currency} ${parsedPayAmount.toFixed(2)})`
                    : `Confirm & Mark Paid (${currency} ${parsedPayAmount.toFixed(2)})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
