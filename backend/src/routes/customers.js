const express = require('express');
const { determineLoyaltyTier } = require('../utils/loyalty');
const { requireRole } = require('../middleware/auth');

function createCustomersRouter(db) {
  const router = express.Router();
  router.use(requireRole('ADMIN', 'CASHIER'));

  router.get('/', async (_req, res, next) => {
    try {
      const result = await db.query(
        'SELECT id, full_name, phone, email, loyalty_points, tier, created_at FROM customers ORDER BY loyalty_points DESC'
      );
      res.json({ customers: result.rows });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const { full_name, phone, email = null } = req.body;
      if (!full_name || !phone) {
        return res.status(400).json({ error: 'full_name and phone are required' });
      }

      const result = await db.query(
        `INSERT INTO customers (full_name, phone, email, loyalty_points, tier)
         VALUES ($1, $2, $3, 0, 'BRONZE')
         RETURNING id, full_name, phone, email, loyalty_points, tier, created_at`,
        [String(full_name).trim(), String(phone).trim(), email ? String(email).trim() : null]
      );
      return res.status(201).json({ customer: result.rows[0] });
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: 'Customer with this phone number already exists' });
      }
      return next(err);
    }
  });

  router.post('/:id/redeem', async (req, res, next) => {
    try {
      const customerId = Number(req.params.id);
      const points = Number(req.body.points);
      if (!Number.isInteger(customerId) || !Number.isInteger(points) || points <= 0) {
        return res.status(400).json({ error: 'Valid customer id and positive integer points are required' });
      }

      const customer = await db.withTransaction(async (client) => {
        const resCust = await client.query(
          'SELECT id, full_name, loyalty_points FROM customers WHERE id = $1',
          [customerId]
        );
        if (resCust.rows.length === 0) {
          const err = new Error('Customer not found');
          err.statusCode = 404;
          throw err;
        }
        const current = resCust.rows[0];
        if (Number(current.loyalty_points) < points) {
          const err = new Error('Insufficient loyalty points');
          err.statusCode = 409;
          throw err;
        }
        const remaining = Number(current.loyalty_points) - points;
        const nextTier = determineLoyaltyTier(remaining);
        const updated = await client.query(
          `UPDATE customers
           SET loyalty_points = $1, tier = $2
           WHERE id = $3
           RETURNING id, full_name, phone, email, loyalty_points, tier`,
          [remaining, nextTier, customerId]
        );
        return updated.rows[0];
      });

      return res.json({ customer });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createCustomersRouter };
