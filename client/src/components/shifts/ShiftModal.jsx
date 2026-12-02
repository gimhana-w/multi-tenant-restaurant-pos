import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { 
  Clock, 
  X, 
  Banknote, 
  Plus, 
  Minus, 
  CheckCircle, 
  AlertCircle,
  FileSpreadsheet
} from 'lucide-react';

export default function ShiftModal({ isOpen, onClose }) {
  const { user, authFetch, activeShift, settings, refreshUser, hasPermission } = useAuth();
  const currency = settings.currency_symbol || 'Rs.';

  const [openingFloat, setOpeningFloat] = useState('5000');
  const [openingNotes, setOpeningNotes] = useState('');
  
  // Petty cash
  const [pettyType, setPettyType] = useState('pay_out');
  const [pettyAmount, setPettyAmount] = useState('');
  const [pettyReason, setPettyReason] = useState('');
  const [showPettyForm, setShowPettyForm] = useState(false);

  // Shift closing
  const [summary, setSummary] = useState(null);
  const [showCloseForm, setShowCloseForm] = useState(false);
  const [actualCash, setActualCash] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [closedResult, setClosedResult] = useState(null);

  useEffect(() => {
    if (isOpen && activeShift) {
      fetchShiftSummary();
    }
  }, [isOpen, activeShift]);

  const fetchShiftSummary = async () => {
    if (!activeShift) return;
    try {
      const res = await authFetch(`/api/shifts/${activeShift.id}/summary`);
      if (res.ok) {
        const data = await res.json();
        setSummary(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleOpenShift = async (e) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/shifts/open', {
        method: 'POST',
        body: JSON.stringify({
          opening_float: parseFloat(openingFloat) || 0,
          notes: openingNotes
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to open shift');
      await refreshUser();
      alert('Shift started successfully!');
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  const handlePettyCashSubmit = async (e) => {
    e.preventDefault();
    if (!activeShift) return;
    try {
      const res = await authFetch('/api/shifts/petty-cash', {
        method: 'POST',
        body: JSON.stringify({
          shift_id: activeShift.id,
          type: pettyType,
          amount: parseFloat(pettyAmount),
          reason: pettyReason
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to record transaction');
      setPettyAmount('');
      setPettyReason('');
      setShowPettyForm(false);
      fetchShiftSummary();
      alert('Petty cash transaction recorded.');
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleCloseShift = async (e) => {
    e.preventDefault();
    if (!activeShift) return;
    try {
      const res = await authFetch(`/api/shifts/${activeShift.id}/close`, {
        method: 'POST',
        body: JSON.stringify({
          closing_cash_actual: parseFloat(actualCash) || 0,
          notes: closeNotes
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to close shift');
      setClosedResult(data);
      await refreshUser();
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-orange-400" />
            <h3 className="font-bold text-base">Cashier Shift & Register Control</h3>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {/* SCENARIO 1: Shift is closed, show open shift form */}
          {!activeShift && !closedResult && (
            <form onSubmit={handleOpenShift} className="space-y-4">
              <div className="p-4 bg-orange-50 border border-orange-200 rounded-xl text-orange-950 text-xs">
                <span className="font-bold block mb-1">No Active Shift for {user?.full_name}</span>
                Start a new shift and record your opening drawer cash float to begin taking orders.
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Starting Cash Float ({currency})
                </label>
                <input
                  type="number"
                  required
                  value={openingFloat}
                  onChange={(e) => setOpeningFloat(e.target.value)}
                  placeholder="e.g. 5000"
                  className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-xl font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Total physical coins and notes in drawer at shift start.
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={openingNotes}
                  onChange={(e) => setOpeningNotes(e.target.value)}
                  placeholder="e.g. Morning Lunch Shift"
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-xl text-sm shadow-md transition cursor-pointer"
              >
                Open Shift & Begin Billing
              </button>
            </form>
          )}

          {/* SCENARIO 2: Shift was just closed, show closing Z-report */}
          {closedResult && (
            <div className="space-y-4 text-center py-2">
              <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle className="w-7 h-7" />
              </div>
              <h4 className="text-lg font-bold text-slate-900">Shift Closed Successfully</h4>
              
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-left space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Actual Cash Counted:</span>
                  <span className="font-bold">{currency} {closedResult.closing_cash_actual.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Expected Drawer Cash:</span>
                  <span className="font-bold">{currency} {closedResult.closing_cash_expected.toFixed(2)}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200">
                  <span className="font-bold">Cash Variance:</span>
                  <span className={`font-black ${closedResult.cash_variance >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    {closedResult.cash_variance >= 0 ? '+' : ''}{currency} {closedResult.cash_variance.toFixed(2)}
                    {closedResult.cash_variance === 0 && ' (Perfect Balance)'}
                  </span>
                </div>
              </div>

              <button
                onClick={() => { setClosedResult(null); onClose(); }}
                className="w-full py-2.5 bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer"
              >
                Done
              </button>
            </div>
          )}

          {/* SCENARIO 3: Shift is active, show live totals, petty cash, and close button */}
          {activeShift && !closedResult && (
            <div className="space-y-4">
              {/* Shift info badge */}
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-emerald-700 font-bold">Shift #{activeShift.id} Active</span>
                  <span className="text-emerald-600">Started: {new Date(activeShift.start_time).toLocaleTimeString()}</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Opening Float:</span>
                  <span className="font-bold">{currency} {activeShift.opening_float.toFixed(2)}</span>
                </div>
              </div>

              {/* Sales Summary Cards */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Cash Sales</span>
                  <span className="text-lg font-black text-emerald-600">
                    {currency} {summary ? summary.total_sales_cash.toFixed(2) : '0.00'}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Online Transfers</span>
                  <span className="text-lg font-black text-blue-600">
                    {currency} {summary ? summary.total_sales_online.toFixed(2) : '0.00'}
                  </span>
                </div>
              </div>

              {/* Petty Cash Button / Form */}
              <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-bold text-slate-700">Petty Cash Drawer Transactions</span>
                  <button
                    onClick={() => setShowPettyForm(!showPettyForm)}
                    className="text-xs text-orange-600 font-bold hover:underline cursor-pointer"
                  >
                    {showPettyForm ? 'Cancel' : '+ Add Cash In/Out'}
                  </button>
                </div>

                {showPettyForm ? (
                  <form onSubmit={handlePettyCashSubmit} className="space-y-2 pt-2 border-t border-slate-200">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPettyType('pay_out')}
                        className={`flex-1 py-1 rounded-lg text-xs font-bold ${pettyType === 'pay_out' ? 'bg-red-600 text-white' : 'bg-white border text-slate-700'}`}
                      >
                        Cash Out (Payout)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPettyType('pay_in')}
                        className={`flex-1 py-1 rounded-lg text-xs font-bold ${pettyType === 'pay_in' ? 'bg-emerald-600 text-white' : 'bg-white border text-slate-700'}`}
                      >
                        Cash In (Deposit)
                      </button>
                    </div>
                    <input
                      type="number"
                      required
                      placeholder="Amount"
                      value={pettyAmount}
                      onChange={(e) => setPettyAmount(e.target.value)}
                      className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs font-bold"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Reason (e.g. bought ice / milk)"
                      value={pettyReason}
                      onChange={(e) => setPettyReason(e.target.value)}
                      className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs"
                    />
                    <button
                      type="submit"
                      className="w-full py-1.5 bg-slate-800 text-white font-bold rounded-lg text-xs cursor-pointer"
                    >
                      Save Transaction
                    </button>
                  </form>
                ) : (
                  <div className="text-[11px] text-slate-500">
                    Net Petty Cash: In {currency}{summary?.total_pay_in || 0} / Out {currency}{summary?.total_pay_out || 0}
                  </div>
                )}
              </div>

              {/* Shift End / Close Drawer */}
              {!showCloseForm ? (
                <button
                  type="button"
                  onClick={() => setShowCloseForm(true)}
                  className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs shadow-sm transition cursor-pointer"
                >
                  End Shift & Balance Cash Drawer
                </button>
              ) : (
                <form onSubmit={handleCloseShift} className="p-4 border border-red-200 bg-red-50/50 rounded-xl space-y-3">
                  <div className="font-bold text-xs text-red-900">Blind Shift Closing (Count Physical Cash)</div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Physical Cash Counted in Drawer ({currency})
                    </label>
                    <input
                      type="number"
                      required
                      autoFocus
                      placeholder="Enter actual counted cash"
                      value={actualCash}
                      onChange={(e) => setActualCash(e.target.value)}
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-lg font-bold text-slate-900"
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Closing notes (optional)"
                    value={closeNotes}
                    onChange={(e) => setCloseNotes(e.target.value)}
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCloseForm(false)}
                      className="flex-1 py-2 bg-slate-200 text-slate-700 font-bold rounded-lg text-xs"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg text-xs shadow cursor-pointer"
                    >
                      Confirm Close
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
