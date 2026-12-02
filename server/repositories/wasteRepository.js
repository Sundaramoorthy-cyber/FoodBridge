const crypto = require('crypto');
const { getDb } = require('../db/connection');

function createWasteRecord({ hotelId, donationId = null, category, description = '', quantityKg, isDemo = 0 }) {
  const id = crypto.randomUUID();
  getDb()
    .prepare(
      `INSERT INTO organic_waste_records (id, hotel_id, donation_id, category, description, quantity_kg, status, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, 'Waste Registered', ?)`
    )
    .run(id, hotelId, donationId, category, description, Number(quantityKg), isDemo ? 1 : 0);
  return findWasteById(id);
}

function findWasteById(id) {
  return getDb().prepare('SELECT * FROM organic_waste_records WHERE id = ?').get(id);
}

function findWasteByDonationId(donationId) {
  return getDb().prepare('SELECT * FROM organic_waste_records WHERE donation_id = ?').get(donationId);
}

function listWasteForHotel(hotelId, { limit = 20, offset = 0 }) {
  const db = getDb();
  const items = db
    .prepare(
      `SELECT w.*, r.id AS collection_request_id, r.scheduled_date, r.vehicle_info, r.assigned_personnel,
              r.distance_km, b.name AS bio_reactor_name
       FROM organic_waste_records w
       LEFT JOIN waste_collection_requests r ON r.waste_record_id = w.id
       LEFT JOIN bio_reactor_facilities b ON r.bio_reactor_id = b.id
       WHERE w.hotel_id = ?
       ORDER BY w.created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(hotelId, limit, offset);

  const total = db
    .prepare('SELECT COUNT(*) AS total FROM organic_waste_records WHERE hotel_id = ?')
    .get(hotelId).total;

  return { items, total };
}

function getApprovedBioReactors() {
  return getDb()
    .prepare("SELECT * FROM bio_reactor_facilities WHERE approval_status = 'approved'")
    .all();
}

function scheduleCollection({ wasteRecordId, bioReactorId, distanceKm, scheduledDate, vehicleInfo, assignedPersonnel, isDemo = 0 }) {
  const db = getDb();
  const id = crypto.randomUUID();

  const runTx = db.transaction(() => {
    db.prepare(
      `INSERT INTO waste_collection_requests (
         id, waste_record_id, bio_reactor_id, distance_km, scheduled_date,
         vehicle_info, assigned_personnel, status, is_demo
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Collection Scheduled', ?)`
    ).run(id, wasteRecordId, bioReactorId, distanceKm, scheduledDate, vehicleInfo, assignedPersonnel, isDemo ? 1 : 0);

    db.prepare(
      "UPDATE organic_waste_records SET status = 'Collection Scheduled', updated_at = datetime('now') WHERE id = ?"
    ).run(wasteRecordId);
  });

  runTx();
  return findCollectionRequestById(id);
}

function findCollectionRequestById(id) {
  return getDb()
    .prepare(
      `SELECT r.*, w.hotel_id, w.category, w.description, w.quantity_kg,
              h.name AS hotel_name, h.city AS hotel_city, h.user_id AS hotel_user_id,
              b.name AS bio_reactor_name, b.user_id AS bio_reactor_user_id
       FROM waste_collection_requests r
       JOIN organic_waste_records w ON r.waste_record_id = w.id
       JOIN hotels h ON w.hotel_id = h.id
       JOIN bio_reactor_facilities b ON r.bio_reactor_id = b.id
       WHERE r.id = ?`
    )
    .get(id);
}

module.exports = {
  createWasteRecord,
  findWasteById,
  findWasteByDonationId,
  listWasteForHotel,
  getApprovedBioReactors,
  scheduleCollection,
  findCollectionRequestById,
};
