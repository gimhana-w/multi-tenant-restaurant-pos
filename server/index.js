const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDB, run } = require('./db');

const authRoutes = require('./routes/auth');
const menuRoutes = require('./routes/menu');
const orderRoutes = require('./routes/orders');
const shiftRoutes = require('./routes/shifts');
const adminRoutes = require('./routes/admin');
const paymentRoutes = require('./routes/payments');
const expenseRoutes = require('./routes/expenses');
const tenantRoutes = require('./routes/tenant');
const superAdminRoutes = require('./routes/super-admin');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/shifts', shiftRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/tenant', tenantRoutes);
app.use('/api/super', superAdminRoutes);

async function expireOverdueTenants() {
  try {
    await run(`
      UPDATE tenants
      SET status = 'expired'
      WHERE (status = 'trial' AND trial_ends_at IS NOT NULL AND datetime(trial_ends_at) < datetime('now'))
         OR (status = 'active' AND subscription_ends_at IS NOT NULL AND datetime(subscription_ends_at) < datetime('now'))
    `);
  } catch (err) {
    console.error('Failed to run subscription expiry check:', err);
  }
}

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Start Server
async function start() {
  try {
    await initDB();
    await expireOverdueTenants();
    setInterval(expireOverdueTenants, 12 * 60 * 60 * 1000);
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Restaurant POS Backend running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
