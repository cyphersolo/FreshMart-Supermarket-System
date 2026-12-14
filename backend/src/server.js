const { createDb } = require('./db');
const { createApp } = require('./app');

const PORT = Number(process.env.PORT || 4000);
const db = createDb();
const app = createApp(db);

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`FreshMart API listening on port ${PORT}`);
});

async function shutdown(signal) {
  console.log(`Received ${signal}. Draining active connections before shutdown...`);
  server.close(async () => {
    try {
      await db.close();
      console.log('Database pool closed. Exiting cleanly.');
      process.exit(0);
    } catch (err) {
      console.error('Error closing database pool:', err);
      process.exit(1);
    }
  });

  setTimeout(() => {
    console.error('Forced shutdown after timeout.');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
