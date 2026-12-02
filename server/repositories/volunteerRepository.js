const crypto = require('crypto');
const { getDb } = require('../db/connection');

const ALLOWED_SORT = ['created_at', 'status'];

function getVolunteerByUserId(userId) {
  return getDb().prepare('SELECT * FROM volunteers WHERE user_id = ?').get(userId);
}

function listAvailableVolunteers() {
  return getDb()
    .prepare(
      `SELECT v.*, u.full_name, u.phone, u.email
       FROM volunteers v
       JOIN users u ON v.user_id = u.id
       WHERE u.is_active = 1 AND v.is_available = 1
       ORDER BY v.completed_deliveries_count DESC`
    )
    .all();
}

function updateVolunteerProfile(userId, { preferredAreas, vehicleType, isAvailable, latitude, longitude }) {
  const db = getDb();
  db.prepare(
    `UPDATE volunteers
     SET preferred_areas = ?, vehicle_type = ?, is_available = ?,
         latitude = COALESCE(?, latitude), longitude = COALESCE(?, longitude),
         updated_at = datetime('now')
     WHERE user_id = ?`
  ).run(
    preferredAreas || '',
    vehicleType || 'Two-Wheeler',
    isAvailable ? 1 : 0,
    latitude !== undefined && latitude !== '' ? Number(latitude) : null,
    longitude !== undefined && longitude !== '' ? Number(longitude) : null,
    userId
  );
  return getVolunteerByUserId(userId);
}

function createAssignment({ distributionRequestId, volunteerId, assignedByNgoId, isDemo = 0 }) {
  const id = crypto.randomUUID();
  getDb()
    .prepare(
      `INSERT INTO volunteer_assignments (
         id, distribution_request_id, volunteer_id, assigned_by_ngo_id, status, is_demo
       ) VALUES (?, ?, ?, ?, 'Pending', ?)`
    )
    .run(id, distributionRequestId, volunteerId, assignedByNgoId, isDemo ? 1 : 0);
  return findAssignmentById(id);
}

function findAssignmentById(id) {
  return getDb()
    .prepare(
      `SELECT va.*,
              v.user_id AS volunteer_user_id, vu.full_name AS volunteer_name,
              r.donation_id, r.ngo_id,
              d.category, d.description, d.quantity_kg, d.estimated_meals, d.collection_deadline,
              h.name AS hotel_name, h.address AS hotel_address, h.city AS hotel_city,
              h.contact_phone AS hotel_phone, h.latitude AS hotel_lat, h.longitude AS hotel_lng, h.user_id AS hotel_user_id,
              n.name AS ngo_name, n.address AS ngo_address, n.city AS ngo_city,
              n.contact_phone AS ngo_phone, n.latitude AS ngo_lat, n.longitude AS ngo_lng, n.user_id AS ngo_user_id
       FROM volunteer_assignments va
       JOIN volunteers v ON va.volunteer_id = v.id
       JOIN users vu ON v.user_id = vu.id
       JOIN food_distribution_requests r ON va.distribution_request_id = r.id
       JOIN food_donations d ON r.donation_id = d.id
       JOIN hotels h ON d.hotel_id = h.id
       JOIN ngos n ON r.ngo_id = n.id
       WHERE va.id = ?`
    )
    .get(id);
}

function listAssignmentsForVolunteer(volunteerId, { limit, offset, sortBy, sortDir, status, search }) {
  const db = getDb();
  const safeSort = ALLOWED_SORT.includes(sortBy) ? `va.${sortBy}` : 'va.created_at';
  const safeDir = sortDir === 'ASC' ? 'ASC' : 'DESC';

  const conds = ['va.volunteer_id = ?'];
  const params = [volunteerId];

  if (status) {
    conds.push('va.status = ?');
    params.push(status);
  }
  if (search) {
    conds.push('(h.name LIKE ? OR n.name LIKE ? OR d.category LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const where = `WHERE ${conds.join(' AND ')}`;
  const items = db
    .prepare(
      `SELECT va.*,
              d.category, d.description, d.quantity_kg, d.estimated_meals, d.collection_deadline,
              h.name AS hotel_name, h.address AS hotel_address, h.city AS hotel_city,
              h.latitude AS hotel_lat, h.longitude AS hotel_lng,
              n.name AS ngo_name, n.address AS ngo_address, n.city AS ngo_city,
              n.latitude AS ngo_lat, n.longitude AS ngo_lng
       FROM volunteer_assignments va
       JOIN food_distribution_requests r ON va.distribution_request_id = r.id
       JOIN food_donations d ON r.donation_id = d.id
       JOIN hotels h ON d.hotel_id = h.id
       JOIN ngos n ON r.ngo_id = n.id
       ${where}
       ORDER BY ${safeSort} ${safeDir}
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  const total = db
    .prepare(
      `SELECT COUNT(*) AS total
       FROM volunteer_assignments va
       JOIN food_distribution_requests r ON va.distribution_request_id = r.id
       JOIN food_donations d ON r.donation_id = d.id
       JOIN hotels h ON d.hotel_id = h.id
       JOIN ngos n ON r.ngo_id = n.id
       ${where}`
    )
    .get(...params).total;

  return { items, total };
}

module.exports = {
  getVolunteerByUserId,
  listAvailableVolunteers,
  updateVolunteerProfile,
  createAssignment,
  findAssignmentById,
  listAssignmentsForVolunteer,
};
