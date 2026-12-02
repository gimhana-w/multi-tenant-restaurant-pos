const express = require('express');
const router = express.Router();
const { run, get, all } = require('../db');
const { authenticate } = require('../middleware/auth');

const requireAdmin = (req, res, next) => {
  if (req.user && req.user.role_name === 'admin') {
    return next();
  }
  return res.status(403).json({ error: 'Administrative privileges required' });
};

// GET /api/expenses - List daily expenses
router.get('/', authenticate, requireAdmin, async (req, res) => {
  try {
    const { date, start_date, end_date, category } = req.query;
    let query = `SELECT * FROM expenses WHERE tenant_id = ?`;
    const params = [req.user.tenant_id];

    if (date) {
      query += ` AND DATE(date) = DATE(?)`;
      params.push(date);
    } else if (start_date && end_date) {
      query += ` AND DATE(date) BETWEEN DATE(?) AND DATE(?)`;
      params.push(start_date, end_date);
    }

    if (category && category !== 'all') {
      query += ` AND category = ?`;
      params.push(category);
    }

    query += ` ORDER BY date DESC, id DESC`;

    const expenses = await all(query, params);
    const totalAmount = expenses.reduce((sum, e) => sum + parseFloat(e.amount || 0), 0);

    res.json({
      expenses,
      total_amount: totalAmount
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch expenses' });
  }
});

// POST /api/expenses - Add a daily expense
router.post('/', authenticate, requireAdmin, async (req, res) => {
  try {
    const { date, amount, category, description } = req.body;
    const parsedAmount = parseFloat(amount);

    if (!date || isNaN(parsedAmount) || parsedAmount <= 0 || !category) {
      return res.status(400).json({ error: 'Valid date, positive amount, and category are required' });
    }

    const createdBy = req.user.full_name || req.user.username || 'Admin';
    const result = await run(
      `INSERT INTO expenses (tenant_id, date, amount, category, description, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.user.tenant_id, date, parsedAmount, category.trim(), description ? description.trim() : '', createdBy]
    );

    const created = await get(`SELECT * FROM expenses WHERE id = ?`, [result.lastID]);
    res.json({ success: true, expense: created });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to add expense' });
  }
});

// DELETE /api/expenses/:id - Delete an expense
router.delete('/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    const existing = await get(`SELECT * FROM expenses WHERE id = ? AND tenant_id = ?`, [req.params.id, req.user.tenant_id]);
    if (!existing) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    await run(`DELETE FROM expenses WHERE id = ? AND tenant_id = ?`, [req.params.id, req.user.tenant_id]);
    res.json({ success: true, message: 'Expense deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete expense' });
  }
});

module.exports = router;
