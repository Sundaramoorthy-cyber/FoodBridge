const crypto = require('crypto');
const { getDb } = require('../db/connection');

function create({ userId, type, title, message, relatedEntityType = '', relatedEntityId = '', isDemo = 0 }) {
  const id = crypto.randomUUID();
  getDb()
    .prepare(
      `INSERT INTO notifications (id, user_id, type, title, message, related_entity_type, related_entity_id, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(id, userId, type, title, message, relatedEntityType, relatedEntityId, isDemo ? 1 : 0);
  return getDb().prepare('SELECT * FROM notifications WHERE id = ?').get(id);
}

function listForUser(userId, { limit = 20, offset = 0, unreadOnly = false }) {
  const db = getDb();
  const where = unreadOnly ? 'WHERE user_id = ? AND is_read = 0' : 'WHERE user_id = ?';
  const rows = db
    .prepare(`SELECT * FROM notifications ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .all(userId, limit, offset);
  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM notifications ${where}`)
    .get(userId);
  const unreadRow = db
    .prepare('SELECT COUNT(*) AS unread FROM notifications WHERE user_id = ? AND is_read = 0')
    .get(userId);

  return {
    items: rows,
    total: countRow.total,
    unreadCount: unreadRow.unread,
  };
}

function markAsRead(id, userId) {
  const result = getDb()
    .prepare("UPDATE notifications SET is_read = 1, updated_at = datetime('now') WHERE id = ? AND user_id = ?")
    .run(id, userId);
  return result.changes > 0;
}

function markAllAsRead(userId) {
  const result = getDb()
    .prepare("UPDATE notifications SET is_read = 1, updated_at = datetime('now') WHERE user_id = ? AND is_read = 0")
    .run(userId);
  return result.changes;
}

module.exports = { create, listForUser, markAsRead, markAllAsRead };
