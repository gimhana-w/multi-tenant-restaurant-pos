import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { Printer, Check, X, Share2, PlusCircle } from 'lucide-react';

export default function ReceiptModal({ isOpen, onClose, order, onNewOrder }) {
  const { settings } = useAuth();
  const currency = settings.currency_symbol || 'Rs.';

  if (!isOpen || !order) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleDone = () => {
    onClose();
    if (onNewOrder) onNewOrder();
  };

  const createdDate = order.created_at ? new Date(order.created_at).toLocaleString() : new Date().toLocaleString();

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 flex flex-col max-h-[95vh]">
        {/* Modal Top Action Bar */}
        <div className="p-3 bg-slate-900 text-white flex items-center justify-between no-print">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
            <Check className="w-4 h-4" />
            <span>Sale Completed Successfully</span>
          </div>
          <button onClick={handleDone} className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Printable Receipt Paper Container */}
        <div className="p-6 overflow-y-auto flex-1 bg-slate-100 flex justify-center">
          <div 
            id="printable-receipt"
            className="w-full max-w-[340px] bg-white p-5 rounded-lg shadow-sm border border-slate-200 font-mono text-xs text-slate-900 leading-relaxed"
          >
            {/* Header */}
            <div className="text-center pb-3 border-b border-dashed border-slate-300">
              <h2 className="font-bold text-base uppercase tracking-wider text-slate-900">
                {settings.restaurant_name || 'Restaurant Name'}
              </h2>
              <p className="text-[11px] text-slate-600 mt-0.5">{settings.restaurant_address}</p>
              <p className="text-[11px] text-slate-600">Tel: {settings.restaurant_phone}</p>
            </div>

            {/* Meta */}
            <div className="py-2.5 border-b border-dashed border-slate-300 space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Order:</span>
                <span className="font-bold">{order.order_number}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date/Time:</span>
                <span>{createdDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Cashier:</span>
                <span>{order.cashier_name || 'Counter'}</span>
              </div>
              {order.table_number && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Table:</span>
                  <span className="font-bold">{order.table_number}</span>
                </div>
              )}
            </div>

            {/* Items Table */}
            <div className="py-2.5 border-b border-dashed border-slate-300">
              <div className="flex justify-between font-bold text-[11px] pb-1 border-b border-slate-200">
                <span className="w-1/2">Item</span>
                <span className="w-1/6 text-center">Qty</span>
                <span className="w-1/3 text-right">Amount</span>
              </div>
              <div className="divide-y divide-slate-100 py-1">
                {(order.items || []).map((item, idx) => (
                  <div key={idx} className="py-1">
                    <div className="flex justify-between">
                      <span className="w-1/2 font-medium truncate">{item.product_name}</span>
                      <span className="w-1/6 text-center text-slate-600">x{item.quantity}</span>
                      <span className="w-1/3 text-right font-semibold">
                        {currency} {parseFloat(item.total_price).toFixed(2)}
                      </span>
                    </div>
                    {item.notes && (
                      <div className="text-[10px] text-slate-500 italic pl-1">
                        * {item.notes}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Totals */}
            <div className="py-2.5 border-b border-dashed border-slate-300 space-y-1 text-[11px]">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{currency} {parseFloat(order.subtotal).toFixed(2)}</span>
              </div>
              {parseFloat(order.discount_amount) > 0 && (
                <div className="flex justify-between text-red-600">
                  <span>Discount {order.discount_reason ? `(${order.discount_reason})` : ''}</span>
                  <span>- {currency} {parseFloat(order.discount_amount).toFixed(2)}</span>
                </div>
              )}
              {parseFloat(order.tax_amount) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Tax</span>
                  <span>{currency} {parseFloat(order.tax_amount).toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-black pt-1 border-t border-slate-300 text-slate-900">
                <span>TOTAL</span>
                <span>{currency} {parseFloat(order.total_amount).toFixed(2)}</span>
              </div>
            </div>

            {/* Payment Details */}
            <div className="py-2.5 border-b border-dashed border-slate-300 space-y-1 text-[11px]">
              <span className="font-bold uppercase text-[10px] text-slate-400 block mb-0.5">Payment Method</span>
              {(order.payments || []).map((p, idx) => (
                <div key={idx} className="space-y-0.5">
                  <div className="flex justify-between font-semibold">
                    <span className="uppercase">
                      {p.payment_method === 'cash' ? 'Cash' : `Online (${p.bank_name || 'Bank'})`}
                    </span>
                    <span>{currency} {parseFloat(p.amount).toFixed(2)}</span>
                  </div>
                  {p.payment_method === 'cash' && p.cash_received && (
                    <div className="flex justify-between text-[10px] text-slate-500">
                      <span>Cash Given: {currency} {parseFloat(p.cash_received).toFixed(2)}</span>
                      <span>Change: {currency} {parseFloat(p.change_returned || 0).toFixed(2)}</span>
                    </div>
                  )}
                  {p.payment_method === 'online_transfer' && p.transfer_ref && (
                    <div className="text-[10px] text-blue-600">
                      Ref: <span className="font-semibold">{p.transfer_ref}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Footer Greeting */}
            <div className="text-center pt-3 text-[10px] text-slate-500">
              <p className="font-semibold">Thank you for dining with us!</p>
              <p>Please come again.</p>
            </div>
          </div>
        </div>

        {/* Modal Bottom Buttons */}
        <div className="p-4 bg-white border-t border-slate-200 flex items-center justify-between gap-3 no-print">
          <button
            onClick={handlePrint}
            className="flex-1 py-2.5 px-4 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print Receipt</span>
          </button>

          <button
            onClick={handleDone}
            className="flex-1 py-2.5 px-4 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Next Order</span>
          </button>
        </div>
      </div>
    </div>
  );
}
