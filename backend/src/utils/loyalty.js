/**
 * Loyalty and POS calculation helpers for FreshMart.
 * Rule: 1 loyalty point earned per 1,000 RWF spent (rounded down).
 * Tiers: BRONZE (< 300), SILVER (300..999), GOLD (>= 1000).
 */

function calculateLoyaltyPoints(totalAmount) {
  const amount = Number(totalAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return 0;
  }
  return Math.floor(amount / 1000);
}

function determineLoyaltyTier(points) {
  const numericPoints = Number(points);
  if (!Number.isFinite(numericPoints) || numericPoints < 300) {
    return 'BRONZE';
  }
  if (numericPoints < 1000) {
    return 'SILVER';
  }
  return 'GOLD';
}

function calculateSaleTotal(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Sale must contain at least one item');
  }

  let total = 0;
  for (const item of items) {
    const qty = Number(item.quantity);
    const price = Number(item.unit_price);
    if (!Number.isInteger(qty) || qty <= 0) {
      throw new Error('Item quantity must be a positive integer');
    }
    if (!Number.isFinite(price) || price < 0) {
      throw new Error('Item unit_price must be a non-negative number');
    }
    total += qty * price;
  }

  return Number(total.toFixed(2));
}

function isLowStock(quantity, reorderLevel) {
  return Number(quantity) <= Number(reorderLevel);
}

module.exports = {
  calculateLoyaltyPoints,
  determineLoyaltyTier,
  calculateSaleTotal,
  isLowStock,
};
