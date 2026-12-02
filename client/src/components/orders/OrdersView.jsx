import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { 
  Search, 
  Printer, 
  Ban, 
  Calendar, 
  Clock, 
  CheckCircle, 
  XCircle, 
  RefreshCw,
  Banknote,
  Smartphone
} from 'lucide-react';
import ReceiptModal from '../pos/ReceiptModal';
import ManagerPinModal from '../pos/ManagerPinModal';

export default function OrdersView() {
  const { authFetch, settings, hasPermission, user } = useAuth();
  const currency = settings.currency_symbol || 'Rs.';

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));

  // Modals
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [orderToVoid, setOrderToVoid] = useState(null);

  useEffect(() => {
    fetchOrders();
  }, [selectedDate]);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      const url = `/api/orders?date=${selectedDate}&search=${search}`;
      const res = await authFetch(url);
      if (res.ok) {
        const data = await res.json();
        setOrders(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleViewReceipt = async (orderId) => {
    try {
      const res = await authFetch(`/api/orders/${orderId}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedOrder(data);
        setIsReceiptOpen(true);
      }
    } catch (err) {
      alert('Failed to load order receipt');
    }
  };

  const handleInitiateVoid = (order) => {
    if (order.status === 'voided') {
      alert('This order is already voided');
      return;
    }
    const hasPerm = user?.role === 'admin' || hasPermission('allow_void_order');
    if (hasPerm) {
      promptVoidReason(order, null);
    } else {
      setOrderToVoid(order);
      setIsPinModalOpen(true);
    }
  };

  const promptVoidReason = async (order, managerPin) => {
    const reason = prompt(`Enter reason for voiding Order ${order.order_number}:`, 'Customer cancelled / mistake');
    if (!reason) return;

    try {
      const res = await authFetch(`/api/orders/${order.id}/void`, {
        method: 'POST',
        body: JSON.stringify({ reason, manager_pin: managerPin })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to void order');

      alert(data.message || 'Order has been voided');
      fetchOrders();
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleManagerPinApproved = (code) => {
    if (orderToVoid) {
      promptVoidReason(orderToVoid, code);
      setOrderToVoid(null);
    }
  };

  return (
    <div className="p-4 max-w-7xl mx-auto space-y-4">
      {/* Top Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-[280px]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchOrders()}
              placeholder="Search by Order # or Table..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-xs">
            <Calendar className="w-4 h-4 text-slate-500" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent font-semibold text-slate-700 outline-none cursor-pointer"
            />
          </div>

          <button
            onClick={fetchOrders}
            className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-slate-700 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div className="text-xs text-slate-500 font-medium">
          Showing <strong>{orders.length}</strong> orders for {selectedDate}
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400">Loading orders...</div>
        ) : orders.length === 0 ? (
          <div className="p-12 text-center text-slate-400">No orders found for the selected date.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Order #</th>
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Cashier</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Payment Method</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {orders.map((o) => {
                  const isVoid = o.status === 'voided';
                  const timeStr = new Date(o.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

                  return (
                    <tr key={o.id} className={isVoid ? 'bg-red-50/50 text-slate-400' : 'hover:bg-slate-50'}>
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        {o.order_number}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{timeStr}</td>
                      <td className="py-3 px-4 text-slate-700">{o.cashier_name}</td>
                      <td className="py-3 px-4 capitalize">
                        {o.order_type} {o.table_number ? `(${o.table_number})` : ''}
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-slate-700 font-semibold">{o.payment_summary}</span>
                        {o.transfer_refs && (
                          <div className="text-[10px] text-blue-600">Ref: {o.transfer_refs}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-black text-slate-900">
                        {currency} {parseFloat(o.total_amount).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {isVoid ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700">
                            <XCircle className="w-3 h-3" /> Voided
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                            <CheckCircle className="w-3 h-3" /> Completed
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <button
                          onClick={() => handleViewReceipt(o.id)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          title="View Receipt"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Receipt</span>
                        </button>

                        {!isVoid && (
                          <button
                            onClick={() => handleInitiateVoid(o)}
                            className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            title="Void Order"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Void</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Digital Receipt Modal */}
      <ReceiptModal
        isOpen={isReceiptOpen}
        onClose={() => setIsReceiptOpen(false)}
        order={selectedOrder}
      />

      {/* Manager PIN authorization modal for voiding */}
      <ManagerPinModal
        isOpen={isPinModalOpen}
        onClose={() => { setIsPinModalOpen(false); setOrderToVoid(null); }}
        onSuccess={handleManagerPinApproved}
        title="Manager Authorization to Void Bill"
        description="Voiding a completed bill requires Manager/Admin PIN verification to prevent revenue leakage."
        requiredPermission="allow_void_order"
      />
    </div>
  );
}
