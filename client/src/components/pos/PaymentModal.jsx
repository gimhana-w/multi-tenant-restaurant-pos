import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { 
  Banknote, 
  Smartphone, 
  Layers, 
  CheckCircle, 
  X, 
  ArrowRight,
  AlertCircle,
  Clock,
  ShieldCheck
} from 'lucide-react';

export default function PaymentModal({
  isOpen,
  onClose,
  totalAmount,
  onConfirmPayment,
  loading
}) {
  const { settings, user } = useAuth();
  const currency = settings.currency_symbol || 'Rs.';

  const [paymentMode, setPaymentMode] = useState('cash'); // 'cash', 'online', 'split', 'pay_later'
  const canPayLaterDirectly = user?.role_name === 'admin' || user?.permissions?.includes('allow_pay_later');
  const [customerName, setCustomerName] = useState('');
  const [payLaterPin, setPayLaterPin] = useState('');

  // Cash state
  const [cashReceived, setCashReceived] = useState('');

  // Online Transfer state
  const bankOptions = Array.isArray(settings.bank_transfer_options)
    ? settings.bank_transfer_options
    : [];
  const [selectedBank, setSelectedBank] = useState('');
  const [transferRef, setTransferRef] = useState('');
  const [transferVerified, setTransferVerified] = useState(true);

  // Split payment state
  const [splitCashAmount, setSplitCashAmount] = useState('');
  const [splitOnlineAmount, setSplitOnlineAmount] = useState('');
  const [splitCashReceived, setSplitCashReceived] = useState('');

  useEffect(() => {
    if (isOpen) {
      setCashReceived('');
      setPaymentMode('cash');
      setTransferRef('');
      setTransferVerified(true);
      if (bankOptions.length > 0) {
        setSelectedBank(bankOptions[0].bank);
      }
      setSplitCashAmount('');
      setSplitOnlineAmount('');
      setSplitCashReceived('');
      setCustomerName('');
      setPayLaterPin('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const total = parseFloat(totalAmount) || 0;
  const cashNum = parseFloat(cashReceived) || 0;
  const changeDue = cashNum >= total ? cashNum - total : 0;
  const cashShortage = total > cashNum ? total - cashNum : 0;

  // Split payment calculations
  const splitCash = parseFloat(splitCashAmount) || 0;
  const splitOnline = parseFloat(splitOnlineAmount) || 0;
  const splitTotal = splitCash + splitOnline;
  const splitRemaining = total - splitTotal;
  const splitCashRec = parseFloat(splitCashReceived) || 0;
  const splitChangeDue = splitCashRec >= splitCash ? splitCashRec - splitCash : 0;

  const handleQuickCash = (amount) => {
    setCashReceived(String(amount));
  };

  const handleAddCash = (increment) => {
    const current = parseFloat(cashReceived) || 0;
    setCashReceived(String(current + increment));
  };

  const handleConfirm = () => {
    if (paymentMode === 'cash') {
      if (cashNum < total) {
        alert('Cash received is less than the total bill amount!');
        return;
      }
      onConfirmPayment([
        {
          payment_method: 'cash',
          amount: total,
          cash_received: cashNum,
          change_returned: changeDue
        }
      ]);
    } else if (paymentMode === 'online') {
      if (!transferRef.trim()) {
        const proceed = confirm('No Transfer Reference Number was entered. Proceed anyway?');
        if (!proceed) return;
      }
      onConfirmPayment([
        {
          payment_method: 'online_transfer',
          amount: total,
          bank_name: selectedBank || 'Online Bank Transfer',
          transfer_ref: transferRef.trim()
        }
      ]);
    } else if (paymentMode === 'split') {
      if (Math.abs(splitTotal - total) > 0.01) {
        alert(`Split amounts must equal the total bill of ${currency} ${total.toFixed(2)}`);
        return;
      }
      if (splitCashRec < splitCash) {
        alert('Cash received for split cash portion is less than required!');
        return;
      }
      onConfirmPayment([
        {
          payment_method: 'cash',
          amount: splitCash,
          cash_received: splitCashRec,
          change_returned: splitChangeDue
        },
        {
          payment_method: 'online_transfer',
          amount: splitOnline,
          bank_name: selectedBank || 'Online Bank Transfer',
          transfer_ref: transferRef.trim()
        }
      ]);
    } else if (paymentMode === 'pay_later') {
      if (!customerName.trim()) {
        alert('Please enter the customer name for Pay Later!');
        return;
      }
      if (!canPayLaterDirectly && !payLaterPin.trim()) {
        alert('Admin/Manager PIN is required to allow Pay Later!');
        return;
      }
      onConfirmPayment([], {
        pay_later: true,
        customer_name: customerName.trim(),
        manager_pin: payLaterPin.trim() || undefined
      });
    }
  };

  const activeBankObj = bankOptions.find(b => b.bank === selectedBank) || bankOptions[0];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-lg">Order Settlement</h3>
            <p className="text-xs text-slate-400">Select payment method & record transaction</p>
          </div>
          <div className="text-right">
            <span className="text-xs text-orange-400 block font-semibold uppercase">Total Payable</span>
            <span className="text-2xl font-black text-white">
              {currency} {total.toFixed(2)}
            </span>
          </div>
        </div>

        {/* Payment Mode Selector Tabs */}
        <div className="grid grid-cols-4 bg-slate-100 p-1.5 border-b border-slate-200 gap-1">
          <button
            onClick={() => setPaymentMode('cash')}
            className={`py-2.5 px-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
              paymentMode === 'cash'
                ? 'bg-white text-emerald-700 shadow-sm border border-emerald-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Banknote className="w-4 h-4 text-emerald-600" />
            <span>Cash</span>
          </button>

          <button
            onClick={() => setPaymentMode('online')}
            className={`py-2.5 px-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
              paymentMode === 'online'
                ? 'bg-white text-blue-700 shadow-sm border border-blue-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Smartphone className="w-4 h-4 text-blue-600" />
            <span>Online / QR</span>
          </button>

          <button
            onClick={() => {
              setPaymentMode('split');
              const half = Math.round(total / 2);
              setSplitCashAmount(String(half));
              setSplitOnlineAmount(String(total - half));
              setSplitCashReceived(String(half));
            }}
            className={`py-2.5 px-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
              paymentMode === 'split'
                ? 'bg-white text-purple-700 shadow-sm border border-purple-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-4 h-4 text-purple-600" />
            <span>Split Payment</span>
          </button>

          <button
            onClick={() => setPaymentMode('pay_later')}
            className={`py-2.5 px-2 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer ${
              paymentMode === 'pay_later'
                ? 'bg-white text-amber-700 shadow-sm border border-amber-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-4 h-4 text-amber-600" />
            <span>Pay Later</span>
          </button>
        </div>

        {/* Tab Content Area */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {/* ================= MODE: CASH ================= */}
          {paymentMode === 'cash' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Cash Received from Customer
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-bold text-slate-400">
                    {currency}
                  </span>
                  <input
                    type="number"
                    autoFocus
                    value={cashReceived}
                    onChange={(e) => setCashReceived(e.target.value)}
                    placeholder="0.00"
                    className="w-full pl-12 pr-4 py-3 bg-slate-50 border-2 border-slate-300 focus:border-emerald-500 rounded-xl text-2xl font-bold text-slate-900 focus:outline-none focus:bg-white transition"
                  />
                </div>
              </div>

              {/* Quick Cash Buttons */}
              <div>
                <span className="text-xs text-slate-400 font-semibold block mb-1.5">Quick Cash Suggestions</span>
                <div className="grid grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => handleQuickCash(total)}
                    className="py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-lg text-xs border border-slate-300 transition cursor-pointer"
                  >
                    Exact ({currency}{total.toFixed(0)})
                  </button>
                  {[500, 1000, 2000, 5000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => handleQuickCash(amt)}
                      className="py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold rounded-lg text-xs border border-emerald-200 transition cursor-pointer"
                    >
                      {currency}{amt}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => handleAddCash(100)}
                    className="py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs border border-slate-300 transition cursor-pointer"
                  >
                    +100
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddCash(500)}
                    className="py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs border border-slate-300 transition cursor-pointer"
                  >
                    +500
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddCash(1000)}
                    className="py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs border border-slate-300 transition cursor-pointer"
                  >
                    +1,000
                  </button>
                </div>
              </div>

              {/* Change Calculation Box */}
              <div className="p-4 rounded-xl border bg-slate-50 flex items-center justify-between">
                <div>
                  <span className="text-xs uppercase font-bold text-slate-500 block">Change to Return</span>
                  <span className="text-xs text-slate-400">Cash Received - Total Bill</span>
                </div>
                <div className="text-right">
                  {cashNum >= total ? (
                    <span className="text-2xl font-black text-emerald-600">
                      {currency} {changeDue.toFixed(2)}
                    </span>
                  ) : (
                    <span className="text-sm font-bold text-red-500 flex items-center gap-1">
                      <AlertCircle className="w-4 h-4" />
                      Short by {currency} {cashShortage.toFixed(2)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================= MODE: ONLINE TRANSFER ================= */}
          {paymentMode === 'online' && (
            <div className="space-y-4">
              {/* Bank selector */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Receiving Bank / App
                </label>
                <select
                  value={selectedBank}
                  onChange={(e) => setSelectedBank(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 transition cursor-pointer"
                >
                  {bankOptions.map((b, idx) => (
                    <option key={idx} value={b.bank}>
                      {b.bank} ({b.account_number})
                    </option>
                  ))}
                  <option value="Direct Bank Transfer">Other Bank Transfer</option>
                </select>
              </div>

              {/* Bank Details Display Card */}
              {activeBankObj && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-blue-900 text-xs space-y-1">
                  <div className="font-bold text-sm text-blue-800">{activeBankObj.bank}</div>
                  <div className="flex justify-between">
                    <span className="text-blue-600">Account Name:</span>
                    <span className="font-semibold">{activeBankObj.account_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-blue-600">Account Number:</span>
                    <span className="font-mono font-bold text-sm">{activeBankObj.account_number}</span>
                  </div>
                  {activeBankObj.qr_note && (
                    <div className="text-[11px] text-blue-500 italic mt-1">{activeBankObj.qr_note}</div>
                  )}
                </div>
              )}

              {/* Customer Transfer Reference Number */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Customer Transfer Reference / Transaction ID
                </label>
                <input
                  type="text"
                  autoFocus
                  value={transferRef}
                  onChange={(e) => setTransferRef(e.target.value)}
                  placeholder="e.g. TXN-892341 or Bank Ref #"
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-base font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Used for end-of-day bank statement reconciliation
                </span>
              </div>

              {/* Verification Checkbox */}
              <label className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={transferVerified}
                  onChange={(e) => setTransferVerified(e.target.checked)}
                  className="w-4 h-4 text-blue-600 rounded cursor-pointer"
                />
                <span className="text-xs font-medium text-slate-700">
                  I have verified the payment confirmation on bank SMS / customer app screen
                </span>
              </label>
            </div>
          )}

          {/* ================= MODE: SPLIT ================= */}
          {paymentMode === 'split' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {/* Cash Portion */}
                <div className="p-3 border border-slate-200 rounded-xl bg-slate-50 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 uppercase">
                    <Banknote className="w-4 h-4" />
                    <span>Cash Portion</span>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500 block">Amount to Pay in Cash</label>
                    <input
                      type="number"
                      value={splitCashAmount}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSplitCashAmount(val);
                        const c = parseFloat(val) || 0;
                        setSplitOnlineAmount(String(Math.max(0, total - c)));
                      }}
                      className="w-full p-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500 block">Cash Received</label>
                    <input
                      type="number"
                      value={splitCashReceived}
                      onChange={(e) => setSplitCashReceived(e.target.value)}
                      placeholder="0.00"
                      className="w-full p-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-900"
                    />
                  </div>
                  {splitCashRec >= splitCash && (
                    <div className="text-[11px] text-emerald-600 font-semibold">
                      Change: {currency} {splitChangeDue.toFixed(2)}
                    </div>
                  )}
                </div>

                {/* Online Portion */}
                <div className="p-3 border border-slate-200 rounded-xl bg-slate-50 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-blue-700 uppercase">
                    <Smartphone className="w-4 h-4" />
                    <span>Online Portion</span>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500 block">Amount Online</label>
                    <input
                      type="number"
                      value={splitOnlineAmount}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSplitOnlineAmount(val);
                        const o = parseFloat(val) || 0;
                        setSplitCashAmount(String(Math.max(0, total - o)));
                      }}
                      className="w-full p-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500 block">Transfer Ref #</label>
                    <input
                      type="text"
                      value={transferRef}
                      onChange={(e) => setTransferRef(e.target.value)}
                      placeholder="TXN Ref"
                      className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Balance status */}
              <div className="text-center text-xs">
                {Math.abs(splitRemaining) < 0.01 ? (
                  <span className="text-emerald-600 font-bold flex items-center justify-center gap-1">
                    <CheckCircle className="w-4 h-4" /> Exact Split balanced: {currency} {total.toFixed(2)}
                  </span>
                ) : (
                  <span className="text-amber-600 font-bold">
                    Split Unbalanced: Remaining {currency} {splitRemaining.toFixed(2)}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* ================= MODE: PAY LATER ================= */}
          {paymentMode === 'pay_later' && (
            <div className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
                <Clock className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="text-xs text-amber-900">
                  <div className="font-bold">Record as Unpaid Due (Pay Later)</div>
                  <p className="text-amber-700 mt-0.5">
                    This bill of <span className="font-bold">{currency} {total.toFixed(2)}</span> will be saved to the Admin Due Payments window so it can be settled on a later day.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  autoFocus
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Enter customer full name or phone..."
                  className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-300 focus:border-amber-500 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:bg-white transition"
                />
              </div>

              {!canPayLaterDirectly && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                    <ShieldCheck className="w-4 h-4 text-orange-600" />
                    <span>Admin / Manager Approval Required</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Ask an Admin or Manager to enter their 4-digit PIN to allow Pay Later (or enable "Allow Pay Later" in Access Control).
                  </p>
                  <input
                    type="password"
                    value={payLaterPin}
                    onChange={(e) => setPayLaterPin(e.target.value)}
                    placeholder="Enter Admin / Manager PIN"
                    maxLength={8}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold tracking-widest text-center focus:outline-none focus:border-orange-500"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-slate-600 hover:bg-slate-200 rounded-xl font-semibold text-sm transition cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={
              loading ||
              (paymentMode === 'cash' && cashNum < total) ||
              (paymentMode === 'split' && (Math.abs(splitTotal - total) > 0.01 || splitCashRec < splitCash)) ||
              (paymentMode === 'pay_later' && (!customerName.trim() || (!canPayLaterDirectly && !payLaterPin.trim())))
            }
            onClick={handleConfirm}
            className="flex-1 py-3 px-6 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? (
              'Processing...'
            ) : (
              <>
                <span>Complete Sale & View Receipt</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
