const express = require('express');
const router = express.Router();
const { run, get, all } = require('../db');
const { authenticate, requirePermission, requireActiveSubscription } = require('../middleware/auth');

// Create a new order & process payment
router.post('/', authenticate, requireActiveSubscription, async (req, res) => {
  try {
    const {
      order_type = 'counter',
      table_number,
      items,
      subtotal,
      discount_amount = 0,
      discount_reason,
      tax_amount = 0,
      total_amount,
      payments, // array of { payment_method, amount, cash_received, change_returned, bank_name, transfer_ref }
      manager_pin, // optional PIN for authorization if cashier lacks discount or pay_later permission
      pay_later = false,
      customer_name
    } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ error: 'Order must contain at least one item' });
    }

    if (!pay_later && (!payments || payments.length === 0)) {
      return res.status(400).json({ error: 'Order must have payment details' });
    }

    if (pay_later && (!customer_name || !customer_name.trim())) {
      return res.status(400).json({ error: 'Customer name is required for Pay Later orders' });
    }

    // Check Pay Later authorization
    if (pay_later) {
      const hasPayLaterPerm = req.user.role_name === 'admin' || req.user.permissions.includes('allow_pay_later');
      if (!hasPayLaterPerm) {
        if (!manager_pin) {
          return res.status(403).json({ error: 'Pay Later requires admin/manager authorization', requires_manager_pin: true });
        }
        const manager = await get(
          `SELECT u.id, r.name as role_name 
           FROM users u 
           JOIN roles r ON u.role_id = r.id 
           WHERE u.pin = ? AND u.is_active = 1 AND u.tenant_id = ?`,
          [manager_pin.trim(), req.user.tenant_id]
        );
        if (!manager || (manager.role_name !== 'admin' && manager.role_name !== 'manager')) {
          return res.status(403).json({ error: 'Invalid admin/manager PIN for Pay Later approval' });
        }
      }
    }

    // Check discount authorization
    if (parseFloat(discount_amount) > 0) {
      const hasDiscountPerm = req.user.role_name === 'admin' || req.user.permissions.includes('allow_discounts');
      if (!hasDiscountPerm) {
        if (!manager_pin) {
          return res.status(403).json({ error: 'Discounts require manager authorization', requires_manager_pin: true });
        }
        const manager = await get(
          `SELECT u.id, r.name as role_name 
           FROM users u 
           JOIN roles r ON u.role_id = r.id 
           WHERE u.pin = ? AND u.is_active = 1 AND u.tenant_id = ?`,
          [manager_pin.trim(), req.user.tenant_id]
        );
        if (!manager || (manager.role_name !== 'admin' && manager.role_name !== 'manager')) {
          return res.status(403).json({ error: 'Invalid manager PIN for discount approval' });
        }
      }
    }

    // Find active shift for the user
    const activeShift = await get(
      `SELECT id FROM shifts WHERE user_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1`,
      [req.user.id]
    );
    const shiftId = activeShift ? activeShift.id : null;

    // Generate unique order number: ORD-T{tenantId}-YYYYMMDD-XXXX
    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const countRow = await get(
      `SELECT COUNT(*) as count FROM orders WHERE tenant_id = ? AND DATE(created_at) = DATE('now')`,
      [req.user.tenant_id]
    );
    const orderSeq = String((countRow ? countRow.count : 0) + 1).padStart(4, '0');
    const orderNumber = `ORD-${req.user.tenant_id === 1 ? '' : `T${req.user.tenant_id}-`}${todayStr}-${orderSeq}`;

    // Insert Order
    const isPayLater = Boolean(pay_later);
    const totalAmt = parseFloat(total_amount);
    const orderResult = await run(
      `INSERT INTO orders 
       (tenant_id, order_number, shift_id, user_id, order_type, table_number, subtotal, discount_amount, discount_reason, tax_amount, total_amount, status, pay_later, due_amount, customer_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.tenant_id,
        orderNumber,
        shiftId,
        req.user.id,
        order_type,
        table_number || null,
        parseFloat(subtotal),
        parseFloat(discount_amount),
        discount_reason || null,
        parseFloat(tax_amount),
        totalAmt,
        isPayLater ? 'pay_later' : 'completed',
        isPayLater ? 1 : 0,
        isPayLater ? totalAmt : 0,
        customer_name ? customer_name.trim() : null
      ]
    );

    const orderId = orderResult.lastID;

    // Insert Order Items
    for (const item of items) {
      await run(
        `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, total_price, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          item.product_id || null,
          item.product_name,
          item.quantity,
          parseFloat(item.unit_price),
          parseFloat(item.total_price),
          item.notes || null
        ]
      );
    }

    // Insert Payments & Accumulate shift sales (skip if Pay Later)
    let cashSalesDelta = 0;
    let onlineSalesDelta = 0;

    if (!isPayLater && Array.isArray(payments)) {
      for (const p of payments) {
        await run(
          `INSERT INTO payments 
           (tenant_id, order_id, payment_method, amount, cash_received, change_returned, bank_name, transfer_ref, transfer_verified)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [
            req.user.tenant_id,
            orderId,
            p.payment_method, // 'cash' or 'online_transfer'
            parseFloat(p.amount),
            p.payment_method === 'cash' ? parseFloat(p.cash_received || p.amount) : null,
            p.payment_method === 'cash' ? parseFloat(p.change_returned || 0) : null,
            p.payment_method === 'online_transfer' ? (p.bank_name || 'Bank Transfer') : null,
            p.payment_method === 'online_transfer' ? (p.transfer_ref || '') : null
          ]
        );

        if (p.payment_method === 'cash') {
          cashSalesDelta += parseFloat(p.amount);
        } else if (p.payment_method === 'online_transfer') {
          onlineSalesDelta += parseFloat(p.amount);
        }
      }

      // Update active shift totals if shift is open
      if (shiftId && (cashSalesDelta > 0 || onlineSalesDelta > 0)) {
        await run(
          `UPDATE shifts 
           SET total_sales_cash = total_sales_cash + ?, total_sales_online = total_sales_online + ? 
           WHERE id = ?`,
          [cashSalesDelta, onlineSalesDelta, shiftId]
        );
      }
    }

    // Fetch full order for receipt response
    const fullOrder = await get(`SELECT * FROM orders WHERE id = ?`, [orderId]);
    const orderItems = await all(`SELECT * FROM order_items WHERE order_id = ?`, [orderId]);
    const orderPayments = await all(`SELECT * FROM payments WHERE order_id = ?`, [orderId]);

    res.json({
      success: true,
      order: {
        ...fullOrder,
        cashier_name: req.user.full_name,
        items: orderItems,
        payments: orderPayments
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create order' });
  }
});

// List historical orders (with filtering)
router.get('/', authenticate, requirePermission('allow_view_order_history'), async (req, res) => {
  try {
    const { date, status, search, limit = 50, offset = 0 } = req.query;
    let query = `
      SELECT o.*, u.full_name as cashier_name,
        (SELECT GROUP_CONCAT(payment_method || ':' || amount, ', ') FROM payments WHERE order_id = o.id) as payment_summary,
        (SELECT GROUP_CONCAT(transfer_ref, ', ') FROM payments WHERE order_id = o.id AND payment_method = 'online_transfer') as transfer_refs
      FROM orders o
      JOIN users u ON o.user_id = u.id
      WHERE o.tenant_id = ?
    `;
    const params = [req.user.tenant_id];

    if (date) {
      query += ` AND DATE(o.created_at) = DATE(?)`;
      params.push(date);
    }
    if (status) {
      query += ` AND o.status = ?`;
      params.push(status);
    }
    if (search) {
      query += ` AND (o.order_number LIKE ? OR o.table_number LIKE ?)`;
      params.push(`%${search}%`, `%${search}%`);
    }

    query += ` ORDER BY o.id DESC LIMIT ? OFFSET ?`;
    params.push(parseInt(limit), parseInt(offset));

    const orders = await all(query, params);
    res.json(orders);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

// Get single order details with items and payments (For Reprint / Viewing)
router.get('/:id', authenticate, async (req, res) => {
  try {
    const order = await get(
      `SELECT o.*, u.full_name as cashier_name 
       FROM orders o 
       JOIN users u ON o.user_id = u.id 
       WHERE o.id = ? AND o.tenant_id = ?`,
      [req.params.id, req.user.tenant_id]
    );

    if (!order) return res.status(404).json({ error: 'Order not found' });

    const items = await all(`SELECT * FROM order_items WHERE order_id = ?`, [order.id]);
    const payments = await all(`SELECT * FROM payments WHERE order_id = ?`, [order.id]);

    res.json({
      ...order,
      items,
      payments
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch order details' });
  }
});

// Void / Cancel Order
router.post('/:id/void', authenticate, async (req, res) => {
  try {
    const { reason, manager_pin } = req.body;
    if (!reason) return res.status(400).json({ error: 'Void reason is required' });

    const order = await get('SELECT * FROM orders WHERE id = ? AND tenant_id = ?', [req.params.id, req.user.tenant_id]);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.status === 'voided') return res.status(400).json({ error: 'Order is already voided' });

    // Permission check: either cashier has 'allow_void_order' or valid manager PIN is passed
    let voidedByUserId = req.user.id;
    const hasVoidPerm = req.user.role_name === 'admin' || req.user.permissions.includes('allow_void_order');

    if (!hasVoidPerm) {
      if (!manager_pin) {
        return res.status(403).json({ error: 'Voiding an order requires manager authorization', requires_manager_pin: true });
      }
      const manager = await get(
        `SELECT u.id, r.name as role_name 
         FROM users u 
         JOIN roles r ON u.role_id = r.id 
         WHERE u.pin = ? AND u.is_active = 1 AND u.tenant_id = ?`,
        [manager_pin.trim(), req.user.tenant_id]
      );
      if (!manager || (manager.role_name !== 'admin' && manager.role_name !== 'manager')) {
        return res.status(403).json({ error: 'Invalid manager PIN' });
      }
      voidedByUserId = manager.id;
    }

    // Mark order voided
    await run(
      `UPDATE orders 
       SET status = 'voided', void_reason = ?, voided_by_user_id = ? 
       WHERE id = ?`,
      [reason, voidedByUserId, order.id]
    );

    // Deduct sales from shift if shift was attached
    if (order.shift_id) {
      const payments = await all('SELECT * FROM payments WHERE order_id = ?', [order.id]);
      for (const p of payments) {
        if (p.payment_method === 'cash') {
          await run('UPDATE shifts SET total_sales_cash = total_sales_cash - ? WHERE id = ?', [p.amount, order.shift_id]);
        } else if (p.payment_method === 'online_transfer') {
          await run('UPDATE shifts SET total_sales_online = total_sales_online - ? WHERE id = ?', [p.amount, order.shift_id]);
        }
      }
    }

    // Log audit
    await run(
      `INSERT INTO audit_logs (tenant_id, user_id, action, details) VALUES (?, ?, 'VOID_ORDER', ?)`,
      [req.user.tenant_id, voidedByUserId, `Voided Order ${order.order_number}. Reason: ${reason}`]
    );

    res.json({ success: true, message: `Order ${order.order_number} has been voided` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to void order' });
  }
});

// Mark an existing order as Pay Later
router.post('/:id/pay-later', authenticate, async (req, res) => {
  try {
    const { customer_name, manager_pin } = req.body;
    const order = await get('SELECT * FROM orders WHERE id = ? AND tenant_id = ?', [req.params.id, req.user.tenant_id]);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.status === 'voided') return res.status(400).json({ error: 'Cannot mark voided order as Pay Later' });

    const hasPayLaterPerm = req.user.role_name === 'admin' || req.user.permissions.includes('allow_pay_later');
    if (!hasPayLaterPerm) {
      if (!manager_pin) {
        return res.status(403).json({ error: 'Pay Later requires admin/manager authorization', requires_manager_pin: true });
      }
      const manager = await get(
        `SELECT u.id, r.name as role_name 
         FROM users u 
         JOIN roles r ON u.role_id = r.id 
         WHERE u.pin = ? AND u.is_active = 1 AND u.tenant_id = ?`,
        [manager_pin.trim(), req.user.tenant_id]
      );
      if (!manager || (manager.role_name !== 'admin' && manager.role_name !== 'manager')) {
        return res.status(403).json({ error: 'Invalid admin/manager PIN' });
      }
    }

    await run(
      `UPDATE orders 
       SET pay_later = 1, due_amount = ?, status = 'pay_later', customer_name = COALESCE(?, customer_name)
       WHERE id = ?`,
      [order.total_amount, customer_name ? customer_name.trim() : null, order.id]
    );

    res.json({ success: true, message: `Order ${order.order_number} marked as Pay Later` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to mark order as Pay Later' });
  }
});

module.exports = router;
