(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FreshMartUtils = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const ROLE_TABS = {
    ADMIN: ['pos', 'inventory', 'suppliers', 'loyalty', 'reports', 'users'],
    STOCK_MANAGER: ['inventory', 'suppliers'],
    CASHIER: ['pos', 'loyalty'],
  };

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

  function canAccessTab(role, tabName) {
    const allowed = ROLE_TABS[role] || [];
    return allowed.includes(tabName);
  }

  function getRoleDisplayName(role) {
    if (role === 'ADMIN') return 'Admin';
    if (role === 'STOCK_MANAGER') return 'Stock Manager';
    if (role === 'CASHIER') return 'Cashier';
    return 'Staff';
  }

  return {
    formatRwf,
    calculateCartTotal,
    formatStockStatus,
    canAccessTab,
    getRoleDisplayName,
    ROLE_TABS,
  };
});
