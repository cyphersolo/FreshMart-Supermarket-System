const express = require('express');
const { hashPassword, isValidRole } = require('../utils/auth');
const { requireRole } = require('../middleware/auth');

function createUsersRouter(db) {
  const router = express.Router();

  router.get('/', requireRole('ADMIN'), async (_req, res, next) => {
    try {
      const result = await db.query(
        `SELECT u.id, u.username, u.full_name, u.role, u.branch_id, b.name AS branch_name, u.active, u.created_at
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         ORDER BY u.id ASC`
      );
      res.json({ users: result.rows });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', requireRole('ADMIN'), async (req, res, next) => {
    try {
      const { username, full_name, password, role, branch_id = null } = req.body || {};
      if (!username || !full_name || !password || !role) {
        return res.status(400).json({ error: 'username, full_name, password, and role are required' });
      }
      if (!isValidRole(role)) {
        return res.status(400).json({ error: 'role must be ADMIN, STOCK_MANAGER, or CASHIER' });
      }
      if (String(password).length < 6) {
        return res.status(400).json({ error: 'password must be at least 6 characters' });
      }

      const passwordHash = hashPassword(password);
      const result = await db.query(
        `INSERT INTO users (username, full_name, role, branch_id, password_hash)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, username, full_name, role, branch_id, active, created_at`,
        [String(username).trim().toLowerCase(), String(full_name).trim(), role, branch_id ? Number(branch_id) : null, passwordHash]
      );

      return res.status(201).json({ user: result.rows[0] });
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: 'Username already exists' });
      }
      return next(err);
    }
  });

  return router;
}

module.exports = { createUsersRouter };
