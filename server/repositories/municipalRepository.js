const { getDb } = require('../db/connection');

function getAuthorityByUserId(userId) {
  return getDb().prepare('SELECT * FROM municipal_authorities WHERE user_id = ?').get(userId);
}

function listRedistributions({ limit = 20, offset = 0 }) {
  const db = getDb();
  const items = db
    .prepare(
      `SELECT r.*, d.category, d.quantity_kg, d.estimated_meals, h.name AS hotel_name, n.name AS ngo_name, n.city
       FROM food_distribution_requests r
       JOIN food_donations d ON r.donation_id = d.id
       JOIN hotels h ON d.hotel_id = h.id
       JOIN ngos n ON r.ngo_id = n.id
       ORDER BY r.created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(limit, offset);
  const total = db.prepare('SELECT COUNT(*) AS total FROM food_distribution_requests').get().total;
  return { items, total };
}

function listWasteAndBioreactors({ limit = 20, offset = 0 }) {
  const db = getDb();
  const wasteCollections = db
    .prepare(
      `SELECT r.*, w.category, w.quantity_kg, h.name AS hotel_name, b.name AS bio_reactor_name
       FROM waste_collection_requests r
       JOIN organic_waste_records w ON r.waste_record_id = w.id
       JOIN hotels h ON w.hotel_id = h.id
       JOIN bio_reactor_facilities b ON r.bio_reactor_id = b.id
       ORDER BY r.created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(limit, offset);

  const biogasRecords = db
    .prepare(
      `SELECT g.*, b.name AS bio_reactor_name, p.batch_code
       FROM biogas_production_records g
       JOIN bio_reactor_facilities b ON g.bio_reactor_id = b.id
       JOIN bio_reactor_processing_batches p ON g.batch_id = p.id
       ORDER BY g.record_date DESC
       LIMIT ? OFFSET ?`
    )
    .all(limit, offset);

  const manureRecords = db
    .prepare(
      `SELECT m.*, b.name AS bio_reactor_name, p.batch_code
       FROM organic_manure_records m
       JOIN bio_reactor_facilities b ON m.bio_reactor_id = b.id
       JOIN bio_reactor_processing_batches p ON m.batch_id = p.id
       ORDER BY m.record_date DESC
       LIMIT ? OFFSET ?`
    )
    .all(limit, offset);

  return { wasteCollections, biogasRecords, manureRecords };
}

function listAuthorizedFacilities() {
  const db = getDb();
  return {
    hotels: db.prepare("SELECT id, name, city, district, approval_status FROM hotels WHERE approval_status = 'approved'").all(),
    ngos: db.prepare("SELECT id, name, city, district, approval_status FROM ngos WHERE approval_status = 'approved'").all(),
    bioreactors: db.prepare("SELECT id, name, city, district, capacity_kg_per_day, approval_status FROM bio_reactor_facilities WHERE approval_status = 'approved'").all(),
  };
}

function requestManureForParks(manureRecordId, municipalId, notes) {
  const db = getDb();
  const record = db
    .prepare(
      `SELECT m.*, b.user_id AS bioreactor_user_id, b.name AS bioreactor_name
       FROM organic_manure_records m
       JOIN bio_reactor_facilities b ON m.bio_reactor_id = b.id
       WHERE m.id = ?`
    )
    .get(manureRecordId);
  if (!record) return null;

  db.prepare(
    `UPDATE organic_manure_records
     SET requested_by_municipal_id = ?, municipal_request_status = 'Requested',
         recipient_type = 'Municipal Parks', recipient_notes = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(municipalId, notes || 'Requested for municipal park landscaping', manureRecordId);

  return record;
}

function recordBiogasUtilization(biogasRecordId, utilizationM3, utilizationNotes) {
  const db = getDb();
  const record = db.prepare('SELECT * FROM biogas_production_records WHERE id = ?').get(biogasRecordId);
  if (!record) return null;

  db.prepare(
    `UPDATE biogas_production_records
     SET utilization_m3 = ?, utilization_notes = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(Number(utilizationM3), utilizationNotes || '', biogasRecordId);

  return db.prepare('SELECT * FROM biogas_production_records WHERE id = ?').get(biogasRecordId);
}

module.exports = {
  getAuthorityByUserId,
  listRedistributions,
  listWasteAndBioreactors,
  listAuthorizedFacilities,
  requestManureForParks,
  recordBiogasUtilization,
};
