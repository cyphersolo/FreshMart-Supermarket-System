const express = require('express');
const { isLowStock } = require('../utils/loyalty');
const { requireRole } = require('../middleware/auth');

function createInventoryRouter(db) {
  const router = express.Router();

  router.get('/products', async (req, res, next) => {
    try {
      const branchId = req.query.branch_id ? Number(req.query.branch_id) : null;
      const lowStockOnly = req.query.low_stock === 'true';

      if (branchId !== null && (!Number.isInteger(branchId) || branchId <= 0)) {
        return res.status(400).json({ error: 'branch_id must be a positive integer' });
      }

      if (branchId) {
        const result = await db.query(
          `SELECT p.id, p.sku, p.name, p.category, p.unit_price, p.reorder_level,
                  COALESCE(bi.quantity, 0) AS quantity, bi.updated_at
           FROM products p
           LEFT JOIN branch_inventory bi
             ON bi.product_id = p.id AND bi.branch_id = $1
           ORDER BY p.id ASC`,
          [branchId]
        );
        const rows = result.rows
          .map((row) => ({ ...row, low_stock: isLowStock(row.quantity, row.reorder_level) }))
          .filter((row) => (lowStockOnly ? row.low_stock : true));
        return res.json({ branch_id: branchId, products: rows });
      }

      const result = await db.query(
        'SELECT id, sku, name, category, unit_price, reorder_level FROM products ORDER BY id ASC'
      );
      return res.json({ products: result.rows });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/products', requireRole('ADMIN', 'STOCK_MANAGER'), async (req, res, next) => {
    try {
      const { sku, name, category, unit_price, reorder_level = 15, initial_quantity = 0 } = req.body;
      if (!sku || !name || !category || unit_price === undefined) {
        return res.status(400).json({ error: 'sku, name, category, and unit_price are required' });
      }
      const price = Number(unit_price);
      if (!Number.isFinite(price) || price < 0) {
        return res.status(400).json({ error: 'unit_price must be a non-negative number' });
      }

      const product = await db.withTransaction(async (client) => {
        const inserted = await client.query(
          `INSERT INTO products (sku, name, category, unit_price, reorder_level)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id, sku, name, category, unit_price, reorder_level`,
          [String(sku).trim(), String(name).trim(), String(category).trim(), price, Number(reorder_level)]
        );
        const created = inserted.rows[0];
        await client.query(
          `INSERT INTO branch_inventory (branch_id, product_id, quantity)
           SELECT id, $1, $2 FROM branches`,
          [created.id, Math.max(0, Number(initial_quantity) || 0)]
        );
        return created;
      });

      return res.status(201).json({ product });
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: 'Product SKU already exists' });
      }
      return next(err);
    }
  });

  router.patch('/inventory/:branchId/:productId', requireRole('ADMIN', 'STOCK_MANAGER'), async (req, res, next) => {
    try {
      const branchId = Number(req.params.branchId);
      const productId = Number(req.params.productId);
      const { quantity } = req.body;

      if (!Number.isInteger(branchId) || !Number.isInteger(productId)) {
        return res.status(400).json({ error: 'Invalid branchId or productId' });
      }
      const qty = Number(quantity);
      if (!Number.isInteger(qty) || qty < 0) {
        return res.status(400).json({ error: 'quantity must be a non-negative integer' });
      }

      const result = await db.query(
        `INSERT INTO branch_inventory (branch_id, product_id, quantity, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (branch_id, product_id)
         DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = NOW()
         RETURNING branch_id, product_id, quantity, updated_at`,
        [branchId, productId, qty]
      );

      return res.json({ inventory: result.rows[0] });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createInventoryRouter };
