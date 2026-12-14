const {
  calculateLoyaltyPoints,
  determineLoyaltyTier,
  calculateSaleTotal,
  isLowStock,
} = require('../../src/utils/loyalty');

describe('FreshMart Loyalty & POS Business Logic (Unit Tests)', () => {
  test('calculateLoyaltyPoints awards 1 point per 1000 RWF spent', () => {
    expect(calculateLoyaltyPoints(0)).toBe(0);
    expect(calculateLoyaltyPoints(-500)).toBe(0);
    expect(calculateLoyaltyPoints(999)).toBe(0);
    expect(calculateLoyaltyPoints(1000)).toBe(1);
    expect(calculateLoyaltyPoints(7200)).toBe(7);
  });

  test('determineLoyaltyTier classifies BRONZE, SILVER, and GOLD thresholds', () => {
    expect(determineLoyaltyTier(0)).toBe('BRONZE');
    expect(determineLoyaltyTier(299)).toBe('BRONZE');
    expect(determineLoyaltyTier(300)).toBe('SILVER');
    expect(determineLoyaltyTier(999)).toBe('SILVER');
    expect(determineLoyaltyTier(1000)).toBe('GOLD');
  });

  test('calculateSaleTotal sums item quantities and unit prices accurately', () => {
    const total = calculateSaleTotal([
      { quantity: 2, unit_price: 1200 },
      { quantity: 1, unit_price: 4800 },
    ]);
    expect(total).toBe(7200);
  });

  test('calculateSaleTotal throws on invalid items', () => {
    expect(() => calculateSaleTotal([])).toThrow('at least one item');
    expect(() => calculateSaleTotal([{ quantity: 0, unit_price: 1200 }])).toThrow('positive integer');
    expect(() => calculateSaleTotal([{ quantity: 1, unit_price: -10 }])).toThrow('non-negative');
  });

  test('isLowStock detects inventory at or below reorder threshold', () => {
    expect(isLowStock(8, 15)).toBe(true);
    expect(isLowStock(15, 15)).toBe(true);
    expect(isLowStock(16, 15)).toBe(false);
  });
});
