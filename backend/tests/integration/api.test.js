const request = require('supertest');
const { createApp } = require('../../src/app');

function createMockDb() {
  const state = {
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

describe('FreshMart REST API Integration Tests', () => {
  let db;
  let app;

  beforeEach(() => {
    db = createMockDb();
    app = createApp(db);
  });

  test('GET /health and GET /ready return operational status', async () => {
    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');

    const ready = await request(app).get('/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.database).toBe('connected');
  });

  test('GET /api/branches returns all 3 Kigali branches', async () => {
    const res = await request(app).get('/api/branches');
    expect(res.status).toBe(200);
    expect(res.body.branches).toHaveLength(3);
    expect(res.body.branches.map((b) => b.code)).toEqual(['KH-01', 'KM-02', 'NY-03']);
  });

  test('GET /api/products?branch_id=1&low_stock=true filters low-stock items', async () => {
    const res = await request(app).get('/api/products?branch_id=1&low_stock=true');
    expect(res.status).toBe(200);
    expect(res.body.products).toHaveLength(1);
    expect(res.body.products[0].sku).toBe('FM-BAK-02');
    expect(res.body.products[0].low_stock).toBe(true);
  });

  test('POST /api/sales processes checkout, deducts stock, and upgrades loyalty tier', async () => {
    const res = await request(app)
      .post('/api/sales')
      .send({
        branch_id: 1,
        customer_id: 1,
        cashier_name: 'Diane N.',
        payment_method: 'MOBILE_MONEY',
        items: [
          { product_id: 1, quantity: 5 }, // 6000 RWF -> 6 points (295 + 6 = 301 -> SILVER)
        ],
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
      .send({
        branch_id: 1,
        items: [{ product_id: 2, quantity: 50 }],
      });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/Insufficient stock/i);
  });

  test('PATCH /api/supplier-orders/:id/receive marks order received and increases stock', async () => {
    const res = await request(app).patch('/api/supplier-orders/1/receive');
    expect(res.status).toBe(200);
    expect(res.body.order.status).toBe('RECEIVED');

    const invItem = db.state.inventory.find((i) => i.branch_id === 1 && i.product_id === 2);
    expect(invItem.quantity).toBe(28);
  });

  test('GET /api/reports/daily-sales aggregates sales across branches', async () => {
    await request(app)
      .post('/api/sales')
      .send({
        branch_id: 1,
        items: [{ product_id: 1, quantity: 2 }],
      });

    const today = new Date().toISOString().slice(0, 10);
    const report = await request(app).get(`/api/reports/daily-sales?date=${today}`);
    expect(report.status).toBe(200);
    expect(report.body.totals.transactions).toBe(1);
    expect(report.body.totals.revenue).toBe(2400);
  });
});
