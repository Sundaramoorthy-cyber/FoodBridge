const { getDb } = require('../db/connection');

const ORG_TABLES = {
  hotel: 'hotels',
  ngo: 'ngos',
  municipal: 'municipal_authorities',
  bioreactor: 'bio_reactor_facilities',
};

function getGlobalSummary() {
  const db = getDb();
  const counts = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM hotels) AS hotels,
         (SELECT COUNT(*) FROM ngos) AS ngos,
         (SELECT COUNT(*) FROM volunteers) AS volunteers,
         (SELECT COUNT(*) FROM municipal_authorities) AS municipal_orgs,
         (SELECT COUNT(*) FROM bio_reactor_facilities) AS bioreactors`
    )
    .get();

  const totals = db
    .prepare(
      `SELECT
         (SELECT COALESCE(SUM(quantity_kg), 0) FROM food_donations WHERE food_type = 'EDIBLE') AS total_edible_kg,
         (SELECT COALESCE(SUM(estimated_meals), 0) FROM food_donations WHERE food_type = 'EDIBLE') AS total_meals,
         (SELECT COALESCE(SUM(quantity_kg), 0) FROM organic_waste_records) AS total_waste_kg,
         (SELECT COALESCE(SUM(biogas_m3), 0) FROM biogas_production_records) AS total_biogas_m3,
         (SELECT COALESCE(SUM(manure_kg), 0) FROM organic_manure_records) AS total_manure_kg,
         (SELECT COUNT(*) FROM food_distribution_requests WHERE status IN ('Pending', 'Accepted', 'Volunteer Assigned')) AS active_requests,
         (SELECT COUNT(*) FROM food_distribution_requests WHERE status = 'Completed') AS completed_requests`
    )
    .get();

  return { counts, totals };
}

function listPendingOrganizations() {
  const db = getDb();
  const rows = [];
  for (const [orgType, table] of Object.entries(ORG_TABLES)) {
    const items = db
      .prepare(
        `SELECT o.id, o.user_id, o.name, o.city, o.district, o.approval_status, o.created_at, o.is_demo,
                u.email, u.full_name, '${orgType}' AS org_type
         FROM ${table} o
         JOIN users u ON o.user_id = u.id
         ORDER BY CASE WHEN o.approval_status = 'pending' THEN 0 ELSE 1 END, o.created_at DESC`
      )
      .all();
    rows.push(...items);
  }
  return rows;
}

function setOrganizationApproval(orgType, orgId, status, adminUserId, rejectionReason = '') {
  const table = ORG_TABLES[orgType];
  if (!table) return null;

  const db = getDb();
  const org = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(orgId);
  if (!org) return null;

  db.prepare(
    `UPDATE ${table}
     SET approval_status = ?, approved_by = ?, approved_at = datetime('now'),
         rejection_reason = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(status, adminUserId, rejectionReason || '', orgId);

  return db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(orgId);
}

function listUsers({ limit = 20, offset = 0, search = '', role = '', inactiveOnly = false }) {
  const db = getDb();
  const conds = [];
  const params = [];

  if (search) {
    conds.push('(email LIKE ? OR full_name LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }
  if (role) {
    conds.push('role = ?');
    params.push(role);
  }
  if (inactiveOnly) {
    conds.push("(is_active = 0 OR last_login_at IS NULL OR last_login_at < datetime('now', '-30 days'))");
  }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const items = db
    .prepare(
      `SELECT id, email, full_name, phone, role, is_active, last_login_at, is_demo, created_at
       FROM users ${where}
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  const total = db.prepare(`SELECT COUNT(*) AS total FROM users ${where}`).get(...params).total;
  return { items, total };
}

function toggleUserActive(userId, isActive) {
  getDb()
    .prepare("UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?")
    .run(isActive ? 1 : 0, userId);
  return getDb()
    .prepare('SELECT id, email, full_name, role, is_active FROM users WHERE id = ?')
    .get(userId);
}

function getGlobalOperationsMonitor() {
  const db = getDb();
  const assignments = db
    .prepare(
      `SELECT va.id, va.status, va.created_at, va.is_demo,
              vu.full_name AS volunteer_name, h.name AS hotel_name, n.name AS ngo_name,
              d.category, d.quantity_kg
       FROM volunteer_assignments va
       JOIN volunteers v ON va.volunteer_id = v.id
       JOIN users vu ON v.user_id = vu.id
       JOIN food_distribution_requests r ON va.distribution_request_id = r.id
       JOIN food_donations d ON r.donation_id = d.id
       JOIN hotels h ON d.hotel_id = h.id
       JOIN ngos n ON r.ngo_id = n.id
       ORDER BY va.created_at DESC
       LIMIT 15`
    )
    .all();

  const wasteCollections = db
    .prepare(
      `SELECT r.id, r.status, r.scheduled_date, r.vehicle_info, r.is_demo,
              w.category, w.quantity_kg, h.name AS hotel_name, b.name AS bio_reactor_name
       FROM waste_collection_requests r
       JOIN organic_waste_records w ON r.waste_record_id = w.id
       JOIN hotels h ON w.hotel_id = h.id
       JOIN bio_reactor_facilities b ON r.bio_reactor_id = b.id
       ORDER BY r.created_at DESC
       LIMIT 15`
    )
    .all();

  return { assignments, wasteCollections };
}

module.exports = {
  getGlobalSummary,
  listPendingOrganizations,
  setOrganizationApproval,
  listUsers,
  toggleUserActive,
  getGlobalOperationsMonitor,
};
