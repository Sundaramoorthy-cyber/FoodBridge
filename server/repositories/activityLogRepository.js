const crypto = require('crypto');
const { getDb } = require('../db/connection');

function log({ userId = null, actorRole = 'system', action, entityType = '', entityId = '', details = {}, ipAddress = '', isDemo = 0 }) {
  const id = crypto.randomUUID();
  getDb()
    .prepare(
      `INSERT INTO activity_logs (id, user_id, actor_role, action, entity_type, entity_id, details_json, ip_address, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      userId,
      actorRole,
      action,
      entityType,
      entityId,
      JSON.stringify(details || {}),
      ipAddress || '',
      isDemo ? 1 : 0
    );
  return id;
}

const ALLOWED_SORT_COLS = ['created_at', 'action', 'actor_role', 'entity_type'];

function list({ limit = 20, offset = 0, sortBy = 'created_at', sortDir = 'DESC', search = '', role = '' }) {
  const db = getDb();
  const safeSort = ALLOWED_SORT_COLS.includes(sortBy) ? sortBy : 'created_at';
  const safeDir = sortDir === 'ASC' ? 'ASC' : 'DESC';

  const conditions = [];
  const params = [];

  if (search) {
    conditions.push('(a.action LIKE ? OR a.entity_type LIKE ? OR u.email LIKE ? OR u.full_name LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (role) {
    conditions.push('a.actor_role = ?');
    params.push(role);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT a.*, u.email AS actor_email, u.full_name AS actor_name
       FROM activity_logs a
       LEFT JOIN users u ON a.user_id = u.id
       ${whereClause}
       ORDER BY a.${safeSort} ${safeDir}
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  const countRow = db
    .prepare(
      `SELECT COUNT(*) AS total
       FROM activity_logs a
       LEFT JOIN users u ON a.user_id = u.id
       ${whereClause}`
    )
    .get(...params);

  return { items: rows, total: countRow.total };
}

module.exports = { log, list };
