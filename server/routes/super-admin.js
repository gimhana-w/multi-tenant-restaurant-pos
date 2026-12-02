const express = require('express');
const router = express.Router();
const { run, get, all } = require('../db');
const { authenticate, requireSuperAdmin } = require('../middleware/auth');

router.use(authenticate, requireSuperAdmin);

function addMonths(baseDate, months) {
  const d = new Date(baseDate);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

// GET /api/super/tenants - List all registered restaurants
router.get('/tenants', async (req, res) => {
  try {
    const tenants = await all(`
      SELECT t.*,
        (SELECT COUNT(*) FROM users u WHERE u.tenant_id = t.id) as user_count,
        (SELECT COUNT(*) FROM orders o WHERE o.tenant_id = t.id) as order_count,
        (SELECT COUNT(*) FROM subscription_payments sp WHERE sp.tenant_id = t.id AND sp.status = 'pending') as pending_payments
      FROM tenants t
      ORDER BY t.id DESC
    `);

    const enriched = tenants.map(t => {
      const endStr = t.status === 'trial' ? t.trial_ends_at : t.subscription_ends_at;
      const daysRemaining = endStr
        ? Math.max(0, Math.ceil((new Date(endStr).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
        : 0;
      return { ...t, days_remaining: daysRemaining };
    });

    res.json(enriched);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch tenants' });
  }
});

// GET /api/super/tenants/:id - Single tenant detail & payments
router.get('/tenants/:id', async (req, res) => {
  try {
    const tenant = await get('SELECT * FROM tenants WHERE id = ?', [req.params.id]);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const payments = await all(
      'SELECT * FROM subscription_payments WHERE tenant_id = ? ORDER BY submitted_at DESC',
      [req.params.id]
    );
    res.json({ tenant, payments });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch tenant details' });
  }
});

// POST /api/super/tenants/:id/activate - Activate or extend subscription (+N months)
router.post('/tenants/:id/activate', async (req, res) => {
  try {
    const { months = 1, record_payment = true, note } = req.body;
    const monthsInt = parseInt(months) || 1;
    const tenant = await get('SELECT * FROM tenants WHERE id = ?', [req.params.id]);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const now = new Date();
    const currentEnd = tenant.subscription_ends_at ? new Date(tenant.subscription_ends_at) : now;
    const baseDate = currentEnd > now ? currentEnd : now;
    const newEnd = addMonths(baseDate, monthsInt);

    await run(
      `UPDATE tenants SET status = 'active', plan_name = 'Monthly', subscription_ends_at = ? WHERE id = ?`,
      [newEnd, tenant.id]
    );

    if (record_payment) {
      const amount = monthsInt * parseFloat(tenant.monthly_price || 2500);
      await run(
        `INSERT INTO subscription_payments (tenant_id, amount, months, payment_method, transfer_ref, status, verified_at, verified_by_super_admin, note)
         VALUES (?, ?, ?, 'manual_activation', 'SUPER_ADMIN', 'verified', CURRENT_TIMESTAMP, ?, ?)`,
        [tenant.id, amount, monthsInt, req.user.id, note || `Activated for ${monthsInt} month(s) by Super Admin`]
      );
    }

    res.json({
      success: true,
      subscription_ends_at: newEnd,
      message: `${tenant.business_name} activated for ${monthsInt} month(s) until ${newEnd.slice(0, 10)}`
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to activate tenant' });
  }
});

// POST /api/super/tenants/:id/suspend - Suspend or reactivate
router.post('/tenants/:id/suspend', async (req, res) => {
  try {
    const { suspend = true } = req.body;
    const tenant = await get('SELECT * FROM tenants WHERE id = ?', [req.params.id]);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const newStatus = suspend ? 'suspended' : 'active';
    await run('UPDATE tenants SET status = ? WHERE id = ?', [newStatus, tenant.id]);

    res.json({
      success: true,
      status: newStatus,
      message: `${tenant.business_name} is now ${newStatus}`
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update tenant status' });
  }
});

// GET /api/super/payments - List subscription payment submissions
router.get('/payments', async (req, res) => {
  try {
    const { status } = req.query;
    let query = `
      SELECT sp.*, t.business_name, t.owner_name, t.email, t.phone
      FROM subscription_payments sp
      JOIN tenants t ON sp.tenant_id = t.id
      WHERE 1=1
    `;
    const params = [];
    if (status && status !== 'all') {
      query += ` AND sp.status = ?`;
      params.push(status);
    }
    query += ` ORDER BY sp.submitted_at DESC, sp.id DESC`;

    const payments = await all(query, params);
    res.json(payments);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch subscription payments' });
  }
});

// POST /api/super/payments/:id/verify - Approve payment and extend tenant subscription
router.post('/payments/:id/verify', async (req, res) => {
  try {
    const payment = await get('SELECT * FROM subscription_payments WHERE id = ?', [req.params.id]);
    if (!payment) return res.status(404).json({ error: 'Payment record not found' });
    if (payment.status === 'verified') return res.status(400).json({ error: 'Payment already verified' });

    const tenant = await get('SELECT * FROM tenants WHERE id = ?', [payment.tenant_id]);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const now = new Date();
    const currentEnd = tenant.subscription_ends_at ? new Date(tenant.subscription_ends_at) : now;
    const baseDate = currentEnd > now ? currentEnd : now;
    const newEnd = addMonths(baseDate, parseInt(payment.months || 1));

    await run(
      `UPDATE subscription_payments SET status = 'verified', verified_at = CURRENT_TIMESTAMP, verified_by_super_admin = ? WHERE id = ?`,
      [req.user.id, payment.id]
    );
    await run(
      `UPDATE tenants SET status = 'active', plan_name = 'Monthly', subscription_ends_at = ? WHERE id = ?`,
      [newEnd, tenant.id]
    );

    res.json({
      success: true,
      message: `Payment verified! ${tenant.business_name} active until ${newEnd.slice(0, 10)}`
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to verify payment' });
  }
});

// POST /api/super/payments/:id/reject - Reject payment submission
router.post('/payments/:id/reject', async (req, res) => {
  try {
    const { note } = req.body;
    const payment = await get('SELECT * FROM subscription_payments WHERE id = ?', [req.params.id]);
    if (!payment) return res.status(404).json({ error: 'Payment record not found' });

    await run(
      `UPDATE subscription_payments SET status = 'rejected', note = COALESCE(?, note), verified_at = CURRENT_TIMESTAMP, verified_by_super_admin = ? WHERE id = ?`,
      [note || 'Rejected by Super Admin', req.user.id, payment.id]
    );

    res.json({ success: true, message: 'Payment rejected' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to reject payment' });
  }
});

// GET /api/super/revenue - Summary metrics
router.get('/revenue', async (req, res) => {
  try {
    const counts = await get(`
      SELECT
        COUNT(*) as total_tenants,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_tenants,
        SUM(CASE WHEN status = 'trial' THEN 1 ELSE 0 END) as trial_tenants,
        SUM(CASE WHEN status = 'expired' THEN 1 ELSE 0 END) as expired_tenants,
        SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END) as suspended_tenants,
        COALESCE(SUM(CASE WHEN status = 'active' THEN monthly_price ELSE 0 END), 0) as monthly_recurring_revenue
      FROM tenants
    `);

    const revRow = await get(`
      SELECT
        COALESCE(SUM(CASE WHEN status = 'verified' THEN amount ELSE 0 END), 0) as total_verified_revenue,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_payments_count
      FROM subscription_payments
    `);

    res.json({
      ...counts,
      total_verified_revenue: revRow?.total_verified_revenue || 0,
      pending_payments_count: revRow?.pending_payments_count || 0
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch revenue summary' });
  }
});

module.exports = router;
