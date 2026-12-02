import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginView from './components/auth/LoginView';
import Navbar from './components/Navbar';
import PosView from './components/pos/PosView';
import OrdersView from './components/orders/OrdersView';
import AdminDashboard from './components/admin/AdminDashboard';
import ShiftModal from './components/shifts/ShiftModal';
import SuperAdminPanel from './components/super-admin/SuperAdminPanel';
import SubscriptionBanner from './components/tenant/SubscriptionBanner';
import RenewalModal from './components/tenant/RenewalModal';
import { Lock } from 'lucide-react';

function MainApp() {
  const { user, tenant, loading } = useAuth();
  const [activeTab, setActiveTab] = useState('pos'); // 'pos', 'orders', 'admin'
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [isRenewOpen, setIsRenewOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-sm font-semibold text-slate-300">Loading Cashier POS System...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  if (user.role === 'super_admin' || user.role_name === 'super_admin') {
    return <SuperAdminPanel />;
  }

  const isExpired = tenant?.status === 'expired';

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans">
      <SubscriptionBanner />
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenShiftModal={() => setIsShiftModalOpen(true)}
      />

      <main className="flex-1">
        {activeTab === 'pos' && (
          isExpired ? (
            <div className="max-w-lg mx-auto mt-16 bg-white p-8 rounded-2xl border border-rose-200 shadow-sm text-center space-y-4">
              <div className="w-14 h-14 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
                <Lock className="w-7 h-7" />
              </div>
              <h2 className="text-xl font-black text-slate-900">Subscription Expired</h2>
              <p className="text-sm text-slate-600">
                Your POS billing is temporarily locked because your subscription has ended. All your menu items, orders, and due records are safely preserved.
              </p>
              <button
                onClick={() => setIsRenewOpen(true)}
                className="px-6 py-3 bg-orange-600 hover:bg-orange-700 text-white rounded-xl font-bold text-sm cursor-pointer"
              >
                Submit Renewal Payment
              </button>
            </div>
          ) : (
            <PosView />
          )
        )}
        {activeTab === 'orders' && <OrdersView />}
        {activeTab === 'admin' && <AdminDashboard />}
      </main>

      {/* Shift Register Control Modal */}
      <ShiftModal
        isOpen={isShiftModalOpen}
        onClose={() => setIsShiftModalOpen(false)}
      />
      <RenewalModal isOpen={isRenewOpen} onClose={() => setIsRenewOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
