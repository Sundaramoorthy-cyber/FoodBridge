const crypto = require('crypto');
const { getDb } = require('../db/connection');

function getFacilityByUserId(userId) {
  return getDb().prepare('SELECT * FROM bio_reactor_facilities WHERE user_id = ?').get(userId);
}

function getStats(bioReactorId) {
  const db = getDb();
  const wasteReceived = db
    .prepare(
      `SELECT COALESCE(SUM(w.quantity_kg), 0) AS kg
       FROM waste_collection_requests r
       JOIN organic_waste_records w ON r.waste_record_id = w.id
       WHERE r.bio_reactor_id = ? AND r.status IN ('Received at Bio-Reactor', 'Processing', 'Processing Completed')`
    )
    .get(bioReactorId).kg;

  const batches = db
    .prepare(
      `SELECT
         COUNT(*) AS total_batches,
         SUM(CASE WHEN status = 'Processing' THEN 1 ELSE 0 END) AS pending_batches,
         SUM(CASE WHEN status = 'Processing Completed' THEN 1 ELSE 0 END) AS completed_batches,
         COALESCE(SUM(CASE WHEN status = 'Processing Completed' THEN input_waste_kg ELSE 0 END), 0) AS waste_processed_kg
       FROM bio_reactor_processing_batches
       WHERE bio_reactor_id = ?`
    )
    .get(bioReactorId);

  const biogas = db
    .prepare('SELECT COALESCE(SUM(biogas_m3), 0) AS total_biogas FROM biogas_production_records WHERE bio_reactor_id = ?')
    .get(bioReactorId).total_biogas;

  const manure = db
    .prepare('SELECT COALESCE(SUM(manure_kg), 0) AS total_manure FROM organic_manure_records WHERE bio_reactor_id = ?')
    .get(bioReactorId).total_manure;

  const totalBatches = batches.total_batches || 0;
  const completedBatches = batches.completed_batches || 0;
  const completionRate = totalBatches > 0 ? Math.round((completedBatches / totalBatches) * 100) : 0;

  return {
    wasteReceivedKg: Number(wasteReceived) || 0,
    wasteProcessedKg: Number(batches.waste_processed_kg) || 0,
    biogasProducedM3: Number(biogas) || 0,
    manureProducedKg: Number(manure) || 0,
    pendingBatches: batches.pending_batches || 0,
    completionRate,
  };
}

