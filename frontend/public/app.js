(function () {
  const {
    formatRwf,
    calculateCartTotal,
    formatStockStatus,
    canAccessTab,
    getRoleDisplayName,
  } = window.FreshMartUtils;

  const TOKEN_KEY = 'freshmart_auth_token';

  const state = {
    token: sessionStorage.getItem(TOKEN_KEY) || null,
    user: null,
    branches: [],
    selectedBranchId: 1,
    products: [],
    customers: [],
    suppliers: [],
    orders: [],
    users: [],
    editingUserId: null,
    cart: [],
  };

  function showToast(msg, isError = false) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = isError ? 'toast error' : 'toast';
    setTimeout(() => el.classList.add('hidden'), 3500);
  }

  async function api(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (state.token) {
      headers.Authorization = `Bearer ${state.token}`;
    }
    const res = await fetch(path, { ...options, headers });
    const data = await res.json();
    if (res.status === 401 && path !== '/api/auth/login') {
      logout();
      throw new Error(data.error || 'Session expired, please sign in again');
    }
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  async function checkHealth() {
    const badge = document.getElementById('apiStatus');
    try {
      const res = await fetch('/api/status');
      if (res.ok) {
        badge.textContent = 'API Connected';
        badge.className = 'badge badge-ok';
      } else {
        throw new Error('Offline');
      }
    } catch {
      badge.textContent = 'API Offline';
      badge.className = 'badge badge-danger';
    }
  }

  function applyRolePermissions() {
    const role = state.user ? state.user.role : null;
    let firstVisibleTab = null;

    document.querySelectorAll('.tab').forEach((btn) => {
      const tabName = btn.dataset.tab;
      const allowed = canAccessTab(role, tabName);
      btn.classList.toggle('hidden', !allowed);
      btn.classList.remove('active');
      if (allowed && !firstVisibleTab) {
        firstVisibleTab = tabName;
      }
    });

    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    if (firstVisibleTab) {
      const firstBtn = document.querySelector(`.tab[data-tab="${firstVisibleTab}"]`);
      const firstPanel = document.getElementById(`tab-${firstVisibleTab}`);
      if (firstBtn) firstBtn.classList.add('active');
      if (firstPanel) firstPanel.classList.add('active');
    }
  }

  function setAuthenticatedUI(user) {
    state.user = user;
    document.getElementById('loginSection').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    document.getElementById('branchControl').classList.remove('hidden');
    document.getElementById('userBadgeWrap').classList.remove('hidden');

    document.getElementById('userRoleBadge').textContent = getRoleDisplayName(user.role);
    document.getElementById('userNameLabel').textContent = user.full_name;
    document.getElementById('posCashier').value = user.full_name;

    applyRolePermissions();
  }

  function logout() {
    state.token = null;
    state.user = null;
    state.cart = [];
    sessionStorage.removeItem(TOKEN_KEY);
    document.getElementById('appShell').classList.add('hidden');
    document.getElementById('branchControl').classList.add('hidden');
    document.getElementById('userBadgeWrap').classList.add('hidden');
    document.getElementById('loginSection').classList.remove('hidden');
  }

  async function loadBranches() {
    const data = await api('/api/branches');
    state.branches = data.branches;
    const select = document.getElementById('branchSelect');
    select.innerHTML = state.branches
      .map((b) => `<option value="${b.id}">${b.code} - ${b.name}</option>`)
      .join('');
    if (state.branches.length > 0) {
      state.selectedBranchId = Number(select.value);
    }
  }

  async function loadProducts() {
    const data = await api(`/api/products?branch_id=${state.selectedBranchId}`);
    state.products = data.products;
    renderPosCatalog();
    renderInventory();
    renderOrderProductOptions();
  }

  function renderPosCatalog() {
    const grid = document.getElementById('posCatalog');
    grid.innerHTML = state.products
      .map((p) => {
        const status = formatStockStatus(p.quantity, p.reorder_level);
        return `
          <div class="product-tile">
            <div>
              <h3>${p.name}</h3>
              <div class="muted">${p.category} &bull; Stock: ${p.quantity}</div>
            </div>
            <div>
              <strong>${formatRwf(p.unit_price)}</strong>
              <span class="badge badge-${status.tone}">${status.label}</span>
            </div>
            <button class="btn-small" onclick="window.addToCart(${p.id})" ${p.quantity <= 0 ? 'disabled' : ''}>
              + Add to Cart
            </button>
          </div>
        `;
      })
      .join('');
  }

  window.addToCart = function (productId) {
    const product = state.products.find((p) => p.id === productId);
    if (!product || product.quantity <= 0) return;
    const existing = state.cart.find((c) => c.product_id === productId);
    if (existing) {
      if (existing.quantity < product.quantity) existing.quantity += 1;
    } else {
      state.cart.push({
        product_id: product.id,
        name: product.name,
        unit_price: Number(product.unit_price),
        quantity: 1,
      });
    }
    renderCart();
  };

  window.removeFromCart = function (productId) {
    state.cart = state.cart.filter((c) => c.product_id !== productId);
    renderCart();
  };

  function renderCart() {
    const body = document.getElementById('cartBody');
    body.innerHTML = state.cart
      .map(
        (item) => `
        <tr>
          <td>${item.name}</td>
          <td>${item.quantity}</td>
          <td>${formatRwf(item.unit_price * item.quantity)}</td>
          <td><button class="btn-small" onclick="window.removeFromCart(${item.product_id})">Remove</button></td>
        </tr>
      `
      )
      .join('');
    document.getElementById('cartTotal').textContent = formatRwf(calculateCartTotal(state.cart));
  }

  function renderInventory() {
    const body = document.getElementById('inventoryBody');
    const canRestock = state.user && canAccessTab(state.user.role, 'inventory');
    body.innerHTML = state.products
      .map((p) => {
        const status = formatStockStatus(p.quantity, p.reorder_level);
        return `
          <tr>
            <td>${p.sku}</td>
            <td>${p.name}</td>
            <td>${p.category}</td>
            <td>${formatRwf(p.unit_price)}</td>
            <td>${p.quantity}</td>
            <td><span class="badge badge-${status.tone}">${status.label}</span></td>
            <td>${canRestock ? `<button class="btn-small" onclick="window.restockProduct(${p.id}, ${p.quantity + 20})">+20 Units</button>` : '-'}</td>
          </tr>
        `;
      })
      .join('');
  }

  window.restockProduct = async function (productId, nextQty) {
    try {
      await api(`/api/inventory/${state.selectedBranchId}/${productId}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity: nextQty }),
      });
      showToast('Inventory updated');
      await loadProducts();
    } catch (err) {
      showToast(err.message, true);
    }
  };

  async function loadCustomers() {
    if (!state.user || !canAccessTab(state.user.role, 'loyalty')) return;
    const data = await api('/api/customers');
    state.customers = data.customers;
    document.getElementById('posCustomer').innerHTML =
      '<option value="">Walk-in Customer</option>' +
      state.customers.map((c) => `<option value="${c.id}">${c.full_name} (${c.tier} - ${c.loyalty_points} pts)</option>`).join('');

    document.getElementById('customersBody').innerHTML = state.customers
      .map((c) => `<tr><td>${c.full_name}</td><td>${c.phone}</td><td><span class="badge badge-ok">${c.tier}</span></td><td>${c.loyalty_points}</td></tr>`)
      .join('');
  }

  async function loadSuppliersAndOrders() {
    if (!state.user || !canAccessTab(state.user.role, 'suppliers')) return;
    const [supData, ordData] = await Promise.all([
      api('/api/suppliers'),
      api(`/api/supplier-orders?branch_id=${state.selectedBranchId}`),
    ]);
    state.suppliers = supData.suppliers;
    state.orders = ordData.orders;

    document.getElementById('orderSupplier').innerHTML = state.suppliers
      .map((s) => `<option value="${s.id}">${s.name}</option>`)
      .join('');

    document.getElementById('ordersBody').innerHTML = state.orders
      .map(
        (o) => `
        <tr>
          <td>${o.supplier_name}</td>
          <td>${o.product_name}</td>
          <td>${o.quantity}</td>
          <td><span class="badge ${o.status === 'RECEIVED' ? 'badge-ok' : 'badge-warning'}">${o.status}</span></td>
          <td>${o.status === 'PENDING' ? `<button class="btn-small" onclick="window.receiveOrder(${o.id})">Receive</button>` : '-'}</td>
        </tr>
      `
      )
      .join('');
  }

  function renderOrderProductOptions() {
    document.getElementById('orderProduct').innerHTML = state.products
      .map((p) => `<option value="${p.id}">${p.name}</option>`)
      .join('');
  }

  window.receiveOrder = async function (orderId) {
    try {
      await api(`/api/supplier-orders/${orderId}/receive`, { method: 'PATCH' });
      showToast('Supplier order received and stock incremented');
      await Promise.all([loadSuppliersAndOrders(), loadProducts()]);
    } catch (err) {
      showToast(err.message, true);
    }
  };

  async function loadDailyReport() {
    if (!state.user || !canAccessTab(state.user.role, 'reports')) return;
    const dateInput = document.getElementById('reportDate');
    const date = dateInput.value || new Date().toISOString().slice(0, 10);
    dateInput.value = date;

    const data = await api(`/api/reports/daily-sales?date=${date}`);
    document.getElementById('reportStats').innerHTML = `
      <div class="stat-box"><span>Report Date</span><strong>${data.date}</strong></div>
      <div class="stat-box"><span>Total Transactions</span><strong>${data.totals.transactions}</strong></div>
      <div class="stat-box"><span>Total Revenue</span><strong>${formatRwf(data.totals.revenue)}</strong></div>
    `;
    document.getElementById('reportBody').innerHTML = data.branches
      .map(
        (b) => `
        <tr>
          <td>${b.code}</td>
          <td>${b.branch_name}</td>
          <td>${b.transactions_count}</td>
          <td>${formatRwf(b.total_revenue)}</td>
          <td>${b.total_points_awarded}</td>
        </tr>
      `
      )
      .join('');
  }

  function resetUserForm() {
    state.editingUserId = null;
    const form = document.getElementById('userForm');
    form.reset();
    document.getElementById('userFormTitle').textContent = 'Create Staff Account';
    document.getElementById('newUsername').disabled = false;
    document.getElementById('userActiveRow').classList.add('hidden');
    document.getElementById('newPasswordLabel').textContent = 'Password (min 6 chars)';
    document.getElementById('newPassword').required = true;
    document.getElementById('userSubmitBtn').textContent = 'Create User';
    document.getElementById('cancelEditUserBtn').classList.add('hidden');
  }

  window.startEditUser = function (userId) {
    const user = state.users.find((u) => u.id === userId);
    if (!user) return;
    state.editingUserId = user.id;
    document.getElementById('userFormTitle').textContent = `Edit Account: ${user.username}`;
    document.getElementById('newUsername').value = user.username;
    document.getElementById('newUsername').disabled = true;
    document.getElementById('newFullName').value = user.full_name;
    document.getElementById('newRole').value = user.role;
    document.getElementById('newActive').value = String(user.active);
    document.getElementById('userActiveRow').classList.remove('hidden');
    document.getElementById('newPasswordLabel').textContent = 'New Password (optional)';
    document.getElementById('newPassword').value = '';
    document.getElementById('newPassword').required = false;
    document.getElementById('userSubmitBtn').textContent = 'Save Changes';
    document.getElementById('cancelEditUserBtn').classList.remove('hidden');
  };

  window.deleteUserAccount = async function (userId, username) {
    if (!window.confirm(`Delete staff account "${username}"?`)) return;
    try {
      await api(`/api/users/${userId}`, { method: 'DELETE' });
      if (state.editingUserId === userId) {
        resetUserForm();
      }
      showToast(`Deleted user "${username}"`);
      await loadUsers();
    } catch (err) {
      showToast(err.message, true);
    }
  };

  async function loadUsers() {
    if (!state.user || !canAccessTab(state.user.role, 'users')) return;
    const data = await api('/api/users');
    state.users = data.users;
    document.getElementById('usersBody').innerHTML = state.users
      .map((u) => {
        const isSelf = state.user && u.id === state.user.id;
        return `
        <tr>
          <td>${u.username}</td>
          <td>${u.full_name}</td>
          <td><span class="badge badge-ok">${getRoleDisplayName(u.role)}</span></td>
          <td><span class="badge ${u.active ? 'badge-ok' : 'badge-danger'}">${u.active ? 'Active' : 'Disabled'}</span></td>
          <td class="inline-controls">
            <button class="btn-small" type="button" onclick="window.startEditUser(${u.id})">Edit</button>
            ${isSelf ? '<span class="muted">You</span>' : `<button class="btn-danger-small" type="button" onclick="window.deleteUserAccount(${u.id}, '${u.username}')">Delete</button>`}
          </td>
        </tr>
      `;
      })
      .join('');
  }

  async function loadAuthorizedData() {
    await loadBranches();
    await Promise.all([
      loadProducts(),
      loadCustomers(),
      loadSuppliersAndOrders(),
      loadDailyReport(),
      loadUsers(),
    ]);
  }

  document.querySelectorAll('.quick-role-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('loginUsername').value = btn.dataset.user;
      document.getElementById('loginPassword').value = btn.dataset.pass;
    });
  });

  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('loginError');
    errEl.classList.add('hidden');
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: document.getElementById('loginUsername').value,
          password: document.getElementById('loginPassword').value,
        }),
      });
      state.token = data.token;
      sessionStorage.setItem(TOKEN_KEY, data.token);
      setAuthenticatedUI(data.user);
      await loadAuthorizedData();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  });

  document.getElementById('logoutBtn').addEventListener('click', logout);

  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });

  document.getElementById('branchSelect').addEventListener('change', async (e) => {
    state.selectedBranchId = Number(e.target.value);
    state.cart = [];
    renderCart();
    await Promise.all([loadProducts(), loadSuppliersAndOrders()]);
  });

  document.getElementById('checkoutBtn').addEventListener('click', async () => {
    if (state.cart.length === 0) {
      showToast('Add at least one item to the cart first', true);
      return;
    }
    try {
      const customerVal = document.getElementById('posCustomer').value;
      await api('/api/sales', {
        method: 'POST',
        body: JSON.stringify({
          branch_id: state.selectedBranchId,
          customer_id: customerVal ? Number(customerVal) : null,
          cashier_name: document.getElementById('posCashier').value || state.user.full_name,
          payment_method: document.getElementById('posPayment').value,
          items: state.cart.map((c) => ({ product_id: c.product_id, quantity: c.quantity })),
        }),
      });
      state.cart = [];
      renderCart();
      showToast('Sale completed and inventory updated');
      await Promise.all([loadProducts(), loadCustomers(), loadDailyReport()]);
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('supplierOrderForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/supplier-orders', {
        method: 'POST',
        body: JSON.stringify({
          supplier_id: Number(document.getElementById('orderSupplier').value),
          branch_id: state.selectedBranchId,
          product_id: Number(document.getElementById('orderProduct').value),
          quantity: Number(document.getElementById('orderQty').value),
          unit_cost: Number(document.getElementById('orderCost').value),
        }),
      });
      showToast('Supplier order placed');
      await loadSuppliersAndOrders();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('customerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/customers', {
        method: 'POST',
        body: JSON.stringify({
          full_name: document.getElementById('custName').value,
          phone: document.getElementById('custPhone').value,
          email: document.getElementById('custEmail').value || null,
        }),
      });
      e.target.reset();
      showToast('Loyalty customer registered');
      await loadCustomers();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('userForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      if (state.editingUserId) {
        const body = {
          full_name: document.getElementById('newFullName').value,
          role: document.getElementById('newRole').value,
          active: document.getElementById('newActive').value === 'true',
        };
        const pwd = document.getElementById('newPassword').value;
        if (pwd) body.password = pwd;
        await api(`/api/users/${state.editingUserId}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
        showToast('Staff account updated');
      } else {
        await api('/api/users', {
          method: 'POST',
          body: JSON.stringify({
            username: document.getElementById('newUsername').value,
            full_name: document.getElementById('newFullName').value,
            role: document.getElementById('newRole').value,
            password: document.getElementById('newPassword').value,
          }),
        });
        showToast('Staff user created');
      }
      resetUserForm();
      await loadUsers();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('cancelEditUserBtn').addEventListener('click', resetUserForm);

  document.getElementById('refreshInvBtn').addEventListener('click', loadProducts);
  document.getElementById('loadReportBtn').addEventListener('click', loadDailyReport);
  document.getElementById('printReportBtn').addEventListener('click', () => {
    window.print();
  });

  async function init() {
    await checkHealth();
    if (!state.token) return;
    try {
      const me = await api('/api/auth/me');
      setAuthenticatedUI(me.user);
      await loadAuthorizedData();
    } catch {
      logout();
    }
  }

  init().catch((err) => showToast(err.message, true));
})();
