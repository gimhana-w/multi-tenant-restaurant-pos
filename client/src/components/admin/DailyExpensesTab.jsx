import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Receipt, Plus, Trash2, Calendar } from 'lucide-react';

const EXPENSE_CATEGORIES = [
  'Groceries & Ingredients',
  'Gas & Fuel',
  'Electricity & Water',
  'Staff Wages / Advance',
  'Packaging & Supplies',
  'Maintenance & Repairs',
  'Other'
];

export default function DailyExpensesTab() {
  const { authFetch, settings } = useAuth();
  const currency = settings.currency_symbol || 'Rs.';

  const today = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState(today);
  const [expenses, setExpenses] = useState([]);
  const [totalAmount, setTotalAmount] = useState(0);
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    date: today,
    amount: '',
    category: EXPENSE_CATEGORIES[0],
    description: ''
  });
  const [submitting, setSubmitting] = useState(false);

  const fetchExpenses = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedDate) params.append('date', selectedDate);
      const res = await authFetch(`/api/expenses?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setExpenses(data.expenses || []);
        setTotalAmount(data.total_amount || 0);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpenses();
  }, [selectedDate]);

  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (!form.amount || parseFloat(form.amount) <= 0) {
      alert('Please enter a valid positive amount');
      return;
    }
    try {
      setSubmitting(true);
      const res = await authFetch('/api/expenses', {
        method: 'POST',
        body: JSON.stringify(form)
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to add expense');
        return;
      }
      setForm(prev => ({ ...prev, amount: '', description: '' }));
      if (form.date === selectedDate) {
        fetchExpenses();
      } else {
        setSelectedDate(form.date);
      }
    } catch (err) {
      console.error(err);
      alert('Error adding expense');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this expense record?')) return;
    try {
      const res = await authFetch(`/api/expenses/${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchExpenses();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to delete expense');
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Add Daily Expense Form */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs h-fit">
        <div className="flex items-center gap-2 mb-4">
          <Plus className="w-5 h-5 text-orange-600" />
          <h3 className="font-extrabold text-sm text-slate-900">Add Daily Expense</h3>
        </div>

        <form onSubmit={handleAddExpense} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Date</label>
            <input
              type="date"
              required
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
            >
              {EXPENSE_CATEGORIES.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Amount ({currency})</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="e.g. 1500"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Description / Note</label>
            <textarea
              rows={2}
              placeholder="e.g. Fresh vegetables from market"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold cursor-pointer transition disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save Expense'}
          </button>
        </form>
      </div>

      {/* Expense List & Summary */}
      <div className="lg:col-span-2 space-y-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-orange-600" />
            <div>
              <h3 className="font-extrabold text-sm text-slate-900">Daily Expenses Log</h3>
              <p className="text-xs text-slate-500">
                Total for {selectedDate || 'All Dates'}:{' '}
                <span className="font-black text-rose-600">{currency} {totalAmount.toFixed(2)}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-slate-400" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs"
            />
            {selectedDate && (
              <button
                onClick={() => setSelectedDate('')}
                className="text-xs text-slate-500 hover:text-slate-800 px-2 py-1 cursor-pointer"
              >
                Show All
              </button>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Added By</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">Loading expenses...</td>
                  </tr>
                ) : expenses.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      No expenses recorded for {selectedDate || 'the selected filter'}.
                    </td>
                  </tr>
                ) : (
                  expenses.map(exp => (
                    <tr key={exp.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 text-slate-600 font-mono">{exp.date}</td>
                      <td className="py-3 px-4 font-bold text-slate-800">{exp.category}</td>
                      <td className="py-3 px-4 text-slate-600">{exp.description || '—'}</td>
                      <td className="py-3 px-4 text-slate-500">{exp.created_by}</td>
                      <td className="py-3 px-4 text-right font-black text-rose-600">
                        {currency} {parseFloat(exp.amount).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => handleDelete(exp.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
                          title="Delete Expense"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
