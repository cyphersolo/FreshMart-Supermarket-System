const request = require('supertest');
const { createApp } = require('../../src/app');
const { hashPassword, ROLES } = require('../../src/utils/auth');

function createMockDb() {
  const state = {
    users: [
      { id: 1, username: 'admin', full_name: 'Kigali Operations Admin', role: ROLES.ADMIN, branch_id: 1, password_hash: hashPassword('Admin@123'), active: true },
      { id: 2, username: 'stockmanager', full_name: 'Jean Stock Manager', role: ROLES.STOCK_MANAGER, branch_id: 1, password_hash: hashPassword('Stock@123'), active: true },
      { id: 3, username: 'cashier', full_name: 'Diane Cashier', role: ROLES.CASHIER, branch_id: 1, password_hash: hashPassword('Cashier@123'), active: true },
    ],
    branches: [
      { id: 1, code: 'KH-01', name: 'FreshMart Kigali Heights', location: 'KG 7 Ave', phone: '+250788100001' },
      { id: 2, code: 'KM-02', name: 'FreshMart Kimironko', location: 'KG 11 Ave', phone: '+250788100002' },
      { id: 3, code: 'NY-03', name: 'FreshMart Nyabugogo', location: 'KN 1 Rd', phone: '+250788100003' },
    ],
    products: [
      { id: 1, sku: 'FM-DAIRY-01', name: 'Inyange Fresh Milk 1L', category: 'Dairy', unit_price: '1200.00', reorder_level: 20 },
      { id: 2, sku: 'FM-BAK-02', name: 'Whole Wheat Bread 500g', category: 'Bakery', unit_price: '1500.00', reorder_level: 15 },
    ],
    inventory: [
      { branch_id: 1, product_id: 1, quantity: 40, updated_at: new Date().toISOString() },
      { branch_id: 1, product_id: 2, quantity: 8, updated_at: new Date().toISOString() },
    ],
    customers: [
      { id: 1, full_name: 'Aline Uwimana', phone: '+250788301001', email: 'aline@example.rw', loyalty_points: 295, tier: 'BRONZE' },
    ],
    supplierOrders: [
      { id: 1, supplier_id: 1, branch_id: 1, product_id: 2, quantity: 20, unit_cost: '1100.00', status: 'PENDING', ordered_at: new Date().toISOString(), received_at: null },
    ],
    sales: [],
  };

  const queryHandler = async (sql, params = []) => {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q === 'SELECT 1') return { rows: [{ '?column?': 1 }] };
    if (q.includes('FROM users WHERE LOWER(username) = LOWER($1)')) {
      const user = state.users.find((u) => u.username.toLowerCase() === String(params[0]).toLowerCase());
      return { rows: user ? [user] : [] };
    }
    if (q.includes('FROM users u LEFT JOIN branches b')) {
      return {
        rows: state.users.map((u) => ({
          id: u.id,
          username: u.username,
          full_name: u.full_name,
          role: u.role,
          branch_id: u.branch_id,
          branch_name: 'FreshMart Kigali Heights',
          active: u.active,
        })),
      };
    }
    if (q.startsWith('INSERT INTO users')) {
      const [username, full_name, role, branch_id, password_hash] = params;
      const user = { id: state.users.length + 1, username, full_name, role, branch_id, password_hash, active: true };
      state.users.push(user);
      return { rows: [user] };
    }
    if (q.startsWith('UPDATE users SET')) {
      const [full_name, role, active, branch_id, password_hash, userId] = params;
      const user = state.users.find((u) => u.id === userId);
      if (!user) return { rows: [] };
      if (full_name !== null) user.full_name = full_name;
      if (role !== null) user.role = role;
      if (active !== null) user.active = active;
      if (branch_id !== null) user.branch_id = branch_id;
      if (password_hash !== null) user.password_hash = password_hash;
      return { rows: [user] };
    }
    if (q.startsWith('DELETE FROM users WHERE id = $1')) {
      const idx = state.users.findIndex((u) => u.id === params[0]);
      if (idx === -1) return { rows: [] };
      const [removed] = state.users.splice(idx, 1);
      return { rows: [removed] };
    }
    if (q.startsWith('SELECT id, code, name, location, phone FROM branches')) {
      return { rows: state.branches };
    }
    if (q.includes('COALESCE(bi.quantity, 0) AS available')) {
      const [branchId, productId] = params;
      const p = state.products.find((item) => item.id === productId);
      if (!p) return { rows: [] };
      const inv = state.inventory.find((i) => i.branch_id === branchId && i.product_id === productId);
      return { rows: [{ id: p.id, name: p.name, unit_price: p.unit_price, available: inv ? inv.quantity : 0 }] };
    }
    if (q.includes('FROM products p LEFT JOIN branch_inventory bi')) {
      const branchId = params[0];
      const rows = state.products.map((p) => {
        const inv = state.inventory.find((i) => i.branch_id === branchId && i.product_id === p.id);
        return { ...p, quantity: inv ? inv.quantity : 0, updated_at: inv ? inv.updated_at : null };
      });
      return { rows };
    }
    if (q.startsWith('UPDATE branch_inventory SET quantity = quantity - $1')) {
      const [qty, branchId, productId] = params;
      const inv = state.inventory.find((i) => i.branch_id === branchId && i.product_id === productId);
      if (inv) inv.quantity -= qty;
      return { rows: [] };
    }
    if (q.startsWith('INSERT INTO branch_inventory') && q.includes('DO UPDATE SET quantity = EXCLUDED.quantity')) {
      const [branchId, productId, qty] = params;
      const inv = state.inventory.find((i) => i.branch_id === branchId && i.product_id === productId);
      if (inv) {
        inv.quantity = qty;
        return { rows: [inv] };
      }
      const created = { branch_id: branchId, product_id: productId, quantity: qty, updated_at: new Date().toISOString() };
      state.inventory.push(created);
      return { rows: [created] };
    }
    if (q.startsWith('INSERT INTO sales')) {
      const [branch_id, customer_id, cashier_name, payment_method, total_amount, points_earned] = params;
      const sale = {
        id: state.sales.length + 1,
        branch_id,
        customer_id,
        cashier_name,
        payment_method,
        total_amount,
        points_earned,
        created_at: new Date().toISOString(),
      };
      state.sales.push(sale);
      return { rows: [sale] };
    }
    if (q.startsWith('INSERT INTO sale_items')) {
      return { rows: [] };
    }
    if (q.startsWith('UPDATE customers SET loyalty_points = loyalty_points + $1')) {
      const [pts, customerId] = params;
      const cust = state.customers.find((c) => c.id === customerId);
      if (!cust) return { rows: [] };
      cust.loyalty_points += pts;
      return { rows: [{ id: cust.id, loyalty_points: cust.loyalty_points }] };
    }
    if (q.startsWith('UPDATE customers SET tier = $1')) {
      const [tier, customerId] = params;
      const cust = state.customers.find((c) => c.id === customerId);
      if (cust) cust.tier = tier;
      return { rows: [] };
    }
    if (q.startsWith('SELECT id, full_name, phone, email, loyalty_points, tier')) {
      return { rows: state.customers };
    }
    if (q.startsWith('SELECT id, branch_id, product_id, quantity, status FROM supplier_orders')) {
      const order = state.supplierOrders.find((o) => o.id === params[0]);
      return { rows: order ? [order] : [] };
    }
    if (q.startsWith('UPDATE supplier_orders SET status = \'RECEIVED\'')) {
      const order = state.supplierOrders.find((o) => o.id === params[0]);
      order.status = 'RECEIVED';
      order.received_at = new Date().toISOString();
      return { rows: [order] };
    }
    if (q.startsWith('INSERT INTO branch_inventory') && q.includes('branch_inventory.quantity + EXCLUDED.quantity')) {
      const [branchId, productId, qty] = params;
      const inv = state.inventory.find((i) => i.branch_id === branchId && i.product_id === productId);
      if (inv) inv.quantity += qty;
      return { rows: [] };
    }
    if (q.includes('COUNT(s.id)::int AS transactions_count')) {
      return {
        rows: state.branches.map((b) => {
          const branchSales = state.sales.filter((s) => s.branch_id === b.id);
          const revenue = branchSales.reduce((sum, s) => sum + Number(s.total_amount), 0);
          return {
            branch_id: b.id,
            code: b.code,
            branch_name: b.name,
            transactions_count: branchSales.length,
            total_revenue: revenue.toFixed(2),
            total_points_awarded: branchSales.reduce((sum, s) => sum + s.points_earned, 0),
          };
        }),
      };
    }
    if (q.includes('SUM(si.quantity)::int AS units_sold')) {
      return { rows: [] };
    }

    return { rows: [] };
  };

  return {
    state,
    query: queryHandler,
    async withTransaction(fn) {
      return fn({ query: queryHandler });
    },
  };
}

