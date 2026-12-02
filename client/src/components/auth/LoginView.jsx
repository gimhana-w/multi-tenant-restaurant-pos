import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Utensils, KeyRound, User, Lock, AlertCircle, Store } from 'lucide-react';
import RegisterView from './RegisterView';

export default function LoginView() {
  const { loginWithPassword, loginWithPin, settings } = useAuth();
  const [showRegister, setShowRegister] = useState(false);
  const [mode, setMode] = useState('pin'); // 'pin' or 'password'
  const [pin, setPin] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handlePinDigit = (digit) => {
    if (pin.length < 4) {
      const newPin = pin + digit;
      setPin(newPin);
      if (newPin.length === 4) {
        submitPin(newPin);
      }
    }
  };

  const handlePinBackspace = () => {
    setPin(pin.slice(0, -1));
    setError('');
  };

  const handlePinClear = () => {
    setPin('');
    setError('');
  };

  const submitPin = async (code) => {
    setError('');
    setLoading(true);
    try {
      await loginWithPin(code);
    } catch (err) {
      setError(err.message);
      setPin('');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await loginWithPassword(username, password);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (showRegister) {
    return <RegisterView onBackToLogin={() => setShowRegister(false)} />;
  }

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-800">
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-600 to-orange-600 p-6 text-white text-center">
          <div className="w-14 h-14 bg-white/20 backdrop-blur rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-inner">
            <Utensils className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            {settings.restaurant_name || 'Restaurant Cashier POS'}
          </h1>
          <p className="text-orange-100 text-sm mt-1">Smart Cashier & Management System</p>
        </div>

        {/* Mode Toggle */}
        <div className="flex border-b border-slate-200 bg-slate-50">
          <button
            onClick={() => { setMode('pin'); setError(''); }}
            className={`flex-1 py-3 text-sm font-semibold flex items-center justify-center gap-2 transition ${
              mode === 'pin' ? 'bg-white text-orange-600 border-b-2 border-orange-500 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <KeyRound className="w-4 h-4" /> Quick PIN Login
          </button>
          <button
            onClick={() => { setMode('password'); setError(''); }}
            className={`flex-1 py-3 text-sm font-semibold flex items-center justify-center gap-2 transition ${
              mode === 'password' ? 'bg-white text-orange-600 border-b-2 border-orange-500 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="w-4 h-4" /> Username & Password
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm flex items-center gap-2">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'pin' ? (
            <div>
              <p className="text-center text-slate-500 text-sm mb-4">Enter your 4-digit Cashier / Manager PIN</p>
              
              {/* PIN circles indicator */}
              <div className="flex justify-center gap-4 mb-6">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className={`w-4 h-4 rounded-full border-2 transition-all ${
                      pin.length > idx
                        ? 'bg-orange-500 border-orange-500 scale-110 shadow-sm'
                        : 'border-slate-300 bg-slate-100'
                    }`}
                  />
                ))}
              </div>

              {/* Number Keypad */}
              <div className="grid grid-cols-3 gap-3 max-w-xs mx-auto">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
                  <button
                    key={num}
                    type="button"
                    disabled={loading}
                    onClick={() => handlePinDigit(String(num))}
                    className="h-14 bg-slate-100 hover:bg-orange-50 hover:border-orange-300 active:scale-95 text-slate-800 text-2xl font-bold rounded-xl border border-slate-200 shadow-sm transition flex items-center justify-center cursor-pointer"
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handlePinClear}
                  className="h-14 bg-slate-100 hover:bg-red-50 text-slate-500 hover:text-red-600 font-semibold rounded-xl border border-slate-200 transition text-sm cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handlePinDigit('0')}
                  className="h-14 bg-slate-100 hover:bg-orange-50 text-slate-800 text-2xl font-bold rounded-xl border border-slate-200 shadow-sm transition flex items-center justify-center cursor-pointer"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={handlePinBackspace}
                  className="h-14 bg-slate-100 hover:bg-amber-50 text-slate-500 hover:text-amber-700 font-semibold rounded-xl border border-slate-200 transition text-sm cursor-pointer"
                >
                  ⌫
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Username
                </label>
                <div className="relative">
                  <User className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. admin or cashier"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 text-white font-bold rounded-xl shadow-md transition disabled:opacity-50 cursor-pointer"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          )}

          {/* Register New Restaurant CTA */}
          <div className="mt-4 pt-4 border-t border-slate-200 text-center">
            <button
              type="button"
              onClick={() => setShowRegister(true)}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <Store className="w-4 h-4 text-orange-400" />
              <span>New Restaurant? Register & Start 7-Day Free Trial →</span>
            </button>
          </div>

          {/* Quick Demo Credentials Footer */}
          <div className="mt-6 pt-4 border-t border-slate-200 text-xs text-slate-500 bg-slate-50 p-3 rounded-xl">
            <span className="font-bold text-slate-700 block mb-1">Default Login Credentials:</span>
            <div className="flex justify-between items-center text-slate-600">
              <span>Admin: <code>admin</code> / <code>admin123</code> (PIN: <strong>9999</strong>)</span>
            </div>
            <div className="flex justify-between items-center text-slate-600 mt-1">
              <span>Cashier: <code>cashier</code> / <code>cashier123</code> (PIN: <strong>1234</strong>)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
