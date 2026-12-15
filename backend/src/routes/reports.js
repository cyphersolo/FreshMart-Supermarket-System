const express = require('express');
const { requireRole } = require('../middleware/auth');

function createReportsRouter(db) {
  const router = express.Router();

  router.get('/daily-sales', requireRole('ADMIN'), async (req, res, next) => {
    try {
      const dateStr = req.query.date || new Date().toISOString().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        return res.status(400).json({ error: 'date must be in YYYY-MM-DD format' });
      }

      const branchSummary = await db.query(
        `SELECT b.id AS branch_id, b.code, b.name AS branch_name,
                COUNT(s.id)::int AS transactions_count,
                COALESCE(SUM(s.total_amount), 0)::numeric(12,2) AS total_revenue,
                COALESCE(SUM(s.points_earned), 0)::int AS total_points_awarded
         FROM branches b
         LEFT JOIN sales s
           ON s.branch_id = b.id
          AND DATE(s.created_at) = $1::date
         GROUP BY b.id, b.code, b.name
         ORDER BY b.id ASC`,
        [dateStr]
      );

      const topProducts = await db.query(
        `SELECT p.id, p.sku, p.name,
                SUM(si.quantity)::int AS units_sold,
                SUM(si.line_total)::numeric(12,2) AS revenue
         FROM sale_items si
         JOIN sales s ON s.id = si.sale_id
         JOIN products p ON p.id = si.product_id
         WHERE DATE(s.created_at) = $1::date
         GROUP BY p.id, p.sku, p.name
         ORDER BY units_sold DESC
         LIMIT 5`,
        [dateStr]
      );

      const totalRevenue = branchSummary.rows.reduce(
        (acc, row) => acc + Number(row.total_revenue),
        0
      );
      const totalTransactions = branchSummary.rows.reduce(
        (acc, row) => acc + Number(row.transactions_count),
        0
      );

      return res.json({
        date: dateStr,
        totals: {
          transactions: totalTransactions,
          revenue: Number(totalRevenue.toFixed(2)),
        },
        branches: branchSummary.rows,
        top_products: topProducts.rows,
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createReportsRouter };
