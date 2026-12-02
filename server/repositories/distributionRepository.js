const crypto = require('crypto');
const { getDb } = require('../db/connection');

const ALLOWED_SORT = ['created_at', 'distance_km', 'status'];

function createRequest({ donationId, ngoId, distanceKm, isDemo = 0 }) {
  const id = crypto.randomUUID();
  getDb()
    .prepare(
      `INSERT INTO food_distribution_requests (id, donation_id, ngo_id, distance_km, status, is_demo)
       VALUES (?, ?, ?, ?, 'Pending', ?)`
    )
    .run(id, donationId, ngoId, distanceKm, isDemo ? 1 : 0);
  return findRequestById(id);
}

function findRequestById(id) {
  return getDb()
    .prepare(
      `SELECT r.*,
              d.food_type, d.category, d.description, d.quantity_kg, d.estimated_meals,
              d.preparation_time, d.collection_deadline, d.storage_conditions, d.transport_conditions,
              d.image_path, d.status AS donation_status,
              h.id AS hotel_id, h.name AS hotel_name, h.address AS hotel_address, h.city AS hotel_city,
              h.district AS hotel_district, h.contact_phone AS hotel_phone,
              h.latitude AS hotel_lat, h.longitude AS hotel_lng, h.user_id AS hotel_user_id,
              n.name AS ngo_name, n.address AS ngo_address, n.city AS ngo_city,
              n.latitude AS ngo_lat, n.longitude AS ngo_lng, n.user_id AS ngo_user_id
       FROM food_distribution_requests r
       JOIN food_donations d ON r.donation_id = d.id
       JOIN hotels h ON d.hotel_id = h.id
       JOIN ngos n ON r.ngo_id = n.id
       WHERE r.id = ?`
    )
    .get(id);
}

function listForNgo(ngoId, { limit, offset, sortBy, sortDir, search, status, location, minQuantity, deadlineBefore }) {
  const db = getDb();
  const safeSort = ALLOWED_SORT.includes(sortBy) ? `r.${sortBy}` : 'r.created_at';
  const safeDir = sortDir === 'ASC' ? 'ASC' : 'DESC';

  const conds = ['r.ngo_id = ?'];
  const params = [ngoId];

  if (search) {
    conds.push('(d.category LIKE ? OR d.description LIKE ? OR h.name LIKE ? OR h.city LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (status) {
    conds.push('r.status = ?');
    params.push(status);
  }
  if (location) {
    conds.push('(h.city LIKE ? OR h.district LIKE ? OR h.address LIKE ?)');
    const like = `%${location}%`;
    params.push(like, like, like);
  }
  if (minQuantity) {
    conds.push('d.quantity_kg >= ?');
    params.push(Number(minQuantity));
  }
  if (deadlineBefore) {
    conds.push('d.collection_deadline <= ?');
    params.push(deadlineBefore);
  }

  const where = `WHERE ${conds.join(' AND ')}`;
  const items = db
    .prepare(
      `SELECT r.*,
              d.food_type, d.category, d.description, d.quantity_kg, d.estimated_meals,
              d.collection_deadline, d.storage_conditions, d.transport_conditions, d.image_path,
              h.name AS hotel_name, h.city AS hotel_city, h.district AS hotel_district, h.address AS hotel_address,
              va.id AS assignment_id, va.status AS volunteer_status, va.volunteer_id,
              vu.full_name AS volunteer_name
       FROM food_distribution_requests r
       JOIN food_donations d ON r.donation_id = d.id
       JOIN hotels h ON d.hotel_id = h.id
       LEFT JOIN volunteer_assignments va ON va.distribution_request_id = r.id AND va.status != 'Rejected'
       LEFT JOIN volunteers v ON va.volunteer_id = v.id
       LEFT JOIN users vu ON v.user_id = vu.id
       ${where}
       ORDER BY ${safeSort} ${safeDir}
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  const total = db
    .prepare(
      `SELECT COUNT(*) AS total
       FROM food_distribution_requests r
       JOIN food_donations d ON r.donation_id = d.id
       JOIN hotels h ON d.hotel_id = h.id
       ${where}`
    )
    .get(...params).total;

  return { items, total };
}

function listAvailableDonationsForNgo(ngoId, { limit, offset, search, location, minQuantity, deadlineBefore }) {
  const db = getDb();
  const conds = ["d.food_type = 'EDIBLE'", "d.status = 'Available'"];
  const params = [];

  if (search) {
    conds.push('(d.category LIKE ? OR d.description LIKE ? OR h.name LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (location) {
    conds.push('(h.city LIKE ? OR h.district LIKE ?)');
    params.push(`%${location}%`, `%${location}%`);
  }
  if (minQuantity) {
    conds.push('d.quantity_kg >= ?');
    params.push(Number(minQuantity));
  }
  if (deadlineBefore) {
    conds.push('d.collection_deadline <= ?');
    params.push(deadlineBefore);
  }

  const where = `WHERE ${conds.join(' AND ')}`;
  const items = db
    .prepare(
      `SELECT d.*, h.name AS hotel_name, h.city AS hotel_city, h.district AS hotel_district,
              h.latitude AS hotel_lat, h.longitude AS hotel_lng
       FROM food_donations d
       JOIN hotels h ON d.hotel_id = h.id
       ${where}
       AND NOT EXISTS (
         SELECT 1 FROM food_distribution_requests r WHERE r.donation_id = d.id AND r.ngo_id = ?
       )
       ORDER BY d.collection_deadline ASC
       LIMIT ? OFFSET ?`
    )
    .all(...params, ngoId, limit, offset);

  const total = db
    .prepare(
      `SELECT COUNT(*) AS total
       FROM food_donations d
       JOIN hotels h ON d.hotel_id = h.id
       ${where}
       AND NOT EXISTS (
         SELECT 1 FROM food_distribution_requests r WHERE r.donation_id = d.id AND r.ngo_id = ?
       )`
    )
    .get(...params, ngoId).total;

  return { items, total };
}

function getNgoStats(ngoId) {
  return getDb()
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN r.status = 'Completed' THEN d.quantity_kg ELSE 0 END), 0) AS total_food_received_kg,
         COALESCE(SUM(CASE WHEN r.status = 'Completed' THEN d.estimated_meals ELSE 0 END), 0) AS meals_distributed,
         COALESCE(SUM(CASE WHEN r.status = 'Completed' THEN r.people_supported ELSE 0 END), 0) AS people_supported,
         SUM(CASE WHEN r.status IN ('Pending', 'Accepted', 'Volunteer Assigned') THEN 1 ELSE 0 END) AS active_donations,
         SUM(CASE WHEN r.status = 'Completed' THEN 1 ELSE 0 END) AS completed_distributions
       FROM food_distribution_requests r
       JOIN food_donations d ON r.donation_id = d.id
       WHERE r.ngo_id = ?`
    )
    .get(ngoId);
}

module.exports = {
  createRequest,
  findRequestById,
  listForNgo,
  listAvailableDonationsForNgo,
  getNgoStats,
};
