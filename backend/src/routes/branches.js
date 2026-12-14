const express = require('express');

function createBranchesRouter(db) {
  const router = express.Router();

  router.get('/', async (_req, res, next) => {
    try {
      const result = await db.query(
        'SELECT id, code, name, location, phone FROM branches ORDER BY id ASC'
      );
      res.json({ branches: result.rows });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createBranchesRouter };
