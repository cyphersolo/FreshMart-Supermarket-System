-- FreshMart Supermarket Management System - PostgreSQL Schema & Seed Data
-- Supports 3 Kigali branches: POS, Inventory, Supplier Ordering, Loyalty, Daily Reports

CREATE TABLE IF NOT EXISTS branches (
    id SERIAL PRIMARY KEY,
    code VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(120) NOT NULL,
    location VARCHAR(200) NOT NULL,
    phone VARCHAR(30) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
    id SERIAL PRIMARY KEY,
    sku VARCHAR(40) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    category VARCHAR(80) NOT NULL,
    unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    reorder_level INTEGER NOT NULL DEFAULT 15 CHECK (reorder_level >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS branch_inventory (
    branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (branch_id, product_id)
);

CREATE TABLE IF NOT EXISTS suppliers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    contact_email VARCHAR(150) NOT NULL,
    phone VARCHAR(40) NOT NULL,
    category VARCHAR(80) NOT NULL
);

CREATE TABLE IF NOT EXISTS supplier_orders (
    id SERIAL PRIMARY KEY,
    supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
    branch_id INTEGER NOT NULL REFERENCES branches(id),
    product_id INTEGER NOT NULL REFERENCES products(id),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_cost NUMERIC(12, 2) NOT NULL CHECK (unit_cost >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'RECEIVED', 'CANCELLED')),
    ordered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    received_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS customers (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    phone VARCHAR(30) UNIQUE NOT NULL,
    email VARCHAR(150),
    loyalty_points INTEGER NOT NULL DEFAULT 0 CHECK (loyalty_points >= 0),
    tier VARCHAR(20) NOT NULL DEFAULT 'BRONZE' CHECK (tier IN ('BRONZE', 'SILVER', 'GOLD')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sales (
    id SERIAL PRIMARY KEY,
    branch_id INTEGER NOT NULL REFERENCES branches(id),
    customer_id INTEGER REFERENCES customers(id),
    cashier_name VARCHAR(100) NOT NULL DEFAULT 'Cashier-1',
    payment_method VARCHAR(30) NOT NULL DEFAULT 'CASH' CHECK (payment_method IN ('CASH', 'MOBILE_MONEY', 'CARD')),
    total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
    points_earned INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sale_items (
    id SERIAL PRIMARY KEY,
    sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    line_total NUMERIC(12, 2) NOT NULL CHECK (line_total >= 0)
);

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(60) UNIQUE NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    role VARCHAR(30) NOT NULL CHECK (role IN ('ADMIN', 'STOCK_MANAGER', 'CASHIER')),
    branch_id INTEGER REFERENCES branches(id),
    password_hash TEXT NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sales_branch_created ON sales(branch_id, created_at);
CREATE INDEX IF NOT EXISTS idx_inventory_branch ON branch_inventory(branch_id);

-- Seed 3 Kigali Branches
INSERT INTO branches (code, name, location, phone) VALUES
    ('KH-01', 'FreshMart Kigali Heights', 'KG 7 Ave, Kimihurura, Kigali', '+250 788 100 001'),
    ('KM-02', 'FreshMart Kimironko', 'KG 11 Ave, Kimironko, Kigali', '+250 788 100 002'),
    ('NY-03', 'FreshMart Nyabugogo', 'KN 1 Rd, Nyabugogo, Kigali', '+250 788 100 003')
ON CONFLICT (code) DO NOTHING;

-- Seed Products (prices in RWF)
INSERT INTO products (sku, name, category, unit_price, reorder_level) VALUES
    ('FM-DAIRY-01', 'Inyange Fresh Milk 1L', 'Dairy', 1200.00, 20),
    ('FM-BAK-02', 'Whole Wheat Bread 500g', 'Bakery', 1500.00, 15),
    ('FM-GRO-03', 'Basmati Rice 5kg', 'Grains & Staples', 9500.00, 10),
    ('FM-BEV-04', 'Rwandan Arabica Coffee 250g', 'Beverages', 4800.00, 12),
    ('FM-PRD-05', 'Fresh Avocados (Pack of 4)', 'Produce', 2000.00, 25),
    ('FM-GRO-06', 'Cooking Oil 2L', 'Pantry', 5600.00, 15)
ON CONFLICT (sku) DO NOTHING;

-- Seed Initial Inventory across all 3 Kigali branches
INSERT INTO branch_inventory (branch_id, product_id, quantity)
SELECT b.id, p.id,
    CASE
        WHEN b.code = 'KH-01' AND p.sku = 'FM-BAK-02' THEN 8
        WHEN b.code = 'KM-02' AND p.sku = 'FM-DAIRY-01' THEN 12
        ELSE 45
    END
FROM branches b
CROSS JOIN products p
ON CONFLICT (branch_id, product_id) DO NOTHING;

-- Seed Suppliers
INSERT INTO suppliers (name, contact_email, phone, category)
SELECT * FROM (VALUES
    ('Inyange Industries Ltd', 'orders@inyange.rw', '+250 788 200 100', 'Dairy & Beverages'),
    ('Kigali Harvest Farms', 'supply@kigaliharvest.rw', '+250 788 200 200', 'Produce & Grains'),
    ('Rwanda Bakery Co.', 'wholesale@rwandabakery.rw', '+250 788 200 300', 'Bakery')
) AS v(name, contact_email, phone, category)
WHERE NOT EXISTS (SELECT 1 FROM suppliers LIMIT 1);

-- Seed Sample Loyalty Customers
INSERT INTO customers (full_name, phone, email, loyalty_points, tier) VALUES
    ('Aline Uwimana', '+250788301001', 'aline.uwimana@example.rw', 420, 'SILVER'),
    ('Jean-Paul Habimana', '+250788301002', 'jp.habimana@example.rw', 1250, 'GOLD'),
    ('Claire Mukamana', '+250788301003', 'claire.m@example.rw', 95, 'BRONZE')
ON CONFLICT (phone) DO NOTHING;

-- Seed Sample Supplier Order
INSERT INTO supplier_orders (supplier_id, branch_id, product_id, quantity, unit_cost, status)
SELECT s.id, b.id, p.id, 30, 1100.00, 'PENDING'
FROM suppliers s, branches b, products p
WHERE s.name = 'Rwanda Bakery Co.' AND b.code = 'KH-01' AND p.sku = 'FM-BAK-02'
  AND NOT EXISTS (SELECT 1 FROM supplier_orders LIMIT 1);

-- Seed Sample Completed Sale for Today's Reporting
DO $$
DECLARE
    v_sale_id INTEGER;
    v_branch_id INTEGER;
    v_customer_id INTEGER;
    v_prod1_id INTEGER;
    v_prod2_id INTEGER;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM sales LIMIT 1) THEN
        SELECT id INTO v_branch_id FROM branches WHERE code = 'KH-01';
        SELECT id INTO v_customer_id FROM customers WHERE phone = '+250788301001';
        SELECT id INTO v_prod1_id FROM products WHERE sku = 'FM-DAIRY-01';
        SELECT id INTO v_prod2_id FROM products WHERE sku = 'FM-BEV-04';

        INSERT INTO sales (branch_id, customer_id, cashier_name, payment_method, total_amount, points_earned)
        VALUES (v_branch_id, v_customer_id, 'Diane N.', 'MOBILE_MONEY', 7200.00, 7)
        RETURNING id INTO v_sale_id;

        INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, line_total) VALUES
            (v_sale_id, v_prod1_id, 2, 1200.00, 2400.00),
            (v_sale_id, v_prod2_id, 1, 4800.00, 4800.00);
    END IF;
END $$;
