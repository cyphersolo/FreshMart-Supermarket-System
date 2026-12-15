const {
  ROLES,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  getAllowedModules,
  isValidRole,
} = require('../../src/utils/auth');

describe('FreshMart Auth & RBAC Helpers (Unit Tests)', () => {
  test('hashPassword and verifyPassword validate matching and non-matching secrets', () => {
    const hash = hashPassword('Admin@123');
    expect(hash).toContain(':');
    expect(verifyPassword('Admin@123', hash)).toBe(true);
    expect(verifyPassword('WrongPass', hash)).toBe(false);
    expect(verifyPassword('Admin@123', 'invalid-format')).toBe(false);
  });

  test('signToken and verifyToken round-trip payload and reject tampering', () => {
    const token = signToken({ id: 1, username: 'admin', role: ROLES.ADMIN });
    const decoded = verifyToken(token);
    expect(decoded.username).toBe('admin');
    expect(decoded.role).toBe('ADMIN');

    const tampered = `${token.slice(0, -4)}xxxx`;
    expect(verifyToken(tampered)).toBeNull();
  });

  test('getAllowedModules enforces distinct permissions for Admin, Stock Manager, and Cashier', () => {
    expect(getAllowedModules(ROLES.ADMIN)).toEqual(['pos', 'inventory', 'suppliers', 'loyalty', 'reports', 'users']);
    expect(getAllowedModules(ROLES.STOCK_MANAGER)).toEqual(['inventory', 'suppliers']);
    expect(getAllowedModules(ROLES.CASHIER)).toEqual(['pos', 'loyalty']);
    expect(getAllowedModules('UNKNOWN')).toEqual([]);
  });

  test('isValidRole accepts only ADMIN, STOCK_MANAGER, and CASHIER', () => {
    expect(isValidRole('ADMIN')).toBe(true);
    expect(isValidRole('STOCK_MANAGER')).toBe(true);
    expect(isValidRole('CASHIER')).toBe(true);
    expect(isValidRole('GUEST')).toBe(false);
  });
});
