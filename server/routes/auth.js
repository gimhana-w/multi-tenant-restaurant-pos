const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { get, all, run } = require('../db');
const { JWT_SECRET, authenticate, getUserPermissions } = require('../middleware/auth');

async function getTenantSummary(tenantId) {
  if (!tenantId) return null;
  const tenant = await get('SELECT * FROM tenants WHERE id = ?', [tenantId]);
  if (!tenant) return null;

  const endStr = tenant.status === 'trial' ? tenant.trial_ends_at : tenant.subscription_ends_at;
  let daysRemaining = null;
  let status = tenant.status;
  if (endStr) {
    const diffMs = new Date(endStr).getTime() - Date.now();
    daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    if (daysRemaining <= 0 && (status === 'trial' || status === 'active')) {
      status = 'expired';
      await run(`UPDATE tenants SET status = 'expired' WHERE id = ?`, [tenant.id]);
    }
  }
  return {
    id: tenant.id,
    business_name: tenant.business_name,
    plan_name: tenant.plan_name,
    status,
    trial_ends_at: tenant.trial_ends_at,
    subscription_ends_at: tenant.subscription_ends_at,
    monthly_price: tenant.monthly_price,
    days_remaining: daysRemaining !== null ? Math.max(0, daysRemaining) : null
  };
}

// Standard Login (Username & Password)
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password required' });
    }

    const user = await get(
      `SELECT u.*, r.name as role_name 
       FROM users u 
       JOIN roles r ON u.role_id = r.id 
       WHERE LOWER(u.username) = LOWER(?) AND u.is_active = 1`,
      [username.trim()]
    );

    if (!user) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const permissions = await getUserPermissions(user.id, user.role_id, user.role_name);
    const tenant = await getTenantSummary(user.tenant_id);
    if (tenant && tenant.status === 'suspended') {
      return res.status(403).json({ error: 'Your restaurant account is suspended. Please contact support.' });
    }

    const token = jwt.sign(
      { userId: user.id, username: user.username, role: user.role_name, tenant_id: user.tenant_id },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        role: user.role_name,
        role_name: user.role_name,
        role_id: user.role_id,
        tenant_id: user.tenant_id,
        permissions
      },
      tenant
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error during login' });
  }
});

// Quick PIN Login (Touch-friendly for cashiers)
router.post('/pin-login', async (req, res) => {
  try {
    const { pin } = req.body;
    if (!pin) {
      return res.status(400).json({ error: 'PIN required' });
    }

    const user = await get(
      `SELECT u.*, r.name as role_name 
       FROM users u 
       JOIN roles r ON u.role_id = r.id 
       WHERE u.pin = ? AND u.is_active = 1`,
      [pin.trim()]
    );

    if (!user) {
      return res.status(401).json({ error: 'Invalid PIN' });
    }

    const permissions = await getUserPermissions(user.id, user.role_id, user.role_name);
    const tenant = await getTenantSummary(user.tenant_id);
    if (tenant && tenant.status === 'suspended') {
      return res.status(403).json({ error: 'Your restaurant account is suspended. Please contact support.' });
    }

    const token = jwt.sign(
      { userId: user.id, username: user.username, role: user.role_name, tenant_id: user.tenant_id },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        role: user.role_name,
        role_name: user.role_name,
        role_id: user.role_id,
        tenant_id: user.tenant_id,
        permissions
      },
      tenant
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error during PIN login' });
  }
});

// Manager/Admin PIN Verification (For inline cashier approval of voids/discounts)
router.post('/verify-manager-pin', authenticate, async (req, res) => {
  try {
    const { pin, required_permission } = req.body;
    if (!pin) {
      return res.status(400).json({ error: 'Manager PIN required' });
    }

    const manager = await get(
      `SELECT u.*, r.name as role_name 
       FROM users u 
       JOIN roles r ON u.role_id = r.id 
       WHERE u.pin = ? AND u.is_active = 1 AND u.tenant_id = ?`,
      [pin.trim(), req.user.tenant_id]
    );

    if (!manager) {
      return res.status(401).json({ error: 'Invalid PIN' });
    }

    const permissions = await getUserPermissions(manager.id, manager.role_id, manager.role_name);
    const isAllowed = manager.role_name === 'admin' || (required_permission ? permissions.includes(required_permission) : true);

    if (!isAllowed) {
      return res.status(403).json({ error: 'This PIN holder does not have authorization for this action' });
    }

    res.json({
      success: true,
      manager: {
        id: manager.id,
        full_name: manager.full_name,
        role: manager.role_name
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error verifying manager PIN' });
  }
});

// Get Current User Profile & Effective Permissions
router.get('/me', authenticate, async (req, res) => {
  try {
    // Check if user has an active shift
    const activeShift = await get(
      `SELECT * FROM shifts WHERE user_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1`,
      [req.user.id]
    );
    const tenant = await getTenantSummary(req.user.tenant_id);

    res.json({
      user: {
        ...req.user,
        role: req.user.role_name
      },
      active_shift: activeShift || null,
      tenant
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error fetching user profile' });
  }
});

module.exports = router;
