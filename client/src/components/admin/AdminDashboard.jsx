import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { 
  ShieldCheck, 
  Users, 
  ToggleLeft, 
  ToggleRight, 
  UtensilsCrossed, 
  BarChart3, 
  Check, 
  X, 
  Plus, 
  Edit2, 
  Pencil,
  Trash2,
  Save, 
  Building2, 
  CreditCard, 
  Printer, 
  Table2, 
  MonitorPlay,
  Smartphone,
  Banknote,
  Search,
  Clock,
  Receipt
} from 'lucide-react';
import DeferredPaymentsTab from './DeferredPaymentsTab';
import DailyExpensesTab from './DailyExpensesTab';

export default function AdminDashboard() {
  const { authFetch, settings, refreshSettings, user } = useAuth();
  const currency = settings.currency_symbol || 'Rs.';

  const [activeTab, setActiveTab] = useState('access'); // 'access', 'features', 'menu', 'reports'

  // Access Control State
  const [matrix, setMatrix] = useState(null);
  const [usersList, setUsersList] = useState([]);
  const [loadingAccess, setLoadingAccess] = useState(false);
  const [showAddUser, setShowAddUser] = useState(false);
  const [newUserData, setNewUserData] = useState({
    username: '',
    full_name: '',
    password: '',
    role_id: 3,
    pin: ''
  });

  // Future Settings State
  const [settingsForm, setSettingsForm] = useState({});
  const [bankList, setBankList] = useState([]);
  const [savingSettings, setSavingSettings] = useState(false);

  // Menu Manager State
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [editingCategory, setEditingCategory] = useState(null);
  const [menuSearchQuery, setMenuSearchQuery] = useState('');
  const [menuFilterCategory, setMenuFilterCategory] = useState('');
  const [newProd, setNewProd] = useState({
    name: '',
    category_id: '',
    price: '',
    cost: '',
    description: ''
  });

  // Reports State
  const [dailySales, setDailySales] = useState(null);
  const [transfers, setTransfers] = useState([]);
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));

  useEffect(() => {
    if (activeTab === 'access') fetchAccessMatrix();
    if (activeTab === 'features') fetchSettingsData();
    if (activeTab === 'menu') fetchMenuData();
    if (activeTab === 'reports') fetchReportsData();
  }, [activeTab]);

  // ================= 1. ACCESS CONTROL FETCH =================
  const fetchAccessMatrix = async () => {
    try {
      setLoadingAccess(true);
      const [matRes, userRes] = await Promise.all([
        authFetch('/api/admin/access-control/matrix'),
        authFetch('/api/admin/users')
      ]);
      if (matRes.ok && userRes.ok) {
        const matData = await matRes.json();
        const userData = await userRes.json();
        setMatrix(matData);
        setUsersList(userData);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingAccess(false);
    }
  };

  const handleToggleRolePermission = async (roleId, permCode, currentlyAllowed) => {
    if (!matrix) return;
    const currentList = matrix.role_matrix[roleId] || [];
    let updatedList;
    if (currentlyAllowed) {
      updatedList = currentList.filter(c => c !== permCode);
    } else {
      updatedList = [...currentList, permCode];
    }

    try {
      const res = await authFetch(`/api/admin/access-control/roles/${roleId}`, {
        method: 'PUT',
        body: JSON.stringify({ permissions: updatedList })
      });
      if (res.ok) {
        setMatrix(prev => ({
          ...prev,
          role_matrix: {
            ...prev.role_matrix,
            [roleId]: updatedList
          }
        }));
      }
    } catch (err) {
      alert('Failed to update permission');
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify(newUserData)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create user');
      setShowAddUser(false);
      setNewUserData({ username: '', full_name: '', password: '', role_id: 3, pin: '' });
      fetchAccessMatrix();
      alert('Staff user created successfully!');
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  // ================= 2. SETTINGS & FUTURE FEATURE TOGGLES =================
  const fetchSettingsData = async () => {
    try {
      const res = await authFetch('/api/admin/settings');
      if (res.ok) {
        const data = await res.json();
        setSettingsForm(data);
        if (Array.isArray(data.bank_transfer_options)) {
          setBankList(data.bank_transfer_options);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggleFeature = async (key, currentValue) => {
    const newVal = currentValue === '1' || currentValue === 1 ? '0' : '1';
    const updated = { ...settingsForm, [key]: newVal };
    setSettingsForm(updated);

    try {
      await authFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ [key]: newVal })
      });
      await refreshSettings();
    } catch (err) {
      alert('Failed to save feature toggle');
    }
  };

  const handleSaveGeneralSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const payload = {
        ...settingsForm,
        bank_transfer_options: bankList
      };
      const res = await authFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        await refreshSettings();
        alert('Settings updated successfully!');
      }
    } catch (err) {
      alert('Failed to save settings');
    } finally {
      setSavingSettings(false);
    }
  };

  // ================= 3. MENU DATA =================
  const fetchMenuData = async () => {
    try {
      const [catRes, prodRes] = await Promise.all([
        authFetch('/api/menu/categories'),
        authFetch('/api/menu/products')
      ]);
      if (catRes.ok && prodRes.ok) {
        setCategories(await catRes.json());
        setProducts(await prodRes.json());
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    try {
      const res = await authFetch('/api/menu/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCategoryName.trim(), color: '#f97316' })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to add category');
      }
      setNewCategoryName('');
      fetchMenuData();
      alert('Category added successfully!');
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/menu/products', {
        method: 'POST',
        body: JSON.stringify(newProd)
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to add product');
      }
      setShowAddProduct(false);
      setNewProd({ name: '', category_id: '', price: '', cost: '', description: '' });
      fetchMenuData();
      alert('Product added successfully!');
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleToggleProductStock = async (prodId) => {
    try {
      const res = await authFetch(`/api/menu/products/${prodId}/toggle-availability`, {
        method: 'PATCH'
      });
      if (res.ok) {
        fetchMenuData();
      }
    } catch (err) {
      alert('Failed to update availability');
    }
  };

  const handleUpdateProduct = async (e) => {
    e.preventDefault();
    if (!editingProduct) return;
    try {
      const res = await authFetch(`/api/menu/products/${editingProduct.id}`, {
        method: 'PUT',
        body: JSON.stringify(editingProduct)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update product');
      setEditingProduct(null);
      fetchMenuData();
      alert('Product updated successfully!');
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleDeleteProduct = async (prod) => {
    const confirmDelete = window.confirm(`Are you sure you want to delete "${prod.name}"?`);
    if (!confirmDelete) return;
    try {
      const res = await authFetch(`/api/menu/products/${prod.id}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete product');
      fetchMenuData();
      alert('Product deleted successfully!');
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleClearAllProducts = async () => {
    const confirmClear = window.confirm('Are you sure you want to delete ALL menu items from the database? This cannot be undone.');
    if (!confirmClear) return;
    try {
      const res = await authFetch('/api/menu/products/clear-all', {
        method: 'DELETE'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to clear products');
      fetchMenuData();
      alert('All menu items cleared successfully!');
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleDeleteCategory = async (cat) => {
    const confirmDelete = window.confirm(`Are you sure you want to delete category "${cat.name}"?`);
    if (!confirmDelete) return;
    try {
      const res = await authFetch(`/api/menu/categories/${cat.id}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete category');
      fetchMenuData();
      alert('Category deleted successfully!');
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleUpdateCategory = async (e) => {
    e.preventDefault();
    if (!editingCategory) return;
    try {
      const res = await authFetch(`/api/menu/categories/${editingCategory.id}`, {
        method: 'PUT',
        body: JSON.stringify(editingCategory)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update category');
      setEditingCategory(null);
      fetchMenuData();
      alert('Category updated successfully!');
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  // ================= 4. REPORTS DATA =================
  const fetchReportsData = async () => {
    try {
      const [salesRes, transRes] = await Promise.all([
        authFetch(`/api/admin/reports/daily-sales?start_date=${reportDate}`),
        authFetch(`/api/admin/reports/transfers?date=${reportDate}`)
      ]);
      if (salesRes.ok && transRes.ok) {
        setDailySales(await salesRes.json());
        setTransfers(await transRes.json());
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="p-4 max-w-7xl mx-auto space-y-4">
      {/* Admin Subheader & Tabs */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-orange-600" />
          <h2 className="font-extrabold text-base text-slate-900">Administration & Control Panel</h2>
        </div>

        <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab('access')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'access' ? 'bg-white text-orange-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Access Controller & Staff</span>
          </button>

          <button
            onClick={() => setActiveTab('features')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'features' ? 'bg-white text-orange-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ToggleRight className="w-3.5 h-3.5" />
            <span>Feature Allowance & Future Modules</span>
          </button>

          <button
            onClick={() => setActiveTab('menu')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'menu' ? 'bg-white text-orange-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UtensilsCrossed className="w-3.5 h-3.5" />
            <span>Menu & Pricing</span>
          </button>

          <button
            onClick={() => setActiveTab('reports')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'reports' ? 'bg-white text-orange-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Sales & Bank Reconciliation</span>
          </button>

          <button
            onClick={() => setActiveTab('dues')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'dues' ? 'bg-white text-orange-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Due Payments (Pay Later)</span>
          </button>

          <button
            onClick={() => setActiveTab('expenses')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'expenses' ? 'bg-white text-orange-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>Daily Expenses</span>
          </button>
        </div>
      </div>

      {/* ================= TAB 1: ACCESS CONTROLLER & FUNCTION ALLOWANCE ================= */}
      {activeTab === 'access' && (
        <div className="space-y-4">
          {/* Header notice */}
          <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl text-amber-950 text-xs flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block text-sm">Role-Based Function Allowance Matrix</span>
              Tick or untick functions below to dynamically control what actions Cashiers and Managers can perform. Admin always maintains full oversight.
            </div>
          </div>

          {/* Function Allowance Permission Table */}
          {loadingAccess || !matrix ? (
            <div className="p-8 text-center text-slate-400">Loading access matrix...</div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-200 font-bold text-sm text-slate-800">
                System Function Permissions Matrix
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-4 w-1/3">System Function</th>
                      <th className="py-3 px-4 w-1/3">Description</th>
                      {matrix.roles.map(r => (
                        <th key={r.id} className="py-3 px-4 text-center capitalize font-bold text-slate-800">
                          {r.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {Object.entries(matrix.grouped_permissions).map(([cat, perms]) => (
                      <React.Fragment key={cat}>
                        <tr className="bg-slate-100/70 font-bold text-slate-700">
                          <td colSpan={2 + matrix.roles.length} className="py-2 px-4 uppercase text-[10px] tracking-wider text-orange-700">
                            Category: {cat}
                          </td>
                        </tr>
                        {perms.map(p => (
                          <tr key={p.code} className="hover:bg-slate-50/80">
                            <td className="py-2.5 px-4 font-bold text-slate-900">{p.name}</td>
                            <td className="py-2.5 px-4 text-slate-500">{p.description}</td>
                            {matrix.roles.map(r => {
                              const isAllowed = r.name === 'admin' 
                                ? true 
                                : (matrix.role_matrix[r.id] || []).includes(p.code);
                              const isDisabled = r.name === 'admin';

                              return (
                                <td key={r.id} className="py-2.5 px-4 text-center">
                                  <input
                                    type="checkbox"
                                    disabled={isDisabled}
                                    checked={isAllowed}
                                    onChange={() => handleToggleRolePermission(r.id, p.code, isAllowed)}
                                    className="w-4 h-4 text-orange-600 rounded cursor-pointer disabled:opacity-60"
                                  />
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Staff Accounts Management */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-slate-900">Staff User Accounts & Cashier PINs</h3>
                <p className="text-xs text-slate-500">Manage cashier credentials and quick-login PINs</p>
              </div>
              <button
                onClick={() => setShowAddUser(true)}
                className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add New Staff Member
              </button>
            </div>

            {/* Staff list table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Full Name</th>
                    <th className="py-2.5 px-3">Username</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3">Cashier PIN</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usersList.map(u => (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-bold text-slate-900">{u.full_name}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-600">{u.username}</td>
                      <td className="py-2.5 px-3 capitalize">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-800">
                          {u.role_name}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-amber-700">{u.pin}</td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${u.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                          {u.is_active ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Add Staff Modal */}
          {showAddUser && (
            <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
              <form onSubmit={handleCreateUser} className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3 shadow-xl">
                <h3 className="font-bold text-base text-slate-900">Add Staff Account</h3>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={newUserData.full_name}
                    onChange={e => setNewUserData({ ...newUserData, full_name: e.target.value })}
                    placeholder="e.g. John Doe"
                    className="w-full p-2 bg-slate-50 border rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Username</label>
                  <input
                    type="text"
                    required
                    value={newUserData.username}
                    onChange={e => setNewUserData({ ...newUserData, username: e.target.value })}
                    placeholder="e.g. cashier2"
                    className="w-full p-2 bg-slate-50 border rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Password</label>
                  <input
                    type="password"
                    required
                    value={newUserData.password}
                    onChange={e => setNewUserData({ ...newUserData, password: e.target.value })}
                    placeholder="••••••••"
                    className="w-full p-2 bg-slate-50 border rounded-lg text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Role</label>
                    <select
                      value={newUserData.role_id}
                      onChange={e => setNewUserData({ ...newUserData, role_id: e.target.value })}
                      className="w-full p-2 bg-slate-50 border rounded-lg text-xs"
                    >
                      <option value="3">Cashier</option>
                      <option value="2">Manager</option>
                      <option value="1">Admin</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">4-Digit PIN</label>
                    <input
                      type="text"
                      maxLength={4}
                      required
                      value={newUserData.pin}
                      onChange={e => setNewUserData({ ...newUserData, pin: e.target.value })}
                      placeholder="e.g. 5678"
                      className="w-full p-2 bg-slate-50 border rounded-lg text-xs font-mono font-bold"
                    />
                  </div>
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddUser(false)}
                    className="flex-1 py-2 bg-slate-100 text-slate-700 font-bold rounded-lg text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 bg-orange-600 text-white font-bold rounded-lg text-xs cursor-pointer"
                  >
                    Save User
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: FUTURE FEATURE ALLOWANCE & TOGGLES ================= */}
      {activeTab === 'features' && (
        <div className="space-y-4">
          {/* Future Modules Card */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div>
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <ToggleRight className="w-5 h-5 text-orange-600" />
                <span>Future Module Allowance Toggles</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Turn modules on or off with a single click. When your restaurant is ready for hardware or dine-in tables, simply flip the switch!
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              {/* Feature 1: Card Payments */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-purple-600" />
                    <span className="font-bold text-sm text-slate-800">Card Payment Terminal (Future)</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Enables Credit/Debit Card payment options on the checkout screen when you acquire a POS machine.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleFeature('feature_card_payment', settingsForm.feature_card_payment)}
                  className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition ${
                    settingsForm.feature_card_payment === '1' ? 'bg-orange-600 justify-end' : 'bg-slate-300 justify-start'
                  }`}
                >
                  <div className="w-4 h-4 rounded-full bg-white shadow-md"></div>
                </button>
              </div>

              {/* Feature 2: Table Service */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Table2 className="w-4 h-4 text-blue-600" />
                    <span className="font-bold text-sm text-slate-800">Dine-In Table Layout (Future)</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Enables table numbers, running table tabs, and dine-in seating tracking on the cashier desk.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleFeature('feature_table_service', settingsForm.feature_table_service)}
                  className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition ${
                    settingsForm.feature_table_service === '1' ? 'bg-orange-600 justify-end' : 'bg-slate-300 justify-start'
                  }`}
                >
                  <div className="w-4 h-4 rounded-full bg-white shadow-md"></div>
                </button>
              </div>

              {/* Feature 3: Kitchen Display Screen */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <MonitorPlay className="w-4 h-4 text-emerald-600" />
                    <span className="font-bold text-sm text-slate-800">Kitchen Display Screen / KDS (Future)</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Live order queue for kitchen staff to see new orders and mark dishes as prepared.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleFeature('feature_kitchen_screen', settingsForm.feature_kitchen_screen)}
                  className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition ${
                    settingsForm.feature_kitchen_screen === '1' ? 'bg-orange-600 justify-end' : 'bg-slate-300 justify-start'
                  }`}
                >
                  <div className="w-4 h-4 rounded-full bg-white shadow-md"></div>
                </button>
              </div>

              {/* Feature 4: Thermal Receipt Direct Printing */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Printer className="w-4 h-4 text-amber-600" />
                    <span className="font-bold text-sm text-slate-800">ESC/POS Thermal Direct Printer (Future)</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Auto-sends raw printer control bytes to USB/LAN thermal receipt printers without browser dialogs.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleFeature('feature_thermal_printing', settingsForm.feature_thermal_printing)}
                  className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition ${
                    settingsForm.feature_thermal_printing === '1' ? 'bg-orange-600 justify-end' : 'bg-slate-300 justify-start'
                  }`}
                >
                  <div className="w-4 h-4 rounded-full bg-white shadow-md"></div>
                </button>
              </div>
            </div>
          </div>

          {/* Restaurant Profile & Online Banks Settings */}
          <form onSubmit={handleSaveGeneralSettings} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-orange-600" />
              <span>Restaurant Details & Bank Transfer Accounts</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold text-slate-600 block mb-1">Restaurant Name</label>
                <input
                  type="text"
                  value={settingsForm.restaurant_name || ''}
                  onChange={e => setSettingsForm({ ...settingsForm, restaurant_name: e.target.value })}
                  className="w-full p-2 bg-slate-50 border rounded-lg font-semibold"
                />
              </div>

              <div>
                <label className="font-bold text-slate-600 block mb-1">Contact Phone</label>
                <input
                  type="text"
                  value={settingsForm.restaurant_phone || ''}
                  onChange={e => setSettingsForm({ ...settingsForm, restaurant_phone: e.target.value })}
                  className="w-full p-2 bg-slate-50 border rounded-lg font-semibold"
                />
              </div>

              <div>
                <label className="font-bold text-slate-600 block mb-1">Address (on Receipts)</label>
                <input
                  type="text"
                  value={settingsForm.restaurant_address || ''}
                  onChange={e => setSettingsForm({ ...settingsForm, restaurant_address: e.target.value })}
                  className="w-full p-2 bg-slate-50 border rounded-lg font-semibold"
                />
              </div>

              <div>
                <label className="font-bold text-slate-600 block mb-1">Currency Symbol</label>
                <input
                  type="text"
                  value={settingsForm.currency_symbol || 'Rs.'}
                  onChange={e => setSettingsForm({ ...settingsForm, currency_symbol: e.target.value })}
                  className="w-full p-2 bg-slate-50 border rounded-lg font-bold font-mono"
                />
              </div>
            </div>

            {/* Bank Accounts List for Online Transfers */}
            <div className="pt-3 border-t border-slate-100">
              <div className="flex justify-between items-center mb-2">
                <span className="font-bold text-xs text-slate-800">
                  Online Transfer Bank Accounts (Shown to Cashiers on Checkout)
                </span>
                <button
                  type="button"
                  onClick={() => setBankList([...bankList, { bank: 'New Bank', account_name: '', account_number: '', qr_note: '' }])}
                  className="text-xs text-orange-600 font-bold hover:underline cursor-pointer"
                >
                  + Add Bank Account
                </button>
              </div>

              <div className="space-y-2">
                {bankList.map((b, idx) => (
                  <div key={idx} className="flex gap-2 items-center bg-slate-50 p-2 rounded-xl border border-slate-200">
                    <input
                      type="text"
                      placeholder="Bank Name"
                      value={b.bank}
                      onChange={e => {
                        const copy = [...bankList];
                        copy[idx].bank = e.target.value;
                        setBankList(copy);
                      }}
                      className="flex-1 p-1.5 bg-white border rounded text-xs font-semibold"
                    />
                    <input
                      type="text"
                      placeholder="Account Number"
                      value={b.account_number}
                      onChange={e => {
                        const copy = [...bankList];
                        copy[idx].account_number = e.target.value;
                        setBankList(copy);
                      }}
                      className="flex-1 p-1.5 bg-white border rounded text-xs font-mono font-bold"
                    />
                    <input
                      type="text"
                      placeholder="Account Name"
                      value={b.account_name}
                      onChange={e => {
                        const copy = [...bankList];
                        copy[idx].account_name = e.target.value;
                        setBankList(copy);
                      }}
                      className="flex-1 p-1.5 bg-white border rounded text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setBankList(bankList.filter((_, i) => i !== idx))}
                      className="p-1.5 text-red-500 hover:text-red-700 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-xl text-xs shadow transition flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'Saving...' : 'Save Settings & Bank Accounts'}</span>
            </button>
          </form>
        </div>
      )}

      {/* ================= TAB 3: MENU & PRICING ================= */}
      {activeTab === 'menu' && (
        <div className="space-y-4">
          {/* Categories Manager Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900">Menu Categories</h3>
                <p className="text-xs text-slate-500">Add, rename or delete food and beverage categories</p>
              </div>

              {/* Add category form */}
              <form onSubmit={handleAddCategory} className="flex gap-2 w-full sm:w-auto">
                <input
                  type="text"
                  placeholder="New Category Name..."
                  value={newCategoryName}
                  onChange={e => setNewCategoryName(e.target.value)}
                  className="p-2 bg-slate-50 border rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer shadow-xs transition"
                >
                  + Add Category
                </button>
              </form>
            </div>

            {/* Existing Categories List with Edit and Delete */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
              {categories.map(c => {
                const count = products.filter(p => p.category_id === c.id).length;
                return (
                  <div
                    key={c.id}
                    className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800"
                  >
                    <span>{c.name}</span>
                    <span className="px-1.5 py-0.2 bg-white text-slate-500 rounded-full text-[10px] font-bold">
                      {count}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingCategory({ ...c })}
                      className="p-1 text-slate-400 hover:text-blue-600 rounded transition cursor-pointer"
                      title="Edit Category"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(c)}
                      className="p-1 text-slate-400 hover:text-red-600 rounded transition cursor-pointer"
                      title="Delete Category"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Search, Filter & Add Item Controls */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-[280px]">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search dishes or drinks..."
                  value={menuSearchQuery}
                  onChange={e => setMenuSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <select
                value={menuFilterCategory}
                onChange={e => setMenuFilterCategory(e.target.value)}
                className="p-2 bg-slate-50 border rounded-xl text-xs font-semibold cursor-pointer"
              >
                <option value="">All Categories ({products.length})</option>
                {categories.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              {products.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAllProducts}
                  className="px-3 py-2 bg-red-50 hover:bg-red-100 text-red-600 font-bold rounded-xl text-xs flex items-center gap-1 cursor-pointer transition border border-red-200"
                  title="Delete all dishes from database"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear All Items
                </button>
              )}

              <button
                onClick={() => setShowAddProduct(true)}
                className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition"
              >
                <Plus className="w-4 h-4" /> Add Menu Item
              </button>
            </div>
          </div>

          {/* Add Product Modal */}
          {showAddProduct && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
              <form onSubmit={handleAddProduct} className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3 shadow-2xl border border-slate-200">
                <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                  <h3 className="font-bold text-base text-slate-900">Add New Menu Item</h3>
                  <button type="button" onClick={() => setShowAddProduct(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Item Name</label>
                  <input
                    type="text"
                    required
                    value={newProd.name}
                    onChange={e => setNewProd({ ...newProd, name: e.target.value })}
                    placeholder="e.g. Seafood Fried Rice"
                    className="w-full p-2 bg-slate-50 border rounded-lg text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Category</label>
                  <select
                    required
                    value={newProd.category_id}
                    onChange={e => setNewProd({ ...newProd, category_id: e.target.value })}
                    className="w-full p-2 bg-slate-50 border rounded-lg text-xs font-semibold"
                  >
                    <option value="">Select Category</option>
                    {categories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Selling Price ({currency})</label>
                    <input
                      type="number"
                      required
                      value={newProd.price}
                      onChange={e => setNewProd({ ...newProd, price: e.target.value })}
                      placeholder="850"
                      className="w-full p-2 bg-slate-50 border rounded-lg text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Cost ({currency})</label>
                    <input
                      type="number"
                      value={newProd.cost}
                      onChange={e => setNewProd({ ...newProd, cost: e.target.value })}
                      placeholder="400"
                      className="w-full p-2 bg-slate-50 border rounded-lg text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Description (Optional)</label>
                  <textarea
                    rows={2}
                    value={newProd.description}
                    onChange={e => setNewProd({ ...newProd, description: e.target.value })}
                    placeholder="Ingredients, preparation details..."
                    className="w-full p-2 bg-slate-50 border rounded-lg text-xs"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddProduct(false)}
                    className="flex-1 py-2 bg-slate-100 text-slate-700 font-bold rounded-lg text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow"
                  >
                    Save Item
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Edit Product Modal */}
          {editingProduct && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
              <form onSubmit={handleUpdateProduct} className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3 shadow-2xl border border-slate-200">
                <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                  <h3 className="font-bold text-base text-slate-900">Edit Menu Item</h3>
                  <button type="button" onClick={() => setEditingProduct(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Item Name</label>
                  <input
                    type="text"
                    required
                    value={editingProduct.name}
                    onChange={e => setEditingProduct({ ...editingProduct, name: e.target.value })}
                    className="w-full p-2 bg-slate-50 border rounded-lg text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Category</label>
                  <select
                    required
                    value={editingProduct.category_id}
                    onChange={e => setEditingProduct({ ...editingProduct, category_id: e.target.value })}
                    className="w-full p-2 bg-slate-50 border rounded-lg text-xs font-semibold"
                  >
                    {categories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Selling Price ({currency})</label>
                    <input
                      type="number"
                      required
                      value={editingProduct.price}
                      onChange={e => setEditingProduct({ ...editingProduct, price: e.target.value })}
                      className="w-full p-2 bg-slate-50 border rounded-lg text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Cost ({currency})</label>
                    <input
                      type="number"
                      value={editingProduct.cost || 0}
                      onChange={e => setEditingProduct({ ...editingProduct, cost: e.target.value })}
                      className="w-full p-2 bg-slate-50 border rounded-lg text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Description (Optional)</label>
                  <textarea
                    rows={2}
                    value={editingProduct.description || ''}
                    onChange={e => setEditingProduct({ ...editingProduct, description: e.target.value })}
                    className="w-full p-2 bg-slate-50 border rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Stock Status</label>
                  <select
                    value={editingProduct.is_available}
                    onChange={e => setEditingProduct({ ...editingProduct, is_available: parseInt(e.target.value) })}
                    className="w-full p-2 bg-slate-50 border rounded-lg text-xs font-semibold"
                  >
                    <option value={1}>In Stock (Available)</option>
                    <option value={0}>Sold Out (Disabled)</option>
                  </select>
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="flex-1 py-2 bg-slate-100 text-slate-700 font-bold rounded-lg text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow"
                  >
                    Update Item
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Edit Category Modal */}
          {editingCategory && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
              <form onSubmit={handleUpdateCategory} className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3 shadow-2xl border border-slate-200">
                <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                  <h3 className="font-bold text-base text-slate-900">Rename Category</h3>
                  <button type="button" onClick={() => setEditingCategory(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Category Name</label>
                  <input
                    type="text"
                    required
                    value={editingCategory.name}
                    onChange={e => setEditingCategory({ ...editingCategory, name: e.target.value })}
                    className="w-full p-2 bg-slate-50 border rounded-lg text-xs font-semibold"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingCategory(null)}
                    className="flex-1 py-2 bg-slate-100 text-slate-700 font-bold rounded-lg text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow"
                  >
                    Update Category
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Products List Table with Edit and Delete actions */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase">
                <tr>
                  <th className="py-3 px-4">Item Name</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Selling Price</th>
                  <th className="py-3 px-4 text-right">Cost</th>
                  <th className="py-3 px-4 text-center">Availability</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {products
                  .filter(p => {
                    const matchCategory = menuFilterCategory ? String(p.category_id) === String(menuFilterCategory) : true;
                    const matchSearch = menuSearchQuery ? p.name.toLowerCase().includes(menuSearchQuery.toLowerCase()) : true;
                    return matchCategory && matchSearch;
                  })
                  .map(p => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-bold text-slate-900">
                        <div>{p.name}</div>
                        {p.description && (
                          <div className="text-[10px] text-slate-400 font-normal">{p.description}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{p.category_name}</td>
                      <td className="py-2.5 px-4 text-right font-black text-slate-900">
                        {currency} {parseFloat(p.price).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-500">
                        {currency} {parseFloat(p.cost || 0).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <button
                          onClick={() => handleToggleProductStock(p.id)}
                          className={`px-3 py-1 rounded-full text-[10px] font-bold cursor-pointer transition ${
                            p.is_available === 1
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-red-100 hover:text-red-800'
                              : 'bg-red-100 text-red-800 hover:bg-emerald-100 hover:text-emerald-800'
                          }`}
                          title="Click to toggle In-Stock / Sold-Out"
                        >
                          {p.is_available === 1 ? 'In Stock' : 'Sold Out'}
                        </button>
                      </td>
                      <td className="py-2.5 px-4 text-right space-x-1">
                        <button
                          type="button"
                          onClick={() => setEditingProduct({ ...p })}
                          className="p-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg inline-flex items-center gap-1 transition cursor-pointer"
                          title="Edit Item Details & Price"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span className="text-[11px] font-semibold">Edit</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(p)}
                          className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg inline-flex items-center gap-1 transition cursor-pointer"
                          title="Delete Item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="text-[11px] font-semibold">Delete</span>
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= TAB 4: SALES & BANK RECONCILIATION ================= */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          {/* Date Selector */}
          <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-700">Report Date:</span>
              <input
                type="date"
                value={reportDate}
                onChange={e => setReportDate(e.target.value)}
                className="p-1.5 bg-slate-50 border rounded-lg text-xs font-semibold cursor-pointer"
              />
              <button
                onClick={fetchReportsData}
                className="px-3 py-1.5 bg-slate-900 text-white font-bold rounded-lg text-xs cursor-pointer"
              >
                Refresh
              </button>
            </div>
            <span className="text-xs text-slate-500">Financial Summary & Bank Transfers</span>
          </div>

          {/* KPI Cards */}
          {dailySales && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Gross Sales</span>
                <span className="text-2xl font-black text-slate-900">
                  {currency} {parseFloat(dailySales.totals?.gross_sales || 0).toFixed(2)}
                </span>
                <span className="text-[11px] text-slate-500 block mt-1">
                  Total Orders: <strong>{dailySales.totals?.total_orders || 0}</strong>
                </span>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-[10px] font-bold uppercase text-emerald-600 block">Cash Collected</span>
                <span className="text-2xl font-black text-emerald-600">
                  {currency} {
                    parseFloat(
                      dailySales.payment_breakdown?.find(p => p.payment_method === 'cash')?.total_amount || 0
                    ).toFixed(2)
                  }
                </span>
                <span className="text-[11px] text-slate-500 block mt-1">Physical cash drawer transactions</span>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-[10px] font-bold uppercase text-blue-600 block">Online Bank Transfers</span>
                <span className="text-2xl font-black text-blue-600">
                  {currency} {
                    dailySales.payment_breakdown
                      ?.filter(p => p.payment_method === 'online_transfer')
                      .reduce((acc, curr) => acc + parseFloat(curr.total_amount), 0)
                      .toFixed(2)
                  }
                </span>
                <span className="text-[11px] text-slate-500 block mt-1">Verified via bank transfer/app</span>
              </div>
            </div>
          )}

          {/* Online Transfer Reconciliation Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-blue-600" />
                <span>Online Bank Transfer Reconciliation Log</span>
              </h3>
              <p className="text-xs text-slate-500">
                Match every customer reference number against your bank statement or mobile banking app:
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Time</th>
                    <th className="py-2.5 px-3">Order #</th>
                    <th className="py-2.5 px-3">Bank</th>
                    <th className="py-2.5 px-3">Transfer Ref #</th>
                    <th className="py-2.5 px-3">Cashier</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transfers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        No online transfers recorded for {reportDate}
                      </td>
                    </tr>
                  ) : (
                    transfers.map(t => (
                      <tr key={t.payment_id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 text-slate-600">
                          {new Date(t.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{t.order_number}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">{t.bank_name}</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-blue-700 bg-blue-50/50 px-2 rounded">
                          {t.transfer_ref || 'N/A'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{t.cashier_name}</td>
                        <td className="py-2.5 px-3 text-right font-black text-slate-900">
                          {currency} {parseFloat(t.amount).toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 5: DUE PAYMENTS (PAY LATER) ================= */}
      {activeTab === 'dues' && <DeferredPaymentsTab />}

      {/* ================= TAB 6: DAILY EXPENSES ================= */}
      {activeTab === 'expenses' && <DailyExpensesTab />}
    </div>
  );
}
