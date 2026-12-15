const crypto = require('crypto');

const ROLES = Object.freeze({
  ADMIN: 'ADMIN',
  STOCK_MANAGER: 'STOCK_MANAGER',
  CASHIER: 'CASHIER',
});

const ROLE_PERMISSIONS = Object.freeze({
  ADMIN: ['pos', 'inventory', 'suppliers', 'loyalty', 'reports', 'users'],
  STOCK_MANAGER: ['inventory', 'suppliers'],
  CASHIER: ['pos', 'loyalty'],
});

function getSigningKey() {
  return process.env.AUTH_SIGNING_KEY || 'freshmart-kigali-rbac-signing-key-v1';
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) {
    return false;
  }
  const [salt, keyHex] = storedHash.split(':');
  const keyBuffer = Buffer.from(keyHex, 'hex');
  const derivedBuffer = crypto.scryptSync(String(password), salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

function signToken(payload, ttlSeconds = 8 * 60 * 60) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = Buffer.from(
    JSON.stringify({
      ...payload,
      iat: now,
      exp: now + ttlSeconds,
    })
  ).toString('base64url');

  const data = `${header}.${body}`;
  const signature = crypto.createHmac('sha256', getSigningKey()).update(data).digest('base64url');
  return `${data}.${signature}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }
  const [header, body, signature] = parts;
  const data = `${header}.${body}`;
  const expected = crypto.createHmac('sha256', getSigningKey()).update(data).digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (decoded.exp && Math.floor(Date.now() / 1000) > decoded.exp) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function getAllowedModules(role) {
  return ROLE_PERMISSIONS[role] || [];
}

function isValidRole(role) {
  return Object.values(ROLES).includes(role);
}

module.exports = {
  ROLES,
  ROLE_PERMISSIONS,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  getAllowedModules,
  isValidRole,
};
