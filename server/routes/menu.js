const express = require('express');
const router = express.Router();
const { run, get, all } = require('../db');
const { authenticate, requirePermission } = require('../middleware/auth');

// Get all categories for the current tenant
router.get('/categories', authenticate, async (req, res) => {
  try {
    const categories = await all(
      'SELECT * FROM categories WHERE tenant_id = ? ORDER BY sort_order ASC, name ASC',
      [req.user.tenant_id]
    );
    res.json(categories);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
});

// Add new category
router.post('/categories', authenticate, requirePermission('allow_manage_menu'), async (req, res) => {
  try {
    const { name, color, sort_order } = req.body;
    if (!name) return res.status(400).json({ error: 'Category name is required' });

    const result = await run(
      'INSERT INTO categories (tenant_id, name, color, sort_order) VALUES (?, ?, ?, ?)',
      [req.user.tenant_id, name.trim(), color || '#4f46e5', sort_order || 0]
    );

    res.json({ id: result.lastID, tenant_id: req.user.tenant_id, name, color, sort_order });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to add category' });
  }
});

// Update category
router.put('/categories/:id', authenticate, requirePermission('allow_manage_menu'), async (req, res) => {
  try {
    const { name, color, sort_order } = req.body;
    await run(
      'UPDATE categories SET name = ?, color = ?, sort_order = ? WHERE id = ? AND tenant_id = ?',
      [name, color, sort_order, req.params.id, req.user.tenant_id]
    );
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update category' });
  }
});

// Delete category
router.delete('/categories/:id', authenticate, requirePermission('allow_manage_menu'), async (req, res) => {
  try {
    const count = await get(
      'SELECT COUNT(*) as count FROM products WHERE category_id = ? AND tenant_id = ?',
      [req.params.id, req.user.tenant_id]
    );
    if (count.count > 0) {
      return res.status(400).json({ error: 'Cannot delete category that contains products' });
    }
    await run('DELETE FROM categories WHERE id = ? AND tenant_id = ?', [req.params.id, req.user.tenant_id]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete category' });
  }
});

// Get all products for the current tenant
router.get('/products', authenticate, async (req, res) => {
  try {
    const { category_id, available_only } = req.query;
    let query = `
      SELECT p.*, c.name as category_name, c.color as category_color 
      FROM products p 
      JOIN categories c ON p.category_id = c.id
      WHERE p.tenant_id = ?
    `;
    const params = [req.user.tenant_id];

    if (category_id) {
      query += ' AND p.category_id = ?';
      params.push(category_id);
    }
    if (available_only === 'true') {
      query += ' AND p.is_available = 1';
    }

    query += ' ORDER BY c.sort_order ASC, p.name ASC';
    const products = await all(query, params);
    res.json(products);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

// Add new product
router.post('/products', authenticate, requirePermission('allow_manage_menu'), async (req, res) => {
  try {
    const { category_id, name, price, cost, description, is_available } = req.body;
    if (!name || price === undefined || !category_id) {
      return res.status(400).json({ error: 'Product name, category, and price are required' });
    }

    const result = await run(
      'INSERT INTO products (tenant_id, category_id, name, price, cost, description, is_available) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.tenant_id, category_id, name.trim(), parseFloat(price), parseFloat(cost || 0), description || '', is_available !== undefined ? is_available : 1]
    );

    res.json({ id: result.lastID, tenant_id: req.user.tenant_id, category_id, name, price, is_available });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to add product' });
  }
});

// Update product
router.put('/products/:id', authenticate, requirePermission('allow_manage_menu'), async (req, res) => {
  try {
    const { category_id, name, price, cost, description, is_available } = req.body;
    await run(
      `UPDATE products 
       SET category_id = ?, name = ?, price = ?, cost = ?, description = ?, is_available = ? 
       WHERE id = ? AND tenant_id = ?`,
      [category_id, name, parseFloat(price), parseFloat(cost || 0), description || '', is_available, req.params.id, req.user.tenant_id]
    );
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update product' });
  }
});

// Quick toggle availability (e.g. "Sold Out" button on cashier desk)
router.patch('/products/:id/toggle-availability', authenticate, async (req, res) => {
  try {
    const product = await get('SELECT is_available FROM products WHERE id = ? AND tenant_id = ?', [req.params.id, req.user.tenant_id]);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    const newStatus = product.is_available === 1 ? 0 : 1;
    await run('UPDATE products SET is_available = ? WHERE id = ? AND tenant_id = ?', [newStatus, req.params.id, req.user.tenant_id]);
    res.json({ id: req.params.id, is_available: newStatus });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to toggle availability' });
  }
});

// Clear all products
router.delete('/products/clear-all', authenticate, requirePermission('allow_manage_menu'), async (req, res) => {
  try {
    await run('DELETE FROM products WHERE tenant_id = ?', [req.user.tenant_id]);
    res.json({ success: true, message: 'All menu products cleared successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to clear products' });
  }
});

// Delete product
router.delete('/products/:id', authenticate, requirePermission('allow_manage_menu'), async (req, res) => {
  try {
    await run('DELETE FROM products WHERE id = ? AND tenant_id = ?', [req.params.id, req.user.tenant_id]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete product' });
  }
});

module.exports = router;
