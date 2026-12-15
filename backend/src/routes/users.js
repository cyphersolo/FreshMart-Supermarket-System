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

  router.patch('/:id', requireRole('ADMIN'), async (req, res, next) => {
    try {
      const userId = Number(req.params.id);
      if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({ error: 'Invalid user id' });
      }

      const { full_name, role, active, branch_id, password } = req.body || {};
      if (role !== undefined && !isValidRole(role)) {
        return res.status(400).json({ error: 'role must be ADMIN, STOCK_MANAGER, or CASHIER' });
      }
      if (password !== undefined && password !== '' && String(password).length < 6) {
        return res.status(400).json({ error: 'password must be at least 6 characters' });
      }
      if (userId === req.user.id && ((role && role !== 'ADMIN') || active === false)) {
        return res.status(400).json({ error: 'You cannot demote or disable your own active admin account' });
      }

      const nextName = full_name !== undefined ? String(full_name).trim() : null;
      const nextRole = role !== undefined ? role : null;
      const nextActive = typeof active === 'boolean' ? active : null;
      const nextBranch = branch_id !== undefined && branch_id !== null ? Number(branch_id) : null;
      const nextHash = password ? hashPassword(password) : null;

      if (!nextName && !nextRole && nextActive === null && nextBranch === null && !nextHash) {
        return res.status(400).json({ error: 'Provide at least one field to update' });
      }

      const result = await db.query(
        `UPDATE users
         SET full_name = COALESCE($1, full_name),
             role = COALESCE($2, role),
             active = COALESCE($3, active),
             branch_id = COALESCE($4, branch_id),
             password_hash = COALESCE($5, password_hash)
         WHERE id = $6
         RETURNING id, username, full_name, role, branch_id, active, created_at`,
        [nextName, nextRole, nextActive, nextBranch, nextHash, userId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }
      return res.json({ user: result.rows[0] });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:id', requireRole('ADMIN'), async (req, res, next) => {
    try {
      const userId = Number(req.params.id);
      if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({ error: 'Invalid user id' });
      }
      if (userId === req.user.id) {
        return res.status(400).json({ error: 'You cannot delete your own active admin account' });
      }

      const result = await db.query(
        'DELETE FROM users WHERE id = $1 RETURNING id, username, full_name, role',
        [userId]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }
      return res.json({ deleted: result.rows[0] });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createUsersRouter };
