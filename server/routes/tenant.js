const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { run, get, all, seedTenantDefaults } = require('../db');
const { JWT_SECRET, authenticate, getUserPermissions } = require('../middleware/auth');

// Public: Register a new restaurant tenant + admin account (starts 7-day free trial)
router.post('/register', async (req, res) => {
  try {
    const { business_name, owner_name, phone, email, username, password, pin } = req.body;

    if (!business_name || !owner_name || !email || !username || !password) {
      return res.status(400).json({ error: 'Business name, owner name, email, username, and password are required' });
    }
    if (password.length < 4) {
      return res.status(400).json({ error: 'Password must be at least 4 characters' });
    }

    const existingEmail = await get('SELECT id FROM tenants WHERE LOWER(email) = LOWER(?)', [email.trim()]);
    if (existingEmail) {
      return res.status(400).json({ error: 'An account with this email already exists' });
    }

    const existingUser = await get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [username.trim()]);
    if (existingUser) {
      return res.status(400).json({ error: 'Username is already taken. Please choose another.' });
    }

    // 7-day free trial
    const trialEnds = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');
    const tenantResult = await run(
      `INSERT INTO tenants (business_name, owner_name, phone, email, plan_name, status, trial_ends_at, monthly_price)
       VALUES (?, ?, ?, ?, 'Trial', 'trial', ?, 2500)`,
      [business_name.trim(), owner_name.trim(), (phone || '').trim(), email.trim(), trialEnds]
    );
    const tenantId = tenantResult.lastID;

    // Seed default settings and starter categories for this restaurant
    await seedTenantDefaults(tenantId, business_name.trim(), (phone || '').trim());

    // Create Admin user for this tenant
    const hash = await bcrypt.hash(password, 10);
    const adminPin = (pin && pin.trim()) ? pin.trim() : '9999';
    const userResult = await run(
      `INSERT INTO users (tenant_id, username, full_name, password_hash, role_id, pin, is_active)
       VALUES (?, ?, ?, ?, 1, ?, 1)`,
      [tenantId, username.trim(), owner_name.trim(), hash, adminPin]
    );

    const permissions = await getUserPermissions(userResult.lastID, 1, 'admin');
    const token = jwt.sign(
      { userId: userResult.lastID, username: username.trim(), role: 'admin', tenant_id: tenantId },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    const tenant = await get('SELECT * FROM tenants WHERE id = ?', [tenantId]);

    res.json({
      success: true,
      token,
      user: {
        id: userResult.lastID,
        username: username.trim(),
        full_name: owner_name.trim(),
        role: 'admin',
        role_name: 'admin',
        role_id: 1,
        tenant_id: tenantId,
        permissions
      },
      tenant: {
        ...tenant,
        days_remaining: 7
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to register restaurant account' });
  }
});

// Authenticated: Submit subscription renewal payment reference
router.post('/subscribe', authenticate, async (req, res) => {
  try {
    if (!req.user.tenant_id) {
      return res.status(400).json({ error: 'No tenant associated with this user' });
    }
    const { months = 1, transfer_ref, note } = req.body;
    const monthsInt = parseInt(months) || 1;
    if (monthsInt < 1 || monthsInt > 24) {
      return res.status(400).json({ error: 'Months must be between 1 and 24' });
    }
    if (!transfer_ref || !transfer_ref.trim()) {
      return res.status(400).json({ error: 'Bank transfer reference number is required' });
    }

    const tenant = await get('SELECT * FROM tenants WHERE id = ?', [req.user.tenant_id]);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const amount = monthsInt * parseFloat(tenant.monthly_price || 2500);

    const result = await run(
      `INSERT INTO subscription_payments (tenant_id, amount, months, payment_method, transfer_ref, status, note)
       VALUES (?, ?, ?, 'bank_transfer', ?, 'pending', ?)`,
      [tenant.id, amount, monthsInt, transfer_ref.trim(), note ? note.trim() : null]
    );

    const payment = await get('SELECT * FROM subscription_payments WHERE id = ?', [result.lastID]);
    res.json({
      success: true,
      payment,
      message: 'Renewal payment submitted! Super Admin will verify and activate your subscription shortly.'
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to submit subscription payment' });
  }
});

// Authenticated: Get current tenant subscription status & payment history
router.get('/status', authenticate, async (req, res) => {
  try {
    if (!req.user.tenant_id) {
      return res.json({ tenant: null, payments: [] });
    }
    const tenant = await get('SELECT * FROM tenants WHERE id = ?', [req.user.tenant_id]);
    const payments = await all(
      `SELECT * FROM subscription_payments WHERE tenant_id = ? ORDER BY submitted_at DESC LIMIT 20`,
      [req.user.tenant_id]
    );
    res.json({ tenant, payments });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch subscription status' });
  }
});

module.exports = router;