function listIncomingCollections(bioReactorId, { limit = 20, offset = 0, status = '' }) {
  const db = getDb();
  const conds = ['r.bio_reactor_id = ?'];
  const params = [bioReactorId];
  if (status) {
    conds.push('r.status = ?');
    params.push(status);
  }
  const where = `WHERE ${conds.join(' AND ')}`;

  const items = db
    .prepare(
      `SELECT r.*, w.category, w.quantity_kg, h.name AS hotel_name, h.city AS hotel_city,
              b.id AS batch_id, b.batch_code, b.status AS batch_status
       FROM waste_collection_requests r
       JOIN organic_waste_records w ON r.waste_record_id = w.id
       JOIN hotels h ON w.hotel_id = h.id
       LEFT JOIN bio_reactor_processing_batches b ON b.waste_collection_id = r.id
       ${where}
       ORDER BY r.created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  const total = db
    .prepare(`SELECT COUNT(*) AS total FROM waste_collection_requests r ${where}`)
    .get(...params).total;

  return { items, total };
}

function listBatches(bioReactorId, { limit = 20, offset = 0 }) {
  const db = getDb();
  const items = db
    .prepare(
      `SELECT b.*, w.category, h.name AS hotel_name
       FROM bio_reactor_processing_batches b
       JOIN waste_collection_requests r ON b.waste_collection_id = r.id
       JOIN organic_waste_records w ON r.waste_record_id = w.id
       JOIN hotels h ON w.hotel_id = h.id
       WHERE b.bio_reactor_id = ?
       ORDER BY b.created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(bioReactorId, limit, offset);
  const total = db
    .prepare('SELECT COUNT(*) AS total FROM bio_reactor_processing_batches WHERE bio_reactor_id = ?')
    .get(bioReactorId).total;
  return { items, total };
}

function recordBiogas({ bioReactorId, batchId, recordDate, biogasM3, storageM3, utilizationM3, utilizationNotes, userId, isDemo = 0 }) {
  const id = crypto.randomUUID();
  getDb()
    .prepare(
      `INSERT INTO biogas_production_records (
         id, bio_reactor_id, batch_id, record_date, biogas_m3, storage_m3, utilization_m3, utilization_notes, recorded_by_user_id, is_demo
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(id, bioReactorId, batchId, recordDate, Number(biogasM3), Number(storageM3) || 0, Number(utilizationM3) || 0, utilizationNotes || '', userId, isDemo ? 1 : 0);
  return getDb().prepare('SELECT * FROM biogas_production_records WHERE id = ?').get(id);
}

function recordManure({ bioReactorId, batchId, recordDate, manureKg, stockKg, distributedKg, recipientType, recipientNotes, userId, isDemo = 0 }) {
  const id = crypto.randomUUID();
  getDb()
    .prepare(
      `INSERT INTO organic_manure_records (
         id, bio_reactor_id, batch_id, record_date, manure_kg, stock_kg, distributed_kg, recipient_type, recipient_notes, recorded_by_user_id, is_demo
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(id, bioReactorId, batchId, recordDate, Number(manureKg), Number(stockKg) || 0, Number(distributedKg) || 0, recipientType || '', recipientNotes || '', userId, isDemo ? 1 : 0);
  return getDb().prepare('SELECT * FROM organic_manure_records WHERE id = ?').get(id);
}

function getBiogasReport(bioReactorId, period = 'daily') {
  const groupExpr = period === 'monthly' ? "substr(record_date, 1, 7)" : 'record_date';
  return getDb()
    .prepare(
      `SELECT ${groupExpr} AS period,
              SUM(biogas_m3) AS biogas_m3,
              SUM(storage_m3) AS storage_m3,
              SUM(utilization_m3) AS utilization_m3,
              COUNT(*) AS entries,
              MAX(is_demo) AS is_demo
       FROM biogas_production_records
       WHERE bio_reactor_id = ?
       GROUP BY ${groupExpr}
       ORDER BY period DESC
       LIMIT 30`
    )
    .all(bioReactorId);
}

function getManureReport(bioReactorId, period = 'daily') {
  const groupExpr = period === 'monthly' ? "substr(record_date, 1, 7)" : 'record_date';
  return getDb()
    .prepare(
      `SELECT ${groupExpr} AS period,
              SUM(manure_kg) AS manure_kg,
              SUM(stock_kg) AS stock_kg,
              SUM(distributed_kg) AS distributed_kg,
              COUNT(*) AS entries,
              MAX(is_demo) AS is_demo
       FROM organic_manure_records
       WHERE bio_reactor_id = ?
       GROUP BY ${groupExpr}
       ORDER BY period DESC
       LIMIT 30`
    )
    .all(bioReactorId);
}

function listManureRecords(bioReactorId) {
  return getDb()
    .prepare(
      `SELECT m.*, b.batch_code, ma.name AS municipal_name
       FROM organic_manure_records m
       JOIN bio_reactor_processing_batches b ON m.batch_id = b.id
       LEFT JOIN municipal_authorities ma ON m.requested_by_municipal_id = ma.id
       WHERE m.bio_reactor_id = ?
       ORDER BY m.created_at DESC
       LIMIT 30`
    )
    .all(bioReactorId);
}

module.exports = {
  getFacilityByUserId,
  getStats,
  listIncomingCollections,
  listBatches,
  recordBiogas,
  recordManure,
  getBiogasReport,
  getManureReport,
  listManureRecords,
};
