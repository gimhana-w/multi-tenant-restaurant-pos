const express = require('express');
const router = express.Router();
const { run, get, all } = require('../db');
const { authenticate } = require('../middleware/auth');

const requireAdminOrManager = (req, res, next) => {
  if (req.user && (req.user.role_name === 'admin' || req.user.role_name === 'manager')) {
    return next();
  }
  return res.status(403).json({ error: 'Admin or Manager privileges required' });
};

// GET /api/payments/due - List all unpaid Pay Later orders and total due
router.get('/due', authenticate, requireAdminOrManager, async (req, res) => {
  try {
    const { date, search } = req.query;
    let query = `
      SELECT o.*, u.full_name as cashier_name
      FROM orders o
      JOIN users u ON o.user_id = u.id
      WHERE o.pay_later = 1 AND o.status != 'voided' AND o.tenant_id = ?
    `;
    const params = [req.user.tenant_id];

    if (date) {
      query += ` AND DATE(o.created_at) = DATE(?)`;
      params.push(date);
    }
    if (search && search.trim()) {
      query += ` AND (LOWER(COALESCE(o.customer_name, '')) LIKE LOWER(?) OR LOWER(o.order_number) LIKE LOWER(?))`;
      params.push(`%${search.trim()}%`, `%${search.trim()}%`);
    }

    query += ` ORDER BY o.created_at DESC, o.id DESC`;

    const orders = await all(query, params);
    const filteredTotalDue = orders.reduce((sum, o) => sum + parseFloat(o.due_amount || o.total_amount || 0), 0);

    const allTimeRow = await get(
      `SELECT COALESCE(SUM(due_amount), 0) as total_due, COUNT(*) as pending_count
       FROM orders
       WHERE pay_later = 1 AND status != 'voided' AND tenant_id = ?`,
      [req.user.tenant_id]
    );

    res.json({
      orders,
      filtered_total_due: filteredTotalDue,
      total_due_all_time: parseFloat(allTimeRow?.total_due || 0),
      pending_count: allTimeRow?.pending_count || 0
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch due payments' });
  }
});

// POST /api/payments/settle - Settle (full or partial) one or more Pay Later orders
router.post('/settle', authenticate, requireAdminOrManager, async (req, res) => {
  try {
    const { order_ids, order_id, payment_method = 'cash', bank_name, transfer_ref, paid_amount } = req.body;
    const ids = Array.isArray(order_ids) ? order_ids : (order_id ? [order_id] : []);

    if (ids.length === 0) {
      return res.status(400).json({ error: 'At least one order ID is required to settle' });
    }

    if (!['cash', 'online_transfer'].includes(payment_method)) {
      return res.status(400).json({ error: 'Invalid payment method' });
    }

    // Fetch all matching pending orders first
    const pendingOrders = [];
    for (const id of ids) {
      const order = await get(
        `SELECT * FROM orders WHERE id = ? AND pay_later = 1 AND status != 'voided' AND tenant_id = ?`,
        [id, req.user.tenant_id]
      );
      if (order) pendingOrders.push(order);
    }

    if (pendingOrders.length === 0) {
      return res.status(404).json({ error: 'No pending Pay Later orders found for the given IDs' });
    }

    const totalDue = pendingOrders.reduce((sum, o) => sum + parseFloat(o.due_amount || o.total_amount || 0), 0);
    let remainingToApply = paid_amount !== undefined && paid_amount !== null && paid_amount !== ''
      ? parseFloat(paid_amount)
      : totalDue;

    if (isNaN(remainingToApply) || remainingToApply <= 0) {
      return res.status(400).json({ error: 'Payment amount must be greater than 0' });
    }
    if (remainingToApply > totalDue + 0.01) {
      return res.status(400).json({ error: `Payment amount cannot exceed total due (${totalDue.toFixed(2)})` });
    }

    const activeShift = await get(
      `SELECT id FROM shifts WHERE user_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1`,
      [req.user.id]
    );

    let settledCount = 0;
    let totalApplied = 0;

    for (const order of pendingOrders) {
      if (remainingToApply <= 0.001) break;

      const orderDue = parseFloat(order.due_amount || order.total_amount || 0);
      const applyAmount = Math.min(orderDue, remainingToApply);
      const newDue = Math.max(0, parseFloat((orderDue - applyAmount).toFixed(2)));
      const isFullyPaid = newDue <= 0.01;

      await run(
        `INSERT INTO payments
         (tenant_id, order_id, payment_method, amount, cash_received, change_returned, bank_name, transfer_ref, transfer_verified)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          req.user.tenant_id,
          order.id,
          payment_method,
          applyAmount,
          payment_method === 'cash' ? applyAmount : null,
          payment_method === 'cash' ? 0 : null,
          payment_method === 'online_transfer' ? (bank_name || 'Bank Transfer') : null,
          payment_method === 'online_transfer' ? (transfer_ref || 'Due Settlement') : null
        ]
      );

      if (isFullyPaid) {
        await run(
          `UPDATE orders
           SET pay_later = 0, due_amount = 0, status = 'completed', settled_at = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [order.id]
        );
      } else {
        await run(
          `UPDATE orders
           SET pay_later = 1, due_amount = ?
           WHERE id = ?`,
          [newDue, order.id]
        );
      }

      if (activeShift) {
        if (payment_method === 'cash') {
          await run(`UPDATE shifts SET total_sales_cash = total_sales_cash + ? WHERE id = ?`, [applyAmount, activeShift.id]);
        } else {
          await run(`UPDATE shifts SET total_sales_online = total_sales_online + ? WHERE id = ?`, [applyAmount, activeShift.id]);
        }
      }

      await run(
        `INSERT INTO audit_logs (tenant_id, user_id, action, details) VALUES (?, ?, 'SETTLE_DUE', ?)`,
        [
          req.user.tenant_id,
          req.user.id,
          `Paid ${applyAmount.toFixed(2)} for Order ${order.order_number} (${order.customer_name || 'Walk-in'}) via ${payment_method}. Remaining due: ${isFullyPaid ? '0.00 (Settled)' : newDue.toFixed(2)}`
        ]
      );

      settledCount += 1;
      totalApplied += applyAmount;
      remainingToApply = Math.max(0, remainingToApply - applyAmount);
    }

    const remainingTotalDue = Math.max(0, totalDue - totalApplied);

    res.json({
      success: true,
      settled_count: settledCount,
      settled_amount: totalApplied,
      remaining_due: remainingTotalDue,
      message: remainingTotalDue > 0.01
        ? `Recorded payment of ${totalApplied.toFixed(2)}. Remaining due balance: ${remainingTotalDue.toFixed(2)}`
        : `Settled ${settledCount} order(s) totaling ${totalApplied.toFixed(2)}`
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to settle due payment(s)' });
  }
});

module.exports = router;
