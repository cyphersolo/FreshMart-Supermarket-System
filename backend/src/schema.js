const { hashPassword, ROLES } = require('./utils/auth');

async function ensureUsersSchema(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(60) UNIQUE NOT NULL,
      full_name VARCHAR(150) NOT NULL,
      role VARCHAR(30) NOT NULL CHECK (role IN ('ADMIN', 'STOCK_MANAGER', 'CASHIER')),
      branch_id INTEGER REFERENCES branches(id),
      password_hash TEXT NOT NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const defaultUsers = [
    {
      username: 'admin',
      full_name: 'Kigali Operations Admin',
      role: ROLES.ADMIN,
      branch_id: 1,
      secret: process.env.DEFAULT_ADMIN_PASS || 'Admin@123',
    },
    {
      username: 'stockmanager',
      full_name: 'Jean Stock Manager',
      role: ROLES.STOCK_MANAGER,
      branch_id: 1,
      secret: process.env.DEFAULT_STOCK_PASS || 'Stock@123',
    },
    {
      username: 'cashier',
      full_name: 'Diane Cashier',
      role: ROLES.CASHIER,
      branch_id: 1,
      secret: process.env.DEFAULT_CASHIER_PASS || 'Cashier@123',
    },
  ];

  for (const user of defaultUsers) {
    await db.query(
      `INSERT INTO users (username, full_name, role, branch_id, password_hash)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (username) DO NOTHING`,
      [user.username, user.full_name, user.role, user.branch_id, hashPassword(user.secret)]
    );
  }
}

module.exports = { ensureUsersSchema };
