const crypto = require('crypto');
const { getDb } = require('../db/connection');

const ALLOWED_SORT = ['created_at', 'quantity_kg', 'collection_deadline', 'status', 'food_type'];

function getHotelByUserId(userId) {
  return getDb().prepare('SELECT * FROM hotels WHERE user_id = ?').get(userId);
}

function upsertHotelProfile(userId, data) {
  const db = getDb();
  const existing = getHotelByUserId(userId);
  if (existing) {
    db.prepare(
      `UPDATE hotels
       SET name = ?, address = ?, district = ?, city = ?, contact_phone = ?, contact_email = ?,
           latitude = ?, longitude = ?, updated_at = datetime('now')
       WHERE user_id = ?`
    ).run(
      data.name,
      data.address,
      data.district || '',
      data.city || '',
      data.contactPhone,
      data.contactEmail || '',
      Number(data.latitude),
      Number(data.longitude),
      userId
    );
    return getHotelByUserId(userId);
  }

  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO hotels (id, user_id, name, address, district, city, contact_phone, contact_email, latitude, longitude)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    data.name,
    data.address,
    data.district || '',
    data.city || '',
    data.contactPhone,
    data.contactEmail || '',
    Number(data.latitude),
    Number(data.longitude)
  );
  return getHotelByUserId(userId);
}

function createDonation(hotelId, data) {
  const id = crypto.randomUUID();
  const db = getDb();
  db.prepare(
    `INSERT INTO food_donations (
       id, hotel_id, food_type, category, description, quantity_kg, estimated_meals,
       preparation_time, collection_deadline, storage_conditions, transport_conditions,
       untouched_declaration, image_path, status, is_demo
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    hotelId,
    data.foodType,
    data.category,
    data.description,
    Number(data.quantityKg),
    parseInt(data.estimatedMeals, 10) || 0,
    data.preparationTime,
    data.collectionDeadline,
    data.storageConditions,
    data.transportConditions,
    data.untouchedDeclaration ? 1 : 0,
    data.imagePath || null,
    data.foodType === 'NON-EDIBLE' ? 'Waste Registered' : 'Available',
    data.isDemo ? 1 : 0
  );
  return findDonationById(id);
}

function findDonationById(id) {
  return getDb()
    .prepare(
      `SELECT d.*, h.name AS hotel_name, h.address AS hotel_address, h.city AS hotel_city,
              h.district AS hotel_district, h.latitude AS hotel_lat, h.longitude AS hotel_lng,
              h.user_id AS hotel_user_id
       FROM food_donations d
       JOIN hotels h ON d.hotel_id = h.id
       WHERE d.id = ?`
    )
    .get(id);
}

function listDonationsForHotel(hotelId, { limit, offset, sortBy, sortDir, search, foodType, status }) {
  const db = getDb();
  const safeSort = ALLOWED_SORT.includes(sortBy) ? sortBy : 'created_at';
  const safeDir = sortDir === 'ASC' ? 'ASC' : 'DESC';

  const conds = ['d.hotel_id = ?'];
  const params = [hotelId];

  if (search) {
    conds.push('(d.category LIKE ? OR d.description LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }
  if (foodType) {
    conds.push('d.food_type = ?');
    params.push(foodType);
  }
  if (status) {
    conds.push('d.status = ?');
    params.push(status);
  }

  const where = `WHERE ${conds.join(' AND ')}`;
  const items = db
    .prepare(
      `SELECT d.* FROM food_donations d ${where} ORDER BY d.${safeSort} ${safeDir} LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);
  const total = db
    .prepare(`SELECT COUNT(*) AS total FROM food_donations d ${where}`)
    .get(...params).total;

  return { items, total };
}

function getHotelStats(hotelId) {
  return getDb()
    .prepare(
      `SELECT
         COUNT(*) AS total_entries,
         COALESCE(SUM(CASE WHEN food_type = 'EDIBLE' THEN quantity_kg ELSE 0 END), 0) AS edible_kg,
         COALESCE(SUM(CASE WHEN food_type = 'EDIBLE' THEN estimated_meals ELSE 0 END), 0) AS estimated_meals,
         COALESCE(SUM(CASE WHEN food_type = 'NON-EDIBLE' THEN quantity_kg ELSE 0 END), 0) AS non_edible_kg,
         SUM(CASE WHEN status IN ('Available', 'Requested', 'Accepted', 'In Transit') THEN 1 ELSE 0 END) AS active_count,
         SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed_count
       FROM food_donations
       WHERE hotel_id = ?`
    )
    .get(hotelId);
}

function getApprovedNgos() {
  return getDb()
    .prepare("SELECT * FROM ngos WHERE approval_status = 'approved'")
    .all();
}

function updateDonationStatus(donationId, status) {
  getDb()
    .prepare("UPDATE food_donations SET status = ?, updated_at = datetime('now') WHERE id = ?")
    .run(status, donationId);
}

module.exports = {
  getHotelByUserId,
  upsertHotelProfile,
  createDonation,
  findDonationById,
  listDonationsForHotel,
  getHotelStats,
  getApprovedNgos,
  updateDonationStatus,
};
