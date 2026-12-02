const scarcityRepo = require('../repositories/scarcityRepository');
const scarcityService = require('../services/scarcityService');
const activityLogRepo = require('../repositories/activityLogRepository');
const { parsePagination } = require('../middleware/validate');

function getAreas(req, res) {
  const data = scarcityService.getAggregatedScarcity({
    district: req.query.district || '',
    city: req.query.city || '',
    area: req.query.area || '',
    date: req.query.date || '',
    level: req.query.level || '',
  });
  return res.json(data);
}

function listReports(req, res) {
  const { page, limit, offset, sortBy, sortDir, search } = parsePagination(
    req.query,
    ['report_date', 'created_at', 'demand_kg', 'people_needing_food', 'area'],
    'report_date'
  );
  const result = scarcityRepo.listReports({
    limit,
    offset,
    sortBy,
    sortDir,
    search,
    district: req.query.district || '',
    city: req.query.city || '',
    area: req.query.area || '',
    date: req.query.date || '',
  });
  return res.json({ ...result, page, limit });
}

function createReport(req, res) {
  const reporterRole = req.user ? req.user.role : 'community';
  const report = scarcityRepo.createReport({
    reportedByUserId: req.user ? req.user.id : null,
    reporterRole,
    area: req.body.area,
    district: req.body.district,
    city: req.body.city,
    latitude: req.body.latitude,
    longitude: req.body.longitude,
    peopleNeedingFood: req.body.peopleNeedingFood,
    demandKg: req.body.demandKg,
    reportDate: req.body.reportDate,
    notes: req.body.notes || '',
  });

  activityLogRepo.log({
    userId: req.user ? req.user.id : null,
    actorRole: reporterRole,
    action: 'SCARCITY_REPORT_SUBMITTED',
    entityType: 'food_scarcity_report',
    entityId: report.id,
    details: { area: report.area, demandKg: report.demand_kg },
    ipAddress: req.ip,
  });

  return res.status(201).json({ report });
}

module.exports = { getAreas, listReports, createReport };
