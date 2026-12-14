const test = require('node:test');
const assert = require('node:assert/strict');
const { formatRwf, calculateCartTotal, formatStockStatus } = require('../public/utils');

test('formatRwf formats Rwandan Franc amounts cleanly', () => {
  assert.equal(formatRwf(7200), '7,200 RWF');
  assert.equal(formatRwf(0), '0 RWF');
});

test('calculateCartTotal sums POS cart items', () => {
  const total = calculateCartTotal([
    { unit_price: 1200, quantity: 2 },
    { unit_price: 1500, quantity: 1 },
  ]);
  assert.equal(total, 3900);
});

test('formatStockStatus returns accurate stock badges', () => {
  assert.deepEqual(formatStockStatus(0, 15), { label: 'Out of Stock', tone: 'danger' });
  assert.deepEqual(formatStockStatus(8, 15), { label: 'Low Stock', tone: 'warning' });
  assert.deepEqual(formatStockStatus(30, 15), { label: 'In Stock', tone: 'ok' });
});
