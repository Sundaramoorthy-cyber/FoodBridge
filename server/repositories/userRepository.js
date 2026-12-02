const crypto = require('crypto');
const { getDb } = require('../db/connection');

function findByEmail(email) {
  return getDb().prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(email);
}

function findById(id) {
  return getDb()
    .prepare('SELECT id, email, full_name, phone, role, is_active, last_login_at, is_demo, created_at, updated_at FROM users WHERE id = ?')
    .get(id);
}

function createUser({ email, passwordHash, fullName, phone, role, isDemo = 0 }) {
  const id = crypto.randomUUID();
  getDb()
    .prepare(
      `INSERT INTO users (id, email, password_hash, full_name, phone, role, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(id, email.toLowerCase(), passwordHash, fullName, phone || '', role, isDemo ? 1 : 0);
  return findById(id);
}

function updateLastLogin(userId) {
  getDb()
    .prepare("UPDATE users SET last_login_at = datetime('now'), updated_at = datetime('now') WHERE id = ?")
    .run(userId);
}

function updateProfile(userId, { fullName, phone }) {
  getDb()
    .prepare("UPDATE users SET full_name = ?, phone = ?, updated_at = datetime('now') WHERE id = ?")
    .run(fullName, phone || '', userId);
  return findById(userId);
}

function setResetToken(userId, tokenHash, expiresAtIso) {
  getDb()
    .prepare(
      "UPDATE users SET reset_token = ?, reset_token_expires_at = ?, updated_at = datetime('now') WHERE id = ?"
    )
    .run(tokenHash, expiresAtIso, userId);
}

function findByResetToken(tokenHash) {
  return getDb()
    .prepare(
      "SELECT * FROM users WHERE reset_token = ? AND reset_token_expires_at > datetime('now')"
    )
    .get(tokenHash);
}

function updatePassword(userId, passwordHash) {
  getDb()
    .prepare(
      "UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires_at = NULL, updated_at = datetime('now') WHERE id = ?"
    )
    .run(passwordHash, userId);
}

function findAdminIds() {
  return getDb()
    .prepare("SELECT id FROM users WHERE role = 'admin' AND is_active = 1")
    .all()
    .map((r) => r.id);
}

module.exports = {
  findByEmail,
  findById,
  createUser,
  updateLastLogin,
  updateProfile,
  setResetToken,
  findByResetToken,
  updatePassword,
  findAdminIds,
};
