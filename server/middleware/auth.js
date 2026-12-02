const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { getDb } = require('../db/connection');

const COOKIE_NAME = 'foodbridge_token';

function extractToken(req) {
  if (req.cookies && req.cookies[COOKIE_NAME]) {
    return req.cookies[COOKIE_NAME];
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7);
  }
  return null;
}

function getOrgRecord(db, userId, role) {
  const tableMap = {
    hotel: 'hotels',
    ngo: 'ngos',
    municipal: 'municipal_authorities',
    bioreactor: 'bio_reactor_facilities',
  };
  const table = tableMap[role];
  if (!table) return null;
  return db.prepare(`SELECT * FROM ${table} WHERE user_id = ?`).get(userId);
}

function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    const db = getDb();
    const user = db
      .prepare('SELECT id, email, full_name, phone, role, is_active, last_login_at, is_demo, created_at FROM users WHERE id = ?')
      .get(payload.sub);

    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'Account is inactive or not found' });
    }

    req.user = user;
    req.org = getOrgRecord(db, user.id, user.role);
    if (user.role === 'volunteer') {
      req.volunteer = db.prepare('SELECT * FROM volunteers WHERE user_id = ?').get(user.id);
    }
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
}

function optionalAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return next();
  }
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    const db = getDb();
    const user = db
      .prepare('SELECT id, email, full_name, phone, role, is_active, is_demo FROM users WHERE id = ?')
      .get(payload.sub);
    if (user && user.is_active) {
      req.user = user;
      req.org = getOrgRecord(db, user.id, user.role);
    }
  } catch (_) {
    // Ignore invalid optional token
  }
  return next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient role permissions' });
    }
    return next();
  };
}

function requireApprovedOrg(req, res, next) {
  const orgRoles = ['hotel', 'ngo', 'municipal', 'bioreactor'];
  if (!orgRoles.includes(req.user.role)) {
    return next();
  }
  if (!req.org) {
    return res.status(403).json({ error: 'Organization profile is not registered yet.' });
  }
  if (req.org.approval_status !== 'approved') {
    return res.status(403).json({
      error: `Organization is currently ${req.org.approval_status}. Admin approval is required before operating.`,
    });
  }
  return next();
}

module.exports = {
  COOKIE_NAME,
  requireAuth,
  optionalAuth,
  requireRole,
  requireApprovedOrg,
};
