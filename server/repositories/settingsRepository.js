const crypto = require('crypto');
const { getDb } = require('../db/connection');

function getAll() {
  return getDb().prepare('SELECT * FROM settings ORDER BY key ASC').all();
}

function getByKey(key) {
  return getDb().prepare('SELECT * FROM settings WHERE key = ?').get(key);
}

function getNumeric(key, fallback) {
  const row = getByKey(key);
  if (!row) return fallback;
  const num = Number(row.value);
  return Number.isFinite(num) ? num : fallback;
}

function upsert(key, value, description = '', updatedBy = null) {
  const db = getDb();
  const existing = getByKey(key);
  if (existing) {
    db.prepare(
      "UPDATE settings SET value = ?, description = COALESCE(NULLIF(?, ''), description), updated_by = ?, updated_at = datetime('now') WHERE key = ?"
    ).run(String(value), description, updatedBy, key);
  } else {
    db.prepare(
      'INSERT INTO settings (id, key, value, description, updated_by) VALUES (?, ?, ?, ?, ?)'
    ).run(crypto.randomUUID(), key, String(value), description, updatedBy);
  }
  return getByKey(key);
}

module.exports = { getAll, getByKey, getNumeric, upsert };
