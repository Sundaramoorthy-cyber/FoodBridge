const crypto = require('crypto');
const { getDb } = require('../db/connection');
const bioreactorRepo = require('../repositories/bioreactorRepository');
const wasteRepo = require('../repositories/wasteRepository');
const notificationService = require('../services/notificationService');
const activityLogRepo = require('../repositories/activityLogRepository');
const { parsePagination } = require('../middleware/validate');
const { AppError } = require('../middleware/errorHandler');

const WASTE_STAGE_TRANSITIONS = {
  'Collection Scheduled': ['Waste Collected'],
  'Waste Collected': ['Received at Bio-Reactor'],
  'Received at Bio-Reactor': ['Processing'],
  Processing: ['Processing Completed'],
};

function getDashboard(req, res) {
  const facility = bioreactorRepo.getFacilityByUserId(req.user.id);
  const stats = facility ? bioreactorRepo.getStats(facility.id) : null;
  return res.json({ facility, stats });
}

function listCollections(req, res) {
  const facility = req.org;
  const { page, limit, offset } = parsePagination(req.query, ['created_at'], 'created_at');
  const result = bioreactorRepo.listIncomingCollections(facility.id, {
    limit,
    offset,
    status: req.query.status || '',
  });
  return res.json({ ...result, page, limit });
}

