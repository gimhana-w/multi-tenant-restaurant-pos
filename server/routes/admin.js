const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { run, get, all } = require('../db');
const { authenticate, requirePermission, JWT_SECRET } = require('../middleware/auth');

// Require admin or specific permissions
const requireAdmin = (req, res, next) => {
  if (req.user && req.user.role_name === 'admin') {
    return next();
  }
  return res.status(403).json({ error: 'Administrative privileges required' });
};

// ==========================================
// 1. ACCESS CONTROLLER & FUNCTION ALLOWANCE
// ==========================================

// Get all permissions and roles
router.get('/access-control/matrix', authenticate, requireAdmin, async (req, res) => {
  try {
    const permissions = await all('SELECT * FROM permissions ORDER BY category, name');
    const roles = await all("SELECT * FROM roles WHERE name != 'super_admin'");
    const rolePermissions = await all('SELECT * FROM role_permissions');

    // Group permissions by category
    const grouped = {};
    for (const p of permissions) {
      if (!grouped[p.category]) grouped[p.category] = [];
      grouped[p.category].push(p);
    }

    // Map permissions by role
    const roleMatrix = {};
    for (const r of roles) {
      roleMatrix[r.id] = rolePermissions
        .filter(rp => rp.role_id === r.id)
        .map(rp => rp.permission_code);
    }

    res.json({
      permissions,
      grouped_permissions: grouped,
      roles,
      role_matrix: roleMatrix
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch access matrix' });
  }
});

// Update permissions for a role (Function Allowance matrix)
router.put('/access-control/roles/:roleId', authenticate, requireAdmin, async (req, res) => {
  try {
    const { permissions } = req.body; // array of permission_code strings
    const roleId = req.params.roleId;

    if (!Array.isArray(permissions)) {
      return res.status(400).json({ error: 'Permissions must be an array of codes' });
    }

    // Clear existing
    await run('DELETE FROM role_permissions WHERE role_id = ?', [roleId]);

    // Insert new
    for (const code of permissions) {
      await run('INSERT INTO role_permissions (role_id, permission_code) VALUES (?, ?)', [roleId, code]);
    }

    res.json({ success: true, message: 'Role permissions updated successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update role permissions' });
  }
});

// Get all users with their roles and custom permission overrides
router.get('/users', authenticate, requireAdmin, async (req, res) => {
  try {
    const users = await all(
      `SELECT u.id, u.username, u.full_name, u.role_id, u.pin, u.is_active, u.created_at, r.name as role_name 
       FROM users u 
       JOIN roles r ON u.role_id = r.id 
       WHERE u.tenant_id = ?
       ORDER BY u.id ASC`,
      [req.user.tenant_id]
    );

    const overrides = await all('SELECT * FROM user_permissions_override');

    const usersWithOverrides = users.map(u => ({
      ...u,
      overrides: overrides.filter(o => o.user_id === u.id)
    }));

    res.json(usersWithOverrides);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// Create new user (Cashier or Manager)
router.post('/users', authenticate, requireAdmin, async (req, res) => {
  try {
    const { username, full_name, password, role_id, pin } = req.body;
    if (!username || !full_name || !password || !role_id || !pin) {
      return res.status(400).json({ error: 'All fields (username, full name, password, role, 4-digit PIN) are required' });
    }

    const existing = await get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [username.trim()]);
    if (existing) {
      return res.status(400).json({ error: 'Username already exists' });
    }

    const hash = await bcrypt.hash(password, 10);
    const result = await run(
      'INSERT INTO users (tenant_id, username, full_name, password_hash, role_id, pin, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)',
      [req.user.tenant_id, username.trim(), full_name.trim(), hash, parseInt(role_id), pin.trim()]
    );

    res.json({ success: true, id: result.lastID });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create user' });
  }
});

// Update user details & status
router.put('/users/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    const { full_name, role_id, pin, is_active, password } = req.body;
    const userId = req.params.id;

    if (password && password.trim() !== '') {
      const hash = await bcrypt.hash(password, 10);
      await run('UPDATE users SET password_hash = ? WHERE id = ? AND tenant_id = ?', [hash, userId, req.user.tenant_id]);
    }

    await run(
      `UPDATE users 
       SET full_name = COALESCE(?, full_name), 
           role_id = COALESCE(?, role_id), 
           pin = COALESCE(?, pin), 
           is_active = COALESCE(?, is_active) 
       WHERE id = ? AND tenant_id = ?`,
      [full_name, role_id, pin, is_active, userId, req.user.tenant_id]
    );

    res.json({ success: true, message: 'User updated' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update user' });
  }
});

// Set user-specific permission overrides (Allows granting or revoking specific function per cashier)
router.put('/users/:id/permissions', authenticate, requireAdmin, async (req, res) => {
  try {
    const { overrides } = req.body; // array of { permission_code, allowed: 1 or 0 }
    const userId = req.params.id;

    const targetUser = await get('SELECT id FROM users WHERE id = ? AND tenant_id = ?', [userId, req.user.tenant_id]);
    if (!targetUser) return res.status(404).json({ error: 'User not found' });

    await run('DELETE FROM user_permissions_override WHERE user_id = ?', [userId]);

    if (Array.isArray(overrides)) {
      for (const o of overrides) {
        await run(
          'INSERT INTO user_permissions_override (user_id, permission_code, allowed) VALUES (?, ?, ?)',
          [userId, o.permission_code, o.allowed ? 1 : 0]
        );
      }
    }

    res.json({ success: true, message: 'User overrides updated' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update user permissions' });
  }
});

// ==========================================
// 2. SYSTEM SETTINGS & FUTURE FEATURE TOGGLES
// ==========================================

// Get all system settings and feature toggles (tenant-scoped if authenticated, generic defaults otherwise)
router.get('/settings', async (req, res) => {
  try {
    let tenantId = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const decoded = jwt.verify(authHeader.split(' ')[1], JWT_SECRET);
        tenantId = decoded.tenant_id || null;
      } catch {
        // ignore invalid token for public settings check
      }
    }

    if (!tenantId) {
      return res.json({
        restaurant_name: 'Restaurant Cashier POS',
        currency_symbol: 'Rs.',
        tax_percentage: '0',
        bank_transfer_options: []
      });
    }

    const rows = await all('SELECT * FROM system_settings WHERE tenant_id = ?', [tenantId]);
    const settings = {};
    for (const r of rows) {
      if (r.key === 'bank_transfer_options') {
        try {
          settings[r.key] = JSON.parse(r.value);
        } catch {
          settings[r.key] = [];
        }
      } else {
        settings[r.key] = r.value;
      }
    }
    res.json(settings);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch settings' });
  }
});

// Update system settings & future feature toggles
router.put('/settings', authenticate, requireAdmin, async (req, res) => {
  try {
    const updates = req.body; // object with key-value pairs
    for (const [key, val] of Object.entries(updates)) {
      const stringValue = typeof val === 'object' ? JSON.stringify(val) : String(val);
      await run(
        `INSERT INTO system_settings (tenant_id, key, value) VALUES (?, ?, ?) 
         ON CONFLICT(tenant_id, key) DO UPDATE SET value = excluded.value`,
        [req.user.tenant_id, key, stringValue]
      );
    }
    res.json({ success: true, message: 'Settings and feature allowances updated successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update settings' });
  }
});

// ==========================================
// 3. REPORTS & TRANSFER RECONCILIATION
// ==========================================

// Daily sales summary
router.get('/reports/daily-sales', authenticate, requirePermission('allow_view_reports'), async (req, res) => {
  try {
    const { start_date, end_date } = req.query;
    let dateFilter = `DATE(o.created_at) = DATE('now', 'localtime')`;
    const params = [req.user.tenant_id];

    if (start_date && end_date) {
      dateFilter = `DATE(o.created_at) BETWEEN DATE(?) AND DATE(?)`;
      params.push(start_date, end_date);
    } else if (start_date) {
      dateFilter = `DATE(o.created_at) = DATE(?)`;
      params.push(start_date);
    }

    // Totals
    const totals = await get(
      `SELECT 
        COUNT(*) as total_orders,
        COALESCE(SUM(total_amount), 0) as gross_sales,
        COALESCE(SUM(discount_amount), 0) as total_discounts,
        COALESCE(SUM(tax_amount), 0) as total_tax
       FROM orders o
       WHERE o.tenant_id = ? AND ${dateFilter} AND o.status = 'completed'`,
      params
    );

    // Payments breakdown
    const paymentBreakdown = await all(
      `SELECT p.payment_method, p.bank_name, SUM(p.amount) as total_amount, COUNT(*) as count 
       FROM payments p 
       JOIN orders o ON p.order_id = o.id 
       WHERE o.tenant_id = ? AND ${dateFilter} AND o.status = 'completed'
       GROUP BY p.payment_method, p.bank_name`,
      params
    );

    // Top selling dishes
    const topItems = await all(
      `SELECT oi.product_name, SUM(oi.quantity) as total_qty, SUM(oi.total_price) as total_revenue
       FROM order_items oi
       JOIN orders o ON oi.order_id = o.id
       WHERE o.tenant_id = ? AND ${dateFilter} AND o.status = 'completed'
       GROUP BY oi.product_name
       ORDER BY total_qty DESC
       LIMIT 10`,
      params
    );

    res.json({
      totals,
      payment_breakdown: paymentBreakdown,
      top_items: topItems
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch sales reports' });
  }
});

// Online Transfer Reconciliation List (To match with bank statement)
router.get('/reports/transfers', authenticate, requirePermission('allow_view_reports'), async (req, res) => {
  try {
    const { date, bank, search } = req.query;
    let query = `
      SELECT p.id as payment_id, p.amount, p.bank_name, p.transfer_ref, p.created_at,
             o.id as order_id, o.order_number, o.total_amount as order_total,
             u.full_name as cashier_name
      FROM payments p
      JOIN orders o ON p.order_id = o.id
      JOIN users u ON o.user_id = u.id
      WHERE p.payment_method = 'online_transfer' AND o.status = 'completed' AND o.tenant_id = ?
    `;
    const params = [req.user.tenant_id];

    if (date) {
      query += ` AND DATE(p.created_at) = DATE(?)`;
      params.push(date);
    }
    if (bank) {
      query += ` AND p.bank_name = ?`;
      params.push(bank);
    }
    if (search) {
      query += ` AND (p.transfer_ref LIKE ? OR o.order_number LIKE ?)`;
      params.push(`%${search}%`, `%${search}%`);
    }

    query += ` ORDER BY p.id DESC LIMIT 100`;

    const transfers = await all(query, params);
    res.json(transfers);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch transfers' });
  }
});

module.exports = router;
