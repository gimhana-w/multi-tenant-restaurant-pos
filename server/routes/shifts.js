const express = require('express');
const router = express.Router();
const { run, get, all } = require('../db');
const { authenticate, requirePermission } = require('../middleware/auth');

// Get current open shift for user
router.get('/current', authenticate, async (req, res) => {
  try {
    const shift = await get(
      `SELECT s.*, u.full_name as cashier_name 
       FROM shifts s 
       JOIN users u ON s.user_id = u.id 
       WHERE s.user_id = ? AND s.status = 'open' 
       ORDER BY s.id DESC LIMIT 1`,
      [req.user.id]
    );

    if (!shift) {
      return res.json({ active_shift: null });
    }

    const pettyCash = await all(
      `SELECT * FROM shift_transactions WHERE shift_id = ? ORDER BY id DESC`,
      [shift.id]
    );

    res.json({
      active_shift: {
        ...shift,
        transactions: pettyCash
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch current shift' });
  }
});

// Open a new shift
router.post('/open', authenticate, requirePermission('allow_shift_open_close'), async (req, res) => {
  try {
    const { opening_float = 0, notes } = req.body;

    // Check if user already has an open shift
    const existing = await get(
      `SELECT id FROM shifts WHERE user_id = ? AND status = 'open'`,
      [req.user.id]
    );
    if (existing) {
      return res.status(400).json({ error: 'You already have an open shift. Please close it first.' });
    }

    const result = await run(
      `INSERT INTO shifts (tenant_id, user_id, opening_float, notes, status) VALUES (?, ?, ?, ?, 'open')`,
      [req.user.tenant_id, req.user.id, parseFloat(opening_float), notes || null]
    );

    res.json({
      success: true,
      shift_id: result.lastID,
      opening_float: parseFloat(opening_float)
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to open shift' });
  }
});

// Record petty cash in / out
router.post('/petty-cash', authenticate, requirePermission('allow_petty_cash'), async (req, res) => {
  try {
    const { shift_id, type, amount, reason } = req.body;
    if (!shift_id || !type || !amount || !reason) {
      return res.status(400).json({ error: 'Shift ID, type (pay_in/pay_out), amount, and reason are required' });
    }

    const result = await run(
      `INSERT INTO shift_transactions (shift_id, user_id, type, amount, reason) VALUES (?, ?, ?, ?, ?)`,
      [shift_id, req.user.id, type, parseFloat(amount), reason.trim()]
    );

    res.json({ success: true, id: result.lastID });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to record petty cash transaction' });
  }
});

// Get shift summary calculation
router.get('/:id/summary', authenticate, async (req, res) => {
  try {
    const shift = await get(
      `SELECT s.*, u.full_name as cashier_name 
       FROM shifts s 
       JOIN users u ON s.user_id = u.id 
       WHERE s.id = ? AND s.tenant_id = ?`,
      [req.params.id, req.user.tenant_id]
    );

    if (!shift) return res.status(404).json({ error: 'Shift not found' });

    // Petty cash transactions
    const transactions = await all('SELECT * FROM shift_transactions WHERE shift_id = ?', [shift.id]);
    let totalPayIn = 0;
    let totalPayOut = 0;
    for (const t of transactions) {
      if (t.type === 'pay_in') totalPayIn += t.amount;
      if (t.type === 'pay_out') totalPayOut += t.amount;
    }

    // Orders summary
    const ordersCount = await get(
      `SELECT COUNT(*) as total_orders FROM orders WHERE shift_id = ? AND status = 'completed'`,
      [shift.id]
    );

    // Online bank breakdown
    const onlineBreakdown = await all(
      `SELECT p.bank_name, SUM(p.amount) as total_amount, COUNT(*) as count 
       FROM payments p 
       JOIN orders o ON p.order_id = o.id 
       WHERE o.shift_id = ? AND o.status = 'completed' AND p.payment_method = 'online_transfer' 
       GROUP BY p.bank_name`,
      [shift.id]
    );

    const expectedCashInDrawer = shift.opening_float + shift.total_sales_cash + totalPayIn - totalPayOut;

    // Check if user is allowed to see the expected cash before blind closing
    const canViewExpected = req.user.role_name === 'admin' || req.user.permissions.includes('allow_view_shift_summary');

    res.json({
      shift_id: shift.id,
      cashier_name: shift.cashier_name,
      start_time: shift.start_time,
      opening_float: shift.opening_float,
      total_sales_cash: shift.total_sales_cash,
      total_sales_online: shift.total_sales_online,
      total_sales_overall: shift.total_sales_cash + shift.total_sales_online,
      total_orders: ordersCount ? ordersCount.total_orders : 0,
      total_pay_in: totalPayIn,
      total_pay_out: totalPayOut,
      online_breakdown: onlineBreakdown,
      expected_cash_in_drawer: canViewExpected ? expectedCashInDrawer : null,
      can_view_expected: canViewExpected,
      transactions
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch shift summary' });
  }
});

// Close shift
router.post('/:id/close', authenticate, requirePermission('allow_shift_open_close'), async (req, res) => {
  try {
    const { closing_cash_actual, notes } = req.body;
    if (closing_cash_actual === undefined) {
      return res.status(400).json({ error: 'Actual physical cash counted is required' });
    }

    const shift = await get('SELECT * FROM shifts WHERE id = ? AND tenant_id = ?', [req.params.id, req.user.tenant_id]);
    if (!shift) return res.status(404).json({ error: 'Shift not found' });
    if (shift.status === 'closed') return res.status(400).json({ error: 'Shift is already closed' });

    // Calculate expected cash in drawer
    const transactions = await all('SELECT * FROM shift_transactions WHERE shift_id = ?', [shift.id]);
    let totalPayIn = 0;
    let totalPayOut = 0;
    for (const t of transactions) {
      if (t.type === 'pay_in') totalPayIn += t.amount;
      if (t.type === 'pay_out') totalPayOut += t.amount;
    }

    const expectedCash = shift.opening_float + shift.total_sales_cash + totalPayIn - totalPayOut;
    const actualCash = parseFloat(closing_cash_actual);
    const variance = actualCash - expectedCash; // positive = excess, negative = shortage

    await run(
      `UPDATE shifts 
       SET status = 'closed', end_time = CURRENT_TIMESTAMP, 
           closing_cash_actual = ?, closing_cash_expected = ?, cash_variance = ?, notes = ? 
       WHERE id = ?`,
      [actualCash, expectedCash, variance, notes || null, shift.id]
    );

    res.json({
      success: true,
      closing_cash_actual: actualCash,
      closing_cash_expected: expectedCash,
      cash_variance: variance,
      status: 'closed'
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to close shift' });
  }
});

module.exports = router;
