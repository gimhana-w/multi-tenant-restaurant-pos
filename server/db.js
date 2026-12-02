const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = path.resolve(__dirname, 'restaurant.db');
const db = new sqlite3.Database(dbPath);

// Helper for promise-based queries
function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

async function initDB() {
  // Enable foreign keys
  await run('PRAGMA foreign_keys = ON');

  // 1. System Settings & Future Feature Toggles
  await run(`CREATE TABLE IF NOT EXISTS system_settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT UNIQUE NOT NULL,
    value TEXT NOT NULL,
    category TEXT DEFAULT 'general',
    description TEXT
  )`);

  // 2. Roles
  await run(`CREATE TABLE IF NOT EXISTS roles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    description TEXT
  )`);

  // 3. Permissions / Function Allowance Codes
  await run(`CREATE TABLE IF NOT EXISTS permissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT
  )`);

  // 4. Role Permissions
  await run(`CREATE TABLE IF NOT EXISTS role_permissions (
    role_id INTEGER NOT NULL,
    permission_code TEXT NOT NULL,
    PRIMARY KEY (role_id, permission_code),
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
  )`);

  // 5. User Specific Permission Overrides (allows granting or revoking per user)
  await run(`CREATE TABLE IF NOT EXISTS user_permissions_override (
    user_id INTEGER NOT NULL,
    permission_code TEXT NOT NULL,
    allowed INTEGER NOT NULL, -- 1 = allowed, 0 = revoked
    PRIMARY KEY (user_id, permission_code),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);

  // 6. Users
  await run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role_id INTEGER NOT NULL,
    pin TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (role_id) REFERENCES roles(id)
  )`);

  // 7. Categories
  await run(`CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    color TEXT DEFAULT '#4f46e5',
    sort_order INTEGER DEFAULT 0
  )`);

  // 8. Products
  await run(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    price REAL NOT NULL,
    cost REAL DEFAULT 0,
    is_available INTEGER DEFAULT 1,
    description TEXT,
    FOREIGN KEY (category_id) REFERENCES categories(id)
  )`);

  // 8b. Product Variants / Portion Sizes (e.g. Regular, Large, Half, Full)
  await run(`CREATE TABLE IF NOT EXISTS product_variants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    price REAL NOT NULL,
    cost REAL DEFAULT 0,
    is_available INTEGER DEFAULT 1,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
  )`);

  // 9. Shifts
  await run(`CREATE TABLE IF NOT EXISTS shifts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    start_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    end_time DATETIME,
    opening_float REAL DEFAULT 0,
    closing_cash_actual REAL,
    closing_cash_expected REAL,
    cash_variance REAL,
    total_sales_cash REAL DEFAULT 0,
    total_sales_online REAL DEFAULT 0,
    notes TEXT,
    status TEXT DEFAULT 'open',
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);
  // Migration for Pay Later and Expenses
  const orderCols = await all(`PRAGMA table_info(orders)`);
  const orderColNames = orderCols.map(x => x.name);
  if (!orderColNames.includes("pay_later")) await run(`ALTER TABLE orders ADD COLUMN pay_later INTEGER NOT NULL DEFAULT 0`);
  if (!orderColNames.includes("due_amount")) await run(`ALTER TABLE orders ADD COLUMN due_amount NUMERIC DEFAULT 0`);
  if (!orderColNames.includes("customer_name")) await run(`ALTER TABLE orders ADD COLUMN customer_name TEXT`);
  if (!orderColNames.includes("settled_at")) await run(`ALTER TABLE orders ADD COLUMN settled_at DATETIME`);
  await run(`CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    amount NUMERIC NOT NULL,
    category TEXT NOT NULL,
    description TEXT,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);

  // 10. Shift Transactions (Petty Cash in / out)
  await run(`CREATE TABLE IF NOT EXISTS shift_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shift_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    type TEXT NOT NULL, -- 'pay_in', 'pay_out'
    amount REAL NOT NULL,
    reason TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (shift_id) REFERENCES shifts(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  // 11. Orders
  await run(`CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_number TEXT UNIQUE NOT NULL,
    shift_id INTEGER,
    user_id INTEGER NOT NULL,
    order_type TEXT DEFAULT 'counter', -- 'counter', 'takeaway', 'dine_in'
    table_number TEXT,
    subtotal REAL NOT NULL,
    discount_amount REAL DEFAULT 0,
    discount_reason TEXT,
    tax_amount REAL DEFAULT 0,
    total_amount REAL NOT NULL,
    status TEXT DEFAULT 'completed', -- 'completed', 'voided'
    void_reason TEXT,
    voided_by_user_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (shift_id) REFERENCES shifts(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  // 12. Order Items
  await run(`CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_id INTEGER,
    product_name TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    total_price REAL NOT NULL,
    notes TEXT,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
  )`);

  // 13. Payments (Supports Cash and Online Transfers)
  await run(`CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    payment_method TEXT NOT NULL, -- 'cash', 'online_transfer'
    amount REAL NOT NULL,
    cash_received REAL,
    change_returned REAL,
    bank_name TEXT,
    transfer_ref TEXT,
    transfer_verified INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
  )`);

  // 14. Audit Logs
  await run(`CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    action TEXT NOT NULL,
    details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // 15. Tenants & Subscriptions (Multi-Tenant SaaS)
  await run(`CREATE TABLE IF NOT EXISTS tenants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_name TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    phone TEXT,
    email TEXT UNIQUE NOT NULL,
    plan_name TEXT DEFAULT 'Monthly',
    status TEXT DEFAULT 'trial', -- 'trial', 'active', 'expired', 'suspended', 'pending'
    trial_ends_at DATETIME,
    subscription_ends_at DATETIME,
    monthly_price REAL DEFAULT 2500,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(`CREATE TABLE IF NOT EXISTS subscription_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    months INTEGER DEFAULT 1,
    payment_method TEXT DEFAULT 'bank_transfer',
    transfer_ref TEXT,
    status TEXT DEFAULT 'pending', -- 'pending', 'verified', 'rejected'
    submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    verified_at DATETIME,
    verified_by_super_admin INTEGER,
    note TEXT,
    FOREIGN KEY (tenant_id) REFERENCES tenants(id)
  )`);

  // Safe migration helper to add tenant_id to existing tables
  async function ensureTenantColumn(tableName, defaultVal = 1) {
    const tCols = await all(`PRAGMA table_info(${tableName})`);
    if (!tCols.some(c => c.name === 'tenant_id')) {
      const defClause = defaultVal === null ? 'DEFAULT NULL' : `DEFAULT ${defaultVal}`;
      await run(`ALTER TABLE ${tableName} ADD COLUMN tenant_id INTEGER ${defClause}`);
    }
  }

  // Rebuild system_settings with UNIQUE(tenant_id, key) if not yet migrated
  const ssCols = await all(`PRAGMA table_info(system_settings)`);
  if (!ssCols.some(c => c.name === 'tenant_id')) {
    await run(`PRAGMA foreign_keys = OFF`);
    await run(`CREATE TABLE system_settings_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id INTEGER DEFAULT 1,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      category TEXT DEFAULT 'general',
      description TEXT,
      UNIQUE(tenant_id, key)
    )`);
    await run(`INSERT INTO system_settings_new (id, tenant_id, key, value, category, description)
               SELECT id, 1, key, value, category, description FROM system_settings`);
    await run(`DROP TABLE system_settings`);
    await run(`ALTER TABLE system_settings_new RENAME TO system_settings`);
    await run(`PRAGMA foreign_keys = ON`);
  }

  // Rebuild categories with UNIQUE(tenant_id, name) if not yet migrated
  const catCols = await all(`PRAGMA table_info(categories)`);
  if (!catCols.some(c => c.name === 'tenant_id')) {
    await run(`PRAGMA foreign_keys = OFF`);
    await run(`CREATE TABLE categories_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id INTEGER DEFAULT 1,
      name TEXT NOT NULL,
      color TEXT DEFAULT '#4f46e5',
      sort_order INTEGER DEFAULT 0,
      UNIQUE(tenant_id, name)
    )`);
    await run(`INSERT INTO categories_new (id, tenant_id, name, color, sort_order)
               SELECT id, 1, name, color, sort_order FROM categories`);
    await run(`DROP TABLE categories`);
    await run(`ALTER TABLE categories_new RENAME TO categories`);
    await run(`PRAGMA foreign_keys = ON`);
  }

  await ensureTenantColumn('users', 1);
  await ensureTenantColumn('products', 1);
  await ensureTenantColumn('product_variants', 1);
  await ensureTenantColumn('shifts', 1);
  await ensureTenantColumn('orders', 1);
  await ensureTenantColumn('payments', 1);
  await ensureTenantColumn('expenses', 1);
  await ensureTenantColumn('audit_logs', 1);

  await seedInitialData();
  console.log('Database initialized and seeded successfully.');
}

async function seedInitialData() {
  // Seed Roles
  const roles = [
    { id: 1, name: 'admin', description: 'Full access to all settings, users, permissions, and reports' },
    { id: 2, name: 'manager', description: 'Can operate POS, authorize voids/discounts, and manage shifts' },
    { id: 3, name: 'cashier', description: 'Standard billing cashier with restricted permissions' },
    { id: 4, name: 'super_admin', description: 'Platform owner managing all restaurant tenants and subscriptions' }
  ];
  for (const r of roles) {
    await run(`INSERT OR IGNORE INTO roles (id, name, description) VALUES (?, ?, ?)`, [r.id, r.name, r.description]);
  }

  // Seed Permissions (Function Allowance Matrix)
  const permissions = [
    // Billing & Cashier
    { code: 'allow_discounts', name: 'Apply Discounts', category: 'Billing & Cashier', description: 'Can apply custom or percentage discounts on orders' },
    { code: 'allow_pay_later', name: 'Allow Pay Later (Credit)', category: 'Billing & Cashier', description: 'Can mark an order as Pay Later (due amount) without immediate payment' },
    { code: 'allow_void_order', name: 'Void / Cancel Orders', category: 'Billing & Cashier', description: 'Can void or cancel completed or pending bills' },
    { code: 'allow_custom_price', name: 'Custom Price Override', category: 'Billing & Cashier', description: 'Can manually adjust unit price during billing' },
    { code: 'allow_reprint_receipt', name: 'Reprint Past Receipts', category: 'Billing & Cashier', description: 'Can view and reprint historical customer receipts' },
    { code: 'allow_view_order_history', name: 'View Past Orders', category: 'Billing & Cashier', description: 'Can search and view all previous orders' },

    // Shift & Cash Drawer
    { code: 'allow_shift_open_close', name: 'Open / Close Shift', category: 'Shift & Register', description: 'Can open new shifts and perform shift end closing' },
    { code: 'allow_petty_cash', name: 'Petty Cash In / Out', category: 'Shift & Register', description: 'Can record cash payout or deposit in shift register' },
    { code: 'allow_view_shift_summary', name: 'View Shift Expected Totals', category: 'Shift & Register', description: 'Can see expected cash totals before blind closing' },

    // Management & Reports
    { code: 'allow_view_reports', name: 'View Sales & Reports', category: 'Management & Reports', description: 'Can view daily financial summaries, transfer audits and reports' },
    { code: 'allow_manage_menu', name: 'Manage Menu & Pricing', category: 'Management & Reports', description: 'Can add, edit, or toggle availability of menu items' },
    { code: 'allow_access_control', name: 'Manage Users & Permissions', category: 'Management & Reports', description: 'Can manage user accounts and function allowance permissions' },
    { code: 'allow_system_settings', name: 'Manage System Settings', category: 'Management & Reports', description: 'Can configure restaurant details and feature allowance switches' }
  ];

  for (const p of permissions) {
    await run(`INSERT OR IGNORE INTO permissions (code, name, category, description) VALUES (?, ?, ?, ?)`,
      [p.code, p.name, p.category, p.description]);
  }

  // Assign Default Permissions to Roles
  // Admin gets all
  for (const p of permissions) {
    await run(`INSERT OR IGNORE INTO role_permissions (role_id, permission_code) VALUES (1, ?)`, [p.code]);
  }

  // Manager permissions
  const managerPerms = [
    'allow_discounts', 'allow_void_order', 'allow_reprint_receipt', 'allow_view_order_history',
    'allow_shift_open_close', 'allow_petty_cash', 'allow_view_shift_summary',
    'allow_view_reports', 'allow_manage_menu'
  ];
  for (const code of managerPerms) {
    await run(`INSERT OR IGNORE INTO role_permissions (role_id, permission_code) VALUES (2, ?)`, [code]);
  }

  // Cashier default permissions (Limited for protection)
  const cashierPerms = [
    'allow_reprint_receipt', 'allow_view_order_history', 'allow_shift_open_close', 'allow_petty_cash'
  ];
  for (const code of cashierPerms) {
    await run(`INSERT OR IGNORE INTO role_permissions (role_id, permission_code) VALUES (3, ?)`, [code]);
  }

  // Seed Default Tenant (Legacy Restaurant ID 1)
  await run(
    `INSERT OR IGNORE INTO tenants (id, business_name, owner_name, phone, email, plan_name, status, subscription_ends_at, monthly_price)
     VALUES (1, 'Delicious Bites Restaurant', 'Store Administrator', '+94 77 123 4567', 'admin@demo.local', 'Monthly', 'active', '2099-12-31 23:59:59', 2500)`
  );

  // Seed Users: default admin, default cashier (Tenant 1), and platform superadmin (tenant_id = NULL)
  const adminPass = await bcrypt.hash('admin123', 10);
  const cashierPass = await bcrypt.hash('cashier123', 10);
  const superAdminPass = await bcrypt.hash('admin1234', 10);

  await run(`INSERT OR IGNORE INTO users (id, username, full_name, password_hash, role_id, pin, tenant_id) VALUES 
    (1, 'admin', 'Store Administrator', ?, 1, '9999', 1)`, [adminPass]);

  await run(`INSERT OR IGNORE INTO users (id, username, full_name, password_hash, role_id, pin, tenant_id) VALUES 
    (2, 'cashier', 'Counter Cashier', ?, 3, '1234', 1)`, [cashierPass]);

  await run(`INSERT OR IGNORE INTO users (username, full_name, password_hash, role_id, pin, tenant_id) VALUES 
    ('superadmin', 'Platform Super Admin', ?, 4, '8888', NULL)`, [superAdminPass]);

  // Seed System Settings & Future Feature Toggles
  const settings = [
    { key: 'restaurant_name', value: 'Delicious Bites Restaurant', category: 'general', description: 'Restaurant Business Name' },
    { key: 'restaurant_address', value: '102 Main Street, City Center', category: 'general', description: 'Address shown on receipts' },
    { key: 'restaurant_phone', value: '+94 77 123 4567', category: 'general', description: 'Contact phone on receipts' },
    { key: 'currency_symbol', value: 'Rs.', category: 'general', description: 'Currency symbol (e.g. Rs., $, AED)' },
    { key: 'tax_percentage', value: '0', category: 'billing', description: 'Default sales tax percentage' },
    { key: 'bank_transfer_options', value: JSON.stringify([
      { bank: 'Commercial Bank', account_name: 'Delicious Bites', account_number: '8001234567', qr_note: 'Scan or transfer' },
      { bank: 'Bank of Ceylon', account_name: 'Delicious Bites', account_number: '12345678', qr_note: 'Branch 01' },
      { bank: 'HNB', account_name: 'Delicious Bites', account_number: '98765432', qr_note: 'Main Account' }
    ]), category: 'payments', description: 'Available banks and accounts for online transfer' },

    // FUTURE FEATURE TOGGLES (Controlled from Admin Panel)
    { key: 'feature_card_payment', value: '0', category: 'feature_toggles', description: 'Enable Credit/Debit Card terminal payment option (Future)' },
    { key: 'feature_table_service', value: '0', category: 'feature_toggles', description: 'Enable Dine-in Table layout and running table tabs (Future)' },
    { key: 'feature_kitchen_screen', value: '0', category: 'feature_toggles', description: 'Enable Kitchen Display Screen / Order Queue view (Future)' },
    { key: 'feature_thermal_printing', value: '0', category: 'feature_toggles', description: 'Enable direct hardware thermal printer driver (Future)' }
  ];

  for (const s of settings) {
    await run(`INSERT OR IGNORE INTO system_settings (tenant_id, key, value, category, description) VALUES (1, ?, ?, ?, ?)`,
      [s.key, s.value, s.category, s.description]);
  }

  // Seed Sample Menu Categories (if not existing)
  const categories = [
    { id: 1, name: 'Main Dishes', color: '#f97316', sort_order: 1 },
    { id: 2, name: 'Fried Rice & Noodles', color: '#eab308', sort_order: 2 },
    { id: 3, name: 'Kottu & Roti', color: '#10b981', sort_order: 3 },
    { id: 4, name: 'Beverages & Juices', color: '#06b6d4', sort_order: 4 },
    { id: 5, name: 'Desserts & Snacks', color: '#ec4899', sort_order: 5 }
  ];
  for (const c of categories) {
    await run(`INSERT OR IGNORE INTO categories (id, tenant_id, name, color, sort_order) VALUES (?, 1, ?, ?, ?)`,
      [c.id, c.name, c.color, c.sort_order]);
  }
}

async function seedTenantDefaults(tenantId, businessName, phone = '') {
  const settings = [
    { key: 'restaurant_name', value: businessName, category: 'general', description: 'Restaurant Business Name' },
    { key: 'restaurant_address', value: 'Update address in Admin Settings', category: 'general', description: 'Address shown on receipts' },
    { key: 'restaurant_phone', value: phone || '', category: 'general', description: 'Contact phone on receipts' },
    { key: 'currency_symbol', value: 'Rs.', category: 'general', description: 'Currency symbol (e.g. Rs., $, AED)' },
    { key: 'tax_percentage', value: '0', category: 'billing', description: 'Default sales tax percentage' },
    { key: 'bank_transfer_options', value: JSON.stringify([]), category: 'payments', description: 'Available banks and accounts for online transfer' },
    { key: 'feature_card_payment', value: '0', category: 'feature_toggles', description: 'Enable Credit/Debit Card terminal payment option (Future)' },
    { key: 'feature_table_service', value: '0', category: 'feature_toggles', description: 'Enable Dine-in Table layout and running table tabs (Future)' },
    { key: 'feature_kitchen_screen', value: '0', category: 'feature_toggles', description: 'Enable Kitchen Display Screen / Order Queue view (Future)' },
    { key: 'feature_thermal_printing', value: '0', category: 'feature_toggles', description: 'Enable direct hardware thermal printer driver (Future)' }
  ];
  for (const s of settings) {
    await run(
      `INSERT OR IGNORE INTO system_settings (tenant_id, key, value, category, description) VALUES (?, ?, ?, ?, ?)`,
      [tenantId, s.key, s.value, s.category, s.description]
    );
  }

  const starterCategories = [
    { name: 'Main Dishes', color: '#f97316', sort_order: 1 },
    { name: 'Rice & Noodles', color: '#eab308', sort_order: 2 },
    { name: 'Beverages', color: '#06b6d4', sort_order: 3 }
  ];
  for (const c of starterCategories) {
    await run(
      `INSERT OR IGNORE INTO categories (tenant_id, name, color, sort_order) VALUES (?, ?, ?, ?)`,
      [tenantId, c.name, c.color, c.sort_order]
    );
  }
}

module.exports = {
  db,
  run,
  get,
  all,
  initDB,
  seedTenantDefaults
};