describe('FreshMart REST API Integration & RBAC Tests', () => {
  let db;
  let app;
  let adminToken;
  let stockToken;
  let cashierToken;

  beforeEach(async () => {
    db = createMockDb();
    app = createApp(db);

    const [adminRes, stockRes, cashierRes] = await Promise.all([
      request(app).post('/api/auth/login').send({ username: 'admin', password: 'Admin@123' }),
      request(app).post('/api/auth/login').send({ username: 'stockmanager', password: 'Stock@123' }),
      request(app).post('/api/auth/login').send({ username: 'cashier', password: 'Cashier@123' }),
    ]);

    adminToken = adminRes.body.token;
    stockToken = stockRes.body.token;
    cashierToken = cashierRes.body.token;
  });

  test('GET /health and GET /ready return operational status', async () => {
    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');

    const ready = await request(app).get('/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.database).toBe('connected');
  });

  test('Unauthenticated API requests return 401 and invalid login returns 401', async () => {
    const unauth = await request(app).get('/api/branches');
    expect(unauth.status).toBe(401);

    const badLogin = await request(app).post('/api/auth/login').send({ username: 'admin', password: 'wrong' });
    expect(badLogin.status).toBe(401);
  });

  test('Role-Based Access Control isolates Admin, Stock Manager, and Cashier permissions', async () => {
    const usersAsAdmin = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(usersAsAdmin.status).toBe(200);
    expect(usersAsAdmin.body.users).toHaveLength(3);

    const customersAsCashier = await request(app)
      .get('/api/customers')
      .set('Authorization', `Bearer ${cashierToken}`);
    expect(customersAsCashier.status).toBe(200);

    const restockAsCashier = await request(app)
      .patch('/api/inventory/1/1')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ quantity: 50 });
    expect(restockAsCashier.status).toBe(403);

    const reportAsStock = await request(app)
      .get('/api/reports/daily-sales')
      .set('Authorization', `Bearer ${stockToken}`);
    expect(reportAsStock.status).toBe(403);

    const saleAsStock = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${stockToken}`)
      .send({ branch_id: 1, items: [{ product_id: 1, quantity: 1 }] });
    expect(saleAsStock.status).toBe(403);
  });

  test('GET /api/branches returns all 3 Kigali branches when authenticated', async () => {
    const res = await request(app)
      .get('/api/branches')
      .set('Authorization', `Bearer ${cashierToken}`);
    expect(res.status).toBe(200);
    expect(res.body.branches).toHaveLength(3);
    expect(res.body.branches.map((b) => b.code)).toEqual(['KH-01', 'KM-02', 'NY-03']);
  });

  test('GET /api/products?branch_id=1&low_stock=true filters low-stock items for Stock Manager', async () => {
    const res = await request(app)
      .get('/api/products?branch_id=1&low_stock=true')
      .set('Authorization', `Bearer ${stockToken}`);
    expect(res.status).toBe(200);
    expect(res.body.products).toHaveLength(1);
    expect(res.body.products[0].sku).toBe('FM-BAK-02');
    expect(res.body.products[0].low_stock).toBe(true);
  });

  test('POST /api/sales by Cashier processes checkout, deducts stock, and upgrades loyalty tier', async () => {
    const res = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        branch_id: 1,
        customer_id: 1,
        cashier_name: 'Diane Cashier',
        payment_method: 'MOBILE_MONEY',
        items: [{ product_id: 1, quantity: 5 }],
      });

    expect(res.status).toBe(201);
    expect(res.body.sale.total_amount).toBe('6000.00');
    expect(res.body.sale.points_earned).toBe(6);

    const invItem = db.state.inventory.find((i) => i.branch_id === 1 && i.product_id === 1);
    expect(invItem.quantity).toBe(35);
    expect(db.state.customers[0].tier).toBe('SILVER');
  });

  test('POST /api/sales returns 409 when stock is insufficient', async () => {
    const res = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        branch_id: 1,
        items: [{ product_id: 2, quantity: 50 }],
      });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/Insufficient stock/i);
  });

  test('PATCH /api/supplier-orders/:id/receive by Stock Manager increases stock', async () => {
    const res = await request(app)
      .patch('/api/supplier-orders/1/receive')
      .set('Authorization', `Bearer ${stockToken}`);
    expect(res.status).toBe(200);
    expect(res.body.order.status).toBe('RECEIVED');

    const invItem = db.state.inventory.find((i) => i.branch_id === 1 && i.product_id === 2);
    expect(invItem.quantity).toBe(28);
  });

  test('GET /api/reports/daily-sales by Admin aggregates sales across branches', async () => {
    await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        branch_id: 1,
        items: [{ product_id: 1, quantity: 2 }],
      });

    const today = new Date().toISOString().slice(0, 10);
    const report = await request(app)
      .get(`/api/reports/daily-sales?date=${today}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(report.status).toBe(200);
    expect(report.body.totals.transactions).toBe(1);
    expect(report.body.totals.revenue).toBe(2400);
  });

  test('Admin can edit and delete other accounts while self-deletion is blocked', async () => {
    const edited = await request(app)
      .patch('/api/users/3')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ full_name: 'Diane Updated', role: 'STOCK_MANAGER', active: false });
    expect(edited.status).toBe(200);
    expect(edited.body.user.full_name).toBe('Diane Updated');
    expect(edited.body.user.role).toBe('STOCK_MANAGER');
    expect(edited.body.user.active).toBe(false);

    const selfDelete = await request(app)
      .delete('/api/users/1')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(selfDelete.status).toBe(400);

    const nonAdminEdit = await request(app)
      .patch('/api/users/2')
      .set('Authorization', `Bearer ${stockToken}`)
      .send({ full_name: 'Blocked' });
    expect(nonAdminEdit.status).toBe(403);

    const deleted = await request(app)
      .delete('/api/users/3')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleted.status).toBe(200);
    expect(deleted.body.deleted.username).toBe('cashier');
  });
});
