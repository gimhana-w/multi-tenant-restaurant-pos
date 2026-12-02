import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { X, CreditCard, CheckCircle2 } from 'lucide-react';

export default function RenewalModal({ isOpen, onClose }) {
  const { tenant, authFetch } = useAuth();
  const [months, setMonths] = useState(1);
  const [transferRef, setTransferRef] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const monthlyPrice = parseFloat(tenant?.monthly_price || 2500);
  const totalAmount = months * monthlyPrice;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!transferRef.trim()) {
      alert('Please enter your bank transfer reference number');
      return;
    }
    try {
      setSubmitting(true);
      const res = await authFetch('/api/tenant/subscribe', {
        method: 'POST',
        body: JSON.stringify({ months, transfer_ref: transferRef.trim(), note: note.trim() })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to submit payment');
        return;
      }
      alert(data.message || 'Renewal submitted!');
      setTransferRef('');
      setNote('');
      onClose();
    } catch (err) {
      console.error(err);
      alert('Network error submitting payment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-900 text-white">
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-orange-400" />
            <h3 className="font-extrabold text-sm">Renew Monthly Subscription</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-2">Select Plan Duration</label>
            <div className="grid grid-cols-3 gap-2">
              {[1, 3, 12].map(m => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMonths(m)}
                  className={`py-2.5 px-2 rounded-xl border font-bold cursor-pointer ${
                    months === m
                      ? 'border-orange-600 bg-orange-50 text-orange-700'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <div>{m} Month{m > 1 ? 's' : ''}</div>
                  <div className="text-[11px] font-black mt-0.5">Rs. {(m * monthlyPrice).toLocaleString()}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1">
            <div className="font-bold text-slate-800">Bank Transfer Instructions</div>
            <div className="text-slate-600">
              Transfer <span className="font-black text-slate-900">Rs. {totalAmount.toLocaleString()}</span> to the platform owner's bank account and enter your reference number below. Super Admin will verify and extend your subscription.
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Bank Transfer Reference # *</label>
            <input
              type="text"
              required
              placeholder="e.g. TXN-984512"
              value={transferRef}
              onChange={(e) => setTransferRef(e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-xl font-mono font-bold focus:outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Note (Optional)</label>
            <input
              type="text"
              placeholder="Bank name or depositor name"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-orange-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Submitting...' : `Submit Payment (Rs. ${totalAmount.toLocaleString()})`}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
