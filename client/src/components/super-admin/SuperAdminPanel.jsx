import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  Crown,
  Building2,
  CheckCircle2,
  XCircle,
  Clock,
  Ban,
  LogOut,
  TrendingUp,
  CreditCard,
  RefreshCw,
  CalendarPlus
} from 'lucide-react';

export default function SuperAdminPanel() {
  const { user, logout, authFetch } = useAuth();
  const [activeTab, setActiveTab] = useState('tenants'); // 'tenants', 'payments', 'revenue'
  const [tenants, setTenants] = useState([]);
  const [payments, setPayments] = useState([]);
  const [revenue, setRevenue] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchAll = async () => {
    try {
      setLoading(true);
      const [tRes, pRes, rRes] = await Promise.all([
        authFetch('/api/super/tenants'),
        authFetch('/api/super/payments'),
        authFetch('/api/super/revenue')
      ]);
      if (tRes.ok) setTenants(await tRes.json());
      if (pRes.ok) setPayments(await pRes.json());
      if (rRes.ok) setRevenue(await rRes.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const handleActivate = async (tenant, months) => {
    if (!confirm(`Activate / extend "${tenant.business_name}" for +${months} month(s)?`)) return;
    const res = await authFetch(`/api/super/tenants/${tenant.id}/activate`, {
      method: 'POST',
      body: JSON.stringify({ months, record_payment: true })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || 'Failed to activate');
    alert(data.message);
    fetchAll();
  };

  const handleToggleSuspend = async (tenant) => {
    const isSuspended = tenant.status === 'suspended';
    if (!confirm(`${isSuspended ? 'Reactivate' : 'Suspend'} "${tenant.business_name}"?`)) return;
    const res = await authFetch(`/api/super/tenants/${tenant.id}/suspend`, {
      method: 'POST',
      body: JSON.stringify({ suspend: !isSuspended })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || 'Failed to update status');
    fetchAll();
  };

  const handleVerifyPayment = async (payment) => {
    if (!confirm(`Verify payment of Rs. ${payment.amount} (${payment.months} mo) for "${payment.business_name}"?`)) return;
    const res = await authFetch(`/api/super/payments/${payment.id}/verify`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) return alert(data.error || 'Failed to verify payment');
    alert(data.message);
    fetchAll();
  };

  const handleRejectPayment = async (payment) => {
    const note = prompt('Reason for rejecting this payment:', 'Transfer reference not found');
    if (note === null) return;
    const res = await authFetch(`/api/super/payments/${payment.id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ note })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || 'Failed to reject');
    fetchAll();
  };

  const statusBadge = (status) => {
    const map = {
      active: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      trial: 'bg-amber-100 text-amber-800 border-amber-200',
      expired: 'bg-rose-100 text-rose-800 border-rose-200',
      suspended: 'bg-slate-200 text-slate-700 border-slate-300',
      pending: 'bg-blue-100 text-blue-800 border-blue-200'
    };
    return map[status] || 'bg-slate-100 text-slate-700';
  };

  const pendingPayments = payments.filter(p => p.status === 'pending');

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Top Navbar */}
      <header className="bg-slate-900 text-white px-6 py-3 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center">
            <Crown className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-extrabold text-sm tracking-tight">SaaS Super Admin Console</h1>
            <p className="text-[11px] text-slate-400">Manage Restaurant Buyers & Monthly Subscriptions</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchAll}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <span className="text-xs font-semibold text-slate-300">{user?.full_name || 'Super Admin'}</span>
          <button
            onClick={logout}
            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto p-5 space-y-5 flex-1">
        {/* KPI Row */}
        {revenue && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-xs font-bold text-slate-500 uppercase">Total Restaurants</div>
              <div className="text-2xl font-black text-slate-900 mt-1">{revenue.total_tenants}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {revenue.active_tenants} active · {revenue.trial_tenants} trial · {revenue.expired_tenants} expired
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-xs font-bold text-slate-500 uppercase">Monthly Recurring (MRR)</div>
              <div className="text-2xl font-black text-emerald-700 mt-1">
                Rs. {parseFloat(revenue.monthly_recurring_revenue || 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">From active paid plans</div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-xs font-bold text-slate-500 uppercase">Total Verified Revenue</div>
              <div className="text-2xl font-black text-slate-900 mt-1">
                Rs. {parseFloat(revenue.total_verified_revenue || 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">All-time subscription payments</div>
            </div>

            <div className="bg-gradient-to-br from-amber-500 to-orange-600 text-white p-4 rounded-2xl shadow-sm">
              <div className="text-xs font-bold text-amber-100 uppercase">Pending Approvals</div>
              <div className="text-2xl font-black mt-1">{revenue.pending_payments_count}</div>
              <div className="text-[11px] text-amber-100 mt-0.5">Waiting for verification</div>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs w-fit">
          <button
            onClick={() => setActiveTab('tenants')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'tenants' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>All Restaurants ({tenants.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('payments')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'payments' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Payments ({pendingPayments.length} pending)</span>
          </button>

          <button
            onClick={() => setActiveTab('revenue')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'revenue' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Revenue Summary</span>
          </button>
        </div>

        {/* TAB 1: TENANTS */}
        {activeTab === 'tenants' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase">
                  <tr>
                    <th className="py-3 px-4">ID</th>
                    <th className="py-3 px-4">Restaurant & Owner</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Expiry / Days Left</th>
                    <th className="py-3 px-4">Usage</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tenants.map(t => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-bold text-slate-500">#{t.id}</td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{t.business_name}</div>
                        <div className="text-slate-500">{t.owner_name}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        <div>{t.email}</div>
                        <div>{t.phone || '—'}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border uppercase ${statusBadge(t.status)}`}>
                          {t.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800">{t.days_remaining} days left</div>
                        <div className="text-[11px] text-slate-400">
                          Ends: {(t.status === 'trial' ? t.trial_ends_at : t.subscription_ends_at)?.slice(0, 10) || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {t.user_count} staff · {t.order_count} orders
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleActivate(t, 1)}
                            className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold cursor-pointer flex items-center gap-1"
                          >
                            <CalendarPlus className="w-3.5 h-3.5" />
                            <span>+1 Mo</span>
                          </button>
                          <button
                            onClick={() => handleActivate(t, 3)}
                            className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold cursor-pointer"
                          >
                            +3 Mo
                          </button>
                          <button
                            onClick={() => handleToggleSuspend(t)}
                            className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer flex items-center gap-1 ${
                              t.status === 'suspended'
                                ? 'bg-amber-500 hover:bg-amber-600 text-white'
                                : 'bg-slate-200 hover:bg-rose-600 hover:text-white text-slate-700'
                            }`}
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>{t.status === 'suspended' ? 'Unsuspend' : 'Suspend'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: PAYMENTS */}
        {activeTab === 'payments' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase">
                  <tr>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Restaurant</th>
                    <th className="py-3 px-4">Plan</th>
                    <th className="py-3 px-4">Transfer Ref #</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">No subscription payments yet.</td>
                    </tr>
                  ) : (
                    payments.map(p => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 text-slate-600">{p.submitted_at?.slice(0, 16)}</td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{p.business_name}</div>
                          <div className="text-slate-500">{p.owner_name} · {p.phone}</div>
                        </td>
                        <td className="py-3 px-4 font-bold">{p.months} Month(s)</td>
                        <td className="py-3 px-4 font-mono font-bold text-blue-700">{p.transfer_ref || '—'}</td>
                        <td className="py-3 px-4 text-right font-black text-slate-900">
                          Rs. {parseFloat(p.amount).toLocaleString()}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase ${
                            p.status === 'verified'
                              ? 'bg-emerald-100 text-emerald-800'
                              : p.status === 'rejected'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}>
                            {p.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {p.status === 'pending' ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleVerifyPayment(p)}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold cursor-pointer flex items-center gap-1"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Verify</span>
                              </button>
                              <button
                                onClick={() => handleRejectPayment(p)}
                                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold cursor-pointer flex items-center gap-1"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-400">{p.note || 'Processed'}</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: REVENUE */}
        {activeTab === 'revenue' && revenue && (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <h2 className="font-extrabold text-base text-slate-900">Platform Subscription Overview</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="font-bold text-emerald-800">Active Paying Restaurants</div>
                <div className="text-3xl font-black text-emerald-900 mt-1">{revenue.active_tenants}</div>
              </div>
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200">
                <div className="font-bold text-amber-800">Free Trial Restaurants</div>
                <div className="text-3xl font-black text-amber-900 mt-1">{revenue.trial_tenants}</div>
              </div>
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200">
                <div className="font-bold text-rose-800">Expired / Suspended</div>
                <div className="text-3xl font-black text-rose-900 mt-1">
                  {(revenue.expired_tenants || 0) + (revenue.suspended_tenants || 0)}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
