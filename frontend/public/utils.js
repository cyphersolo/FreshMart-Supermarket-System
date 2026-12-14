(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FreshMartUtils = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  function formatRwf(amount) {
    const num = Number(amount || 0);
    return `${Math.round(num).toLocaleString('en-US')} RWF`;
  }

  function calculateCartTotal(cartItems) {
    if (!Array.isArray(cartItems)) return 0;
    return cartItems.reduce((sum, item) => sum + Number(item.unit_price) * Number(item.quantity), 0);
  }

  function formatStockStatus(quantity, reorderLevel) {
    if (Number(quantity) <= 0) return { label: 'Out of Stock', tone: 'danger' };
    if (Number(quantity) <= Number(reorderLevel)) return { label: 'Low Stock', tone: 'warning' };
    return { label: 'In Stock', tone: 'ok' };
  }

  return { formatRwf, calculateCartTotal, formatStockStatus };
});
