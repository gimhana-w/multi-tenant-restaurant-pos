import React from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  Utensils, 
  ShoppingCart, 
  Receipt, 
  Clock, 
  ShieldCheck, 
  LogOut, 
  UserCircle,
  AlertCircle
} from 'lucide-react';

export default function Navbar({ activeTab, setActiveTab, onOpenShiftModal }) {
  const { user, activeShift, settings, logout, hasPermission } = useAuth();

  return (
    <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-40 select-none">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
        {/* Brand & Restaurant Name */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-tr from-orange-500 to-amber-500 rounded-xl flex items-center justify-center shadow-md">
            <Utensils className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-bold text-base leading-tight text-white flex items-center gap-2">
              {settings.restaurant_name || 'Restaurant POS'}
            </div>
            <div className="text-xs text-orange-400 font-medium">Smart Cashier System</div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1 bg-slate-800/80 p-1 rounded-xl border border-slate-700/50">
          <button
            onClick={() => setActiveTab('pos')}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'pos'
                ? 'bg-orange-500 text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            <ShoppingCart className="w-4 h-4" />
            <span>POS Billing</span>
          </button>

          {hasPermission('allow_view_order_history') && (
            <button
              onClick={() => setActiveTab('orders')}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold flex items-center gap-2 transition cursor-pointer ${
                activeTab === 'orders'
                  ? 'bg-orange-500 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
              }`}
            >
              <Receipt className="w-4 h-4" />
              <span>Orders & Receipts</span>
            </button>
          )}

          <button
            onClick={() => onOpenShiftModal()}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'shifts'
                ? 'bg-orange-500 text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Shift Register</span>
            {activeShift ? (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" title="Shift Active" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-amber-400" title="No Open Shift" />
            )}
          </button>

          {(user?.role === 'admin' || hasPermission('allow_access_control') || hasPermission('allow_view_reports')) && (
            <button
              onClick={() => setActiveTab('admin')}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold flex items-center gap-2 transition cursor-pointer ${
                activeTab === 'admin'
                  ? 'bg-orange-500 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Admin & Access</span>
            </button>
          )}
        </nav>

        {/* User Info & Shift Status */}
        <div className="flex items-center gap-3">
          {/* Shift indicator badge */}
          {activeShift ? (
            <div 
              onClick={onOpenShiftModal}
              className="hidden lg:flex items-center gap-2 px-2.5 py-1 bg-emerald-950/60 border border-emerald-500/30 rounded-lg text-xs text-emerald-300 cursor-pointer hover:bg-emerald-900/60 transition"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              <span>Shift #{activeShift.id} (Float: {settings.currency_symbol || 'Rs.'}{activeShift.opening_float})</span>
            </div>
          ) : (
            <div 
              onClick={onOpenShiftModal}
              className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 bg-amber-950/60 border border-amber-500/30 rounded-lg text-xs text-amber-300 cursor-pointer hover:bg-amber-900/60 transition"
            >
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Start Shift</span>
            </div>
          )}

          {/* User profile */}
          <div className="flex items-center gap-2 pl-2 border-l border-slate-700">
            <UserCircle className="w-8 h-8 text-slate-400" />
            <div className="text-left hidden md:block">
              <div className="text-xs font-bold text-white leading-tight">{user?.full_name}</div>
              <span className="inline-block px-1.5 py-0.2 bg-slate-800 text-[10px] font-semibold text-orange-300 rounded uppercase">
                {user?.role}
              </span>
            </div>
          </div>

          {/* Logout */}
          <button
            onClick={logout}
            title="Log Out"
            className="p-2 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-lg transition cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>
    </header>
  );
}
