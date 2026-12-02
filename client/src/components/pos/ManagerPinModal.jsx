import React, { useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';

export default function ManagerPinModal({ isOpen, onClose, onSuccess, title, description, requiredPermission }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleDigit = (digit) => {
    if (pin.length < 4) {
      const nextPin = pin + digit;
      setPin(nextPin);
      if (nextPin.length === 4) {
        verify(nextPin);
      }
    }
  };

  const verify = async (code) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/verify-manager-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: code, required_permission: requiredPermission })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Verification failed');
      }
      onSuccess(code, data.manager);
      onClose();
    } catch (err) {
      setError(err.message);
      setPin('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden border border-slate-200">
        <div className="bg-amber-500 text-white p-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5" />
            <h3 className="font-bold text-base">{title || 'Manager Authorization'}</h3>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-amber-600 rounded-lg cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 text-center">
          <p className="text-slate-600 text-xs mb-3">
            {description || 'This function requires a Manager or Admin PIN to approve.'}
          </p>

          {error && (
            <div className="mb-3 p-2 bg-red-50 text-red-600 text-xs rounded-lg font-medium border border-red-200">
              {error}
            </div>
          )}

          {/* PIN dots */}
          <div className="flex justify-center gap-3 mb-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`w-3.5 h-3.5 rounded-full border-2 transition-all ${
                  pin.length > idx ? 'bg-amber-500 border-amber-500 scale-110' : 'border-slate-300 bg-slate-100'
                }`}
              />
            ))}
          </div>

          {/* Keypad */}
          <div className="grid grid-cols-3 gap-2 max-w-[240px] mx-auto">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
              <button
                key={num}
                type="button"
                disabled={loading}
                onClick={() => handleDigit(String(num))}
                className="h-12 bg-slate-100 hover:bg-amber-50 text-slate-800 text-xl font-bold rounded-xl border border-slate-200 shadow-xs cursor-pointer active:scale-95 transition"
              >
                {num}
              </button>
            ))}
            <button
              type="button"
              onClick={() => { setPin(''); setError(''); }}
              className="h-12 bg-slate-100 text-slate-500 hover:text-red-600 text-xs font-semibold rounded-xl border border-slate-200 cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleDigit('0')}
              className="h-12 bg-slate-100 hover:bg-amber-50 text-slate-800 text-xl font-bold rounded-xl border border-slate-200 shadow-xs cursor-pointer active:scale-95 transition"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => setPin(pin.slice(0, -1))}
              className="h-12 bg-slate-100 text-slate-500 hover:text-amber-700 text-sm font-semibold rounded-xl border border-slate-200 cursor-pointer"
            >
              ⌫
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
