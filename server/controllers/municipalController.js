const municipalRepo = require('../repositories/municipalRepository');
const scarcityService = require('../services/scarcityService');
const impactService = require('../services/impactService');
const notificationService = require('../services/notificationService');
const activityLogRepo = require('../repositories/activityLogRepository');
const { parsePagination } = require('../middleware/validate');
const { AppError } = require('../middleware/errorHandler');

function getDashboard(req, res) {
  const authority = req.org || null;
  const impact = impactService.getEnvironmentalImpact();
  const scarcity = scarcityService.getAggregatedScarcity({});
  return res.json({ authority, impact, scarcitySummary: scarcity.areas.slice(0, 10) });
}

function getMonitoring(req, res) {
  const { page, limit, offset } = parsePagination(req.query, ['created_at'], 'created_at');
  const redistributions = municipalRepo.listRedistributions({ limit, offset });
  const wasteAndBio = municipalRepo.listWasteAndBioreactors({ limit, offset });
  const facilities = municipalRepo.listAuthorizedFacilities();
  return res.json({ redistributions, ...wasteAndBio, facilities, page, limit });
}

function requestManure(req, res, next) {
  try {
    const authority = req.org;
    const record = municipalRepo.requestManureForParks(
      req.params.manureId,
      authority.id,
      req.body.notes
    );
    if (!record) throw new AppError('Manure record not found.', 404);

    notificationService.notifyUser({
      userId: record.bioreactor_user_id,
      type: 'MUNICIPAL_MANURE_REQUEST',
      title: 'Municipal Park Manure Request',
      message: `${authority.name} requested organic manure (${record.manure_kg} kg) for municipal parks.`,
      relatedEntityType: 'organic_manure_record',
      relatedEntityId: record.id,
    });

    activityLogRepo.log({
      userId: req.user.id,
      actorRole: req.user.role,
      action: 'MUNICIPAL_MANURE_REQUESTED',
      entityType: 'organic_manure_record',
      entityId: record.id,
      ipAddress: req.ip,
    });

    return res.json({ message: 'Manure request sent to bio-reactor facility.' });
  } catch (err) {
    return next(err);
  }
}

function recordBiogasUtilization(req, res, next) {
  try {
    const updated = municipalRepo.recordBiogasUtilization(
      req.params.biogasId,
      req.body.utilizationM3,
      req.body.utilizationNotes
    );
    if (!updated) throw new AppError('Biogas record not found.', 404);

    activityLogRepo.log({
      userId: req.user.id,
      actorRole: req.user.role,
      action: 'MUNICIPAL_BIOGAS_UTILIZATION_UPDATED',
      entityType: 'biogas_production_record',
      entityId: updated.id,
      ipAddress: req.ip,
    });

    return res.json({ record: updated });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboard,
  getMonitoring,
  requestManure,
  recordBiogasUtilization,
};