function advanceCollectionStage(req, res, next) {
  try {
    const facility = req.org;
    const collection = wasteRepo.findCollectionRequestById(req.params.collectionId);
    if (!collection || collection.bio_reactor_id !== facility.id) {
      throw new AppError('Waste collection request not found.', 404);
    }

    const nextStatus = req.body.status;
    const allowed = WASTE_STAGE_TRANSITIONS[collection.status] || [];
    if (!allowed.includes(nextStatus)) {
      throw new AppError(
        `Invalid waste stage transition from "${collection.status}" to "${nextStatus}".`,
        400
      );
    }

    const db = getDb();
    const runTx = db.transaction(() => {
      let extraCol = '';
      if (nextStatus === 'Waste Collected') extraCol = ", collected_at = datetime('now')";
      if (nextStatus === 'Received at Bio-Reactor') extraCol = ", received_at = datetime('now')";

      db.prepare(
        `UPDATE waste_collection_requests SET status = ? ${extraCol}, updated_at = datetime('now') WHERE id = ?`
      ).run(nextStatus, collection.id);

      db.prepare(
        "UPDATE organic_waste_records SET status = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(nextStatus, collection.waste_record_id);

      if (nextStatus === 'Processing') {
        const batchCode = `BR-${Date.now().toString(36).toUpperCase()}`;
        db.prepare(
          `INSERT INTO bio_reactor_processing_batches (
             id, bio_reactor_id, waste_collection_id, batch_code, input_waste_kg, status
           ) VALUES (?, ?, ?, ?, ?, 'Processing')`
        ).run(crypto.randomUUID(), facility.id, collection.id, batchCode, collection.quantity_kg);
      }

      if (nextStatus === 'Processing Completed') {
        db.prepare(
          `UPDATE bio_reactor_processing_batches
           SET status = 'Processing Completed', completed_at = datetime('now'), updated_at = datetime('now')
           WHERE waste_collection_id = ?`
        ).run(collection.id);
      }
    });

    runTx();

    notificationService.notifyUser({
      userId: collection.hotel_user_id,
      type: 'WASTE_PROCESSING_UPDATE',
      title: `Waste Stage: ${nextStatus}`,
      message: `${facility.name} updated ${collection.category} (${collection.quantity_kg} kg) to ${nextStatus}.`,
      relatedEntityType: 'waste_collection_request',
      relatedEntityId: collection.id,
    });

    activityLogRepo.log({
      userId: req.user.id,
      actorRole: req.user.role,
      action: 'WASTE_STAGE_UPDATED',
      entityType: 'waste_collection_request',
      entityId: collection.id,
      details: { from: collection.status, to: nextStatus },
      ipAddress: req.ip,
    });

    return res.json({ collection: wasteRepo.findCollectionRequestById(collection.id) });
  } catch (err) {
    return next(err);
  }
}

function listBatches(req, res) {
  const facility = req.org;
  const { page, limit, offset } = parsePagination(req.query, ['created_at'], 'created_at');
  const result = bioreactorRepo.listBatches(facility.id, { limit, offset });
  return res.json({ ...result, page, limit });
}

function recordBiogas(req, res, next) {
  try {
    const facility = req.org;
    const batch = getDb()
      .prepare('SELECT * FROM bio_reactor_processing_batches WHERE id = ? AND bio_reactor_id = ?')
      .get(req.body.batchId, facility.id);
    if (!batch) {
      throw new AppError('Processing batch not found.', 404);
    }

    const record = bioreactorRepo.recordBiogas({
      bioReactorId: facility.id,
      batchId: batch.id,
      recordDate: req.body.recordDate,
      biogasM3: req.body.biogasM3,
      storageM3: req.body.storageM3,
      utilizationM3: req.body.utilizationM3,
      utilizationNotes: req.body.utilizationNotes,
      userId: req.user.id,
    });

    activityLogRepo.log({
      userId: req.user.id,
      actorRole: req.user.role,
      action: 'BIOGAS_RECORDED',
      entityType: 'biogas_production_record',
      entityId: record.id,
      details: { biogasM3: record.biogas_m3 },
      ipAddress: req.ip,
    });

    return res.status(201).json({ record });
  } catch (err) {
    return next(err);
  }
}

function recordManure(req, res, next) {
  try {
    const facility = req.org;
    const batch = getDb()
      .prepare('SELECT * FROM bio_reactor_processing_batches WHERE id = ? AND bio_reactor_id = ?')
      .get(req.body.batchId, facility.id);
    if (!batch) {
      throw new AppError('Processing batch not found.', 404);
    }

    const record = bioreactorRepo.recordManure({
      bioReactorId: facility.id,
      batchId: batch.id,
      recordDate: req.body.recordDate,
      manureKg: req.body.manureKg,
      stockKg: req.body.stockKg,
      distributedKg: req.body.distributedKg,
      recipientType: req.body.recipientType,
      recipientNotes: req.body.recipientNotes,
      userId: req.user.id,
    });

    activityLogRepo.log({
      userId: req.user.id,
      actorRole: req.user.role,
      action: 'MANURE_RECORDED',
      entityType: 'organic_manure_record',
      entityId: record.id,
      details: { manureKg: record.manure_kg },
      ipAddress: req.ip,
    });

    return res.status(201).json({ record });
  } catch (err) {
    return next(err);
  }
}

function getReports(req, res) {
  const facility = req.org;
  const period = req.query.period === 'monthly' ? 'monthly' : 'daily';
  return res.json({
    period,
    biogas: bioreactorRepo.getBiogasReport(facility.id, period),
    manure: bioreactorRepo.getManureReport(facility.id, period),
    manureRecords: bioreactorRepo.listManureRecords(facility.id),
  });
}

function updateManureRequestStatus(req, res, next) {
  try {
    const facility = req.org;
    const db = getDb();
    const record = db
      .prepare(
        `SELECT m.*, ma.user_id AS municipal_user_id, ma.name AS municipal_name
         FROM organic_manure_records m
         LEFT JOIN municipal_authorities ma ON m.requested_by_municipal_id = ma.id
         WHERE m.id = ? AND m.bio_reactor_id = ?`
      )
      .get(req.params.manureId, facility.id);

    if (!record) {
      throw new AppError('Manure record not found.', 404);
    }

    const nextStatus = req.body.status; // 'Approved' | 'Delivered'
    db.prepare(
      "UPDATE organic_manure_records SET municipal_request_status = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(nextStatus, record.id);

    if (record.municipal_user_id) {
      notificationService.notifyUser({
        userId: record.municipal_user_id,
        type: 'MANURE_REQUEST_UPDATE',
        title: `Manure Request ${nextStatus}`,
        message: `${facility.name} marked your park manure request (${record.manure_kg} kg) as ${nextStatus}.`,
        relatedEntityType: 'organic_manure_record',
        relatedEntityId: record.id,
      });
    }

    activityLogRepo.log({
      userId: req.user.id,
      actorRole: req.user.role,
      action: `MANURE_REQUEST_${nextStatus.toUpperCase()}`,
      entityType: 'organic_manure_record',
      entityId: record.id,
      ipAddress: req.ip,
    });

    return res.json({ message: `Manure request marked as ${nextStatus}.` });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboard,
  listCollections,
  advanceCollectionStage,
  listBatches,
  recordBiogas,
  recordManure,
  getReports,
  updateManureRequestStatus,
};
