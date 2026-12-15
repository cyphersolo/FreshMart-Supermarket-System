const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const { requireAuth } = require('./middleware/auth');
const { createAuthRouter } = require('./routes/auth');
const { createUsersRouter } = require('./routes/users');
const { createBranchesRouter } = require('./routes/branches');
const { createInventoryRouter } = require('./routes/inventory');
const { createSalesRouter } = require('./routes/sales');
const { createSuppliersRouter } = require('./routes/suppliers');
const { createCustomersRouter } = require('./routes/customers');
const { createReportsRouter } = require('./routes/reports');

function createApp(db) {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'freshmart-api',
      version: process.env.APP_VERSION || '1.0.0',
      uptime: Math.floor(process.uptime()),
    });
  });

  app.get('/ready', async (_req, res) => {
    try {
      await db.query('SELECT 1');
      res.status(200).json({ status: 'ready', database: 'connected' });
    } catch (err) {
      res.status(503).json({ status: 'not_ready', database: 'disconnected', error: err.message });
    }
  });

  app.get('/api/status', (_req, res) => {
    res.status(200).json({ status: 'ok', service: 'freshmart-api' });
  });

  app.use('/api/auth', createAuthRouter(db));

  app.use('/api', requireAuth);
  app.use('/api/users', createUsersRouter(db));
  app.use('/api/branches', createBranchesRouter(db));
  app.use('/api', createInventoryRouter(db));
  app.use('/api/sales', createSalesRouter(db));
  app.use('/api', createSuppliersRouter(db));
  app.use('/api/customers', createCustomersRouter(db));
  app.use('/api/reports', createReportsRouter(db));

  app.use((req, res) => {
    res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
  });

  app.use((err, _req, res, _next) => {
    const status = err.statusCode || 500;
    const message = status >= 500 ? 'Internal server error' : err.message;
    if (status >= 500 && process.env.NODE_ENV !== 'test') {
      console.error('[FreshMart API Error]', err);
    }
    res.status(status).json({ error: message });
  });

  return app;
}

module.exports = { createApp };
