const express = require('express');
const { verifyPassword, signToken, getAllowedModules } = require('../utils/auth');
const { requireAuth } = require('../middleware/auth');

function createAuthRouter(db) {
  const router = express.Router();

  router.post('/login', async (req, res, next) => {
    try {
      const { username, password } = req.body || {};
      if (!username || !password) {
        return res.status(400).json({ error: 'username and password are required' });
      }

      const result = await db.query(
        `SELECT id, username, full_name, role, branch_id, password_hash, active
         FROM users
         WHERE LOWER(username) = LOWER($1)`,
        [String(username).trim()]
      );

      if (result.rows.length === 0) {
        return res.status(401).json({ error: 'Invalid username or password' });
      }

      const user = result.rows[0];
      if (!user.active) {
        return res.status(403).json({ error: 'User account is disabled' });
      }

      if (!verifyPassword(password, user.password_hash)) {
        return res.status(401).json({ error: 'Invalid username or password' });
      }

      const payload = {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        role: user.role,
        branch_id: user.branch_id,
      };
      const token = signToken(payload);

      return res.json({
        token,
        user: {
          ...payload,
          permissions: getAllowedModules(user.role),
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({
      user: {
        id: req.user.id,
        username: req.user.username,
        full_name: req.user.full_name,
        role: req.user.role,
        branch_id: req.user.branch_id,
        permissions: getAllowedModules(req.user.role),
      },
    });
  });

  return router;
}

module.exports = { createAuthRouter };
