const jwt = require('jsonwebtoken');
const { get, all, run } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'restaurant_pos_secret_key_2026';

// Helper to compute effective permissions for a user
async function getUserPermissions(userId, roleId, roleName) {
  if (roleName === 'admin') {
    const allPerms = await all('SELECT code FROM permissions');
    return allPerms.map(p => p.code);
  }

  // Get base role permissions
  const rolePerms = await all(
    'SELECT permission_code FROM role_permissions WHERE role_id = ?',
    [roleId]
  );
  const permissions = new Set(rolePerms.map(r => r.permission_code));

  // Apply user-specific overrides
  const overrides = await all(
    'SELECT permission_code, allowed FROM user_permissions_override WHERE user_id = ?',
    [userId]
  );
  for (const o of overrides) {
    if (o.allowed === 1) {
      permissions.add(o.permission_code);
    } else {
      permissions.delete(o.permission_code);
    }
  }

  return Array.from(permissions);
}

// Authentication Middleware
async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: No token provided' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await get(
      `SELECT u.id, u.username, u.full_name, u.role_id, u.is_active, u.tenant_id, r.name as role_name
       FROM users u 
       JOIN roles r ON u.role_id = r.id 
       WHERE u.id = ? AND u.is_active = 1`,
      [decoded.userId]
    );

    if (!user) {
      return res.status(401).json({ error: 'User not found or account disabled' });
    }

    const permissions = await getUserPermissions(user.id, user.role_id, user.role_name);
    req.user = {
      ...user,
      permissions
    };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// Permission checking middleware
function requirePermission(permissionCode) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthenticated' });
    }
    if (req.user.role_name === 'admin' || req.user.permissions.includes(permissionCode)) {
      return next();
    }
    return res.status(403).json({
      error: `Access denied. You do not have permission: '${permissionCode}'`,
      required_permission: permissionCode
    });
  };
}

function requireSuperAdmin(req, res, next) {
  if (!req.user || req.user.role_name !== 'super_admin') {
    return res.status(403).json({ error: 'Super Admin privileges required' });
  }
  next();
}

async function requireActiveSubscription(req, res, next) {
  if (req.user && req.user.role_name === 'super_admin') {
    return next();
  }
  if (!req.user || !req.user.tenant_id) {
    return res.status(403).json({ error: 'No restaurant tenant associated with this account' });
  }
  const tenant = await get('SELECT * FROM tenants WHERE id = ?', [req.user.tenant_id]);
  if (!tenant) {
    return res.status(403).json({ error: 'Tenant not found' });
  }
  if (tenant.status === 'suspended') {
    return res.status(403).json({ error: 'Account suspended. Please contact platform support.', suspended: true });
  }

  const expiryDateStr = tenant.status === 'trial' ? tenant.trial_ends_at : tenant.subscription_ends_at;
  if (tenant.status === 'expired' || (expiryDateStr && new Date(expiryDateStr) < new Date())) {
    if (tenant.status !== 'expired') {
      await run(`UPDATE tenants SET status = 'expired' WHERE id = ?`, [tenant.id]);
    }
    return res.status(402).json({ error: 'Subscription expired. Please renew your monthly plan.', expired: true });
  }
  next();
}

module.exports = {
  JWT_SECRET,
  authenticate,
  requirePermission,
  requireSuperAdmin,
  requireActiveSubscription,
  getUserPermissions
};
