const express = require('express');
const { requireRole } = require('../middleware/auth');

function createSuppliersRouter(db) {
  const router = express.Router();

  router.get('/suppliers', requireRole('ADMIN', 'STOCK_MANAGER'), async (_req, res, next) => {
    try {
      const result = await db.query(
        'SELECT id, name, contact_email, phone, category FROM suppliers ORDER BY id ASC'
      );
      res.json({ suppliers: result.rows });
    } catch (err) {
      next(err);
    }
  });

  router.get('/supplier-orders', requireRole('ADMIN', 'STOCK_MANAGER'), async (req, res, next) => {
    try {
      const branchId = req.query.branch_id ? Number(req.query.branch_id) : null;
      const params = [];
      let whereClause = '';
      if (branchId) {
        params.push(branchId);
        whereClause = 'WHERE so.branch_id = $1';
      }

      const result = await db.query(
        `SELECT so.id, so.supplier_id, s.name AS supplier_name,
                so.branch_id, b.name AS branch_name,
                so.product_id, p.name AS product_name,
                so.quantity, so.unit_cost, so.status, so.ordered_at, so.received_at
         FROM supplier_orders so
         JOIN suppliers s ON s.id = so.supplier_id
         JOIN branches b ON b.id = so.branch_id
         JOIN products p ON p.id = so.product_id
         ${whereClause}
         ORDER BY so.ordered_at DESC`,
        params
      );
      res.json({ orders: result.rows });
    } catch (err) {
      next(err);
    }
  });

  router.post('/supplier-orders', requireRole('ADMIN', 'STOCK_MANAGER'), async (req, res, next) => {
    try {
      const { supplier_id, branch_id, product_id, quantity, unit_cost } = req.body;
      const qty = Number(quantity);
      const cost = Number(unit_cost);
      if (!supplier_id || !branch_id || !product_id || !Number.isInteger(qty) || qty <= 0 || !Number.isFinite(cost) || cost < 0) {
        return res.status(400).json({ error: 'Valid supplier_id, branch_id, product_id, quantity, and unit_cost are required' });
      }

      const result = await db.query(
        `INSERT INTO supplier_orders (supplier_id, branch_id, product_id, quantity, unit_cost, status)
         VALUES ($1, $2, $3, $4, $5, 'PENDING')
         RETURNING id, supplier_id, branch_id, product_id, quantity, unit_cost, status, ordered_at`,
        [Number(supplier_id), Number(branch_id), Number(product_id), qty, cost]
      );
      return res.status(201).json({ order: result.rows[0] });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/supplier-orders/:id/receive', requireRole('ADMIN', 'STOCK_MANAGER'), async (req, res, next) => {
    try {
      const orderId = Number(req.params.id);
      if (!Number.isInteger(orderId) || orderId <= 0) {
        return res.status(400).json({ error: 'Invalid order id' });
      }

      const updatedOrder = await db.withTransaction(async (client) => {
        const orderRes = await client.query(
          'SELECT id, branch_id, product_id, quantity, status FROM supplier_orders WHERE id = $1',
          [orderId]
        );
        if (orderRes.rows.length === 0) {
          const err = new Error('Supplier order not found');
          err.statusCode = 404;
          throw err;
        }
        const order = orderRes.rows[0];
        if (order.status === 'RECEIVED') {
          const err = new Error('Supplier order has already been received');
          err.statusCode = 409;
          throw err;
        }

        const received = await client.query(
          `UPDATE supplier_orders
           SET status = 'RECEIVED', received_at = NOW()
           WHERE id = $1
           RETURNING id, supplier_id, branch_id, product_id, quantity, unit_cost, status, ordered_at, received_at`,
          [orderId]
        );

        await client.query(
          `INSERT INTO branch_inventory (branch_id, product_id, quantity, updated_at)
           VALUES ($1, $2, $3, NOW())
           ON CONFLICT (branch_id, product_id)
           DO UPDATE SET quantity = branch_inventory.quantity + EXCLUDED.quantity, updated_at = NOW()`,
          [order.branch_id, order.product_id, order.quantity]
        );

        return received.rows[0];
      });

      return res.json({ order: updatedOrder });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createSuppliersRouter };
