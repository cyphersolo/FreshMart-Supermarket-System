const express = require('express');
const { calculateLoyaltyPoints, determineLoyaltyTier } = require('../utils/loyalty');
const { requireRole } = require('../middleware/auth');

const ALLOWED_PAYMENT_METHODS = new Set(['CASH', 'MOBILE_MONEY', 'CARD']);

function createSalesRouter(db) {
  const router = express.Router();

  router.get('/', requireRole('ADMIN', 'CASHIER'), async (req, res, next) => {
    try {
      const branchId = req.query.branch_id ? Number(req.query.branch_id) : null;
      const limit = Math.min(Number(req.query.limit || 25), 100);

      const params = [];
      let whereClause = '';
      if (branchId) {
        params.push(branchId);
        whereClause = 'WHERE s.branch_id = $1';
      }
      params.push(limit);

      const result = await db.query(
        `SELECT s.id, s.branch_id, b.name AS branch_name, s.customer_id,
                c.full_name AS customer_name, s.cashier_name, s.payment_method,
                s.total_amount, s.points_earned, s.created_at
         FROM sales s
         JOIN branches b ON b.id = s.branch_id
         LEFT JOIN customers c ON c.id = s.customer_id
         ${whereClause}
         ORDER BY s.created_at DESC
         LIMIT $${params.length}`,
        params
      );

      res.json({ sales: result.rows });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', requireRole('ADMIN', 'CASHIER'), async (req, res, next) => {
    try {
      const {
        branch_id,
        customer_id = null,
        cashier_name = 'Cashier-1',
        payment_method = 'CASH',
        items,
      } = req.body;

      const branchId = Number(branch_id);
      if (!Number.isInteger(branchId) || branchId <= 0) {
        return res.status(400).json({ error: 'Valid branch_id is required' });
      }
      if (!ALLOWED_PAYMENT_METHODS.has(payment_method)) {
        return res.status(400).json({ error: 'payment_method must be CASH, MOBILE_MONEY, or CARD' });
      }
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'At least one sale item is required' });
      }

      const saleResult = await db.withTransaction(async (client) => {
        let totalAmount = 0;
        const resolvedItems = [];

        for (const item of items) {
          const productId = Number(item.product_id);
          const qty = Number(item.quantity);
          if (!Number.isInteger(productId) || !Number.isInteger(qty) || qty <= 0) {
            const err = new Error('Each item must have valid product_id and positive integer quantity');
            err.statusCode = 400;
            throw err;
          }

          const stockRes = await client.query(
            `SELECT p.id, p.name, p.unit_price, COALESCE(bi.quantity, 0) AS available
             FROM products p
             LEFT JOIN branch_inventory bi
               ON bi.product_id = p.id AND bi.branch_id = $1
             WHERE p.id = $2`,
            [branchId, productId]
          );

          if (stockRes.rows.length === 0) {
            const err = new Error(`Product ${productId} not found`);
            err.statusCode = 404;
            throw err;
          }

          const product = stockRes.rows[0];
          if (Number(product.available) < qty) {
            const err = new Error(`Insufficient stock for ${product.name} (available: ${product.available})`);
            err.statusCode = 409;
            throw err;
          }

          const unitPrice = Number(product.unit_price);
          const lineTotal = Number((unitPrice * qty).toFixed(2));
          totalAmount += lineTotal;

          resolvedItems.push({ productId, qty, unitPrice, lineTotal });

          await client.query(
            `UPDATE branch_inventory
             SET quantity = quantity - $1, updated_at = NOW()
             WHERE branch_id = $2 AND product_id = $3`,
            [qty, branchId, productId]
          );
        }

        const pointsEarned = customer_id ? calculateLoyaltyPoints(totalAmount) : 0;

        const insertedSale = await client.query(
          `INSERT INTO sales (branch_id, customer_id, cashier_name, payment_method, total_amount, points_earned)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING id, branch_id, customer_id, cashier_name, payment_method, total_amount, points_earned, created_at`,
          [branchId, customer_id, String(cashier_name).trim(), payment_method, totalAmount.toFixed(2), pointsEarned]
        );
        const sale = insertedSale.rows[0];

        for (const line of resolvedItems) {
          await client.query(
            `INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, line_total)
             VALUES ($1, $2, $3, $4, $5)`,
            [sale.id, line.productId, line.qty, line.unitPrice, line.lineTotal]
          );
        }

        if (customer_id && pointsEarned > 0) {
          const custRes = await client.query(
            `UPDATE customers
             SET loyalty_points = loyalty_points + $1
             WHERE id = $2
             RETURNING id, loyalty_points`,
            [pointsEarned, customer_id]
          );
          if (custRes.rows.length > 0) {
            const nextTier = determineLoyaltyTier(custRes.rows[0].loyalty_points);
            await client.query('UPDATE customers SET tier = $1 WHERE id = $2', [nextTier, customer_id]);
          }
        }

        return { ...sale, items: resolvedItems };
      });

      return res.status(201).json({ sale: saleResult });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createSalesRouter };
