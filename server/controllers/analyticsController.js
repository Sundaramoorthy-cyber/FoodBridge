const analyticsRepo = require('../repositories/analyticsRepository');
const exportService = require('../services/exportService');

function getOverview(req, res) {
  const granularity = ['daily', 'weekly', 'monthly'].includes(req.query.granularity)
    ? req.query.granularity
    : 'daily';
  return res.json(analyticsRepo.getOverview(granularity));
}

function exportCsv(req, res) {
  const granularity = ['daily', 'weekly', 'monthly'].includes(req.query.granularity)
    ? req.query.granularity
    : 'daily';
  const overview = analyticsRepo.getOverview(granularity);
  const csv = exportService.generateAnalyticsCsv(overview);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="foodbridge-analytics.csv"');
  return res.send(csv);
}

function exportPdf(req, res) {
  const granularity = ['daily', 'weekly', 'monthly'].includes(req.query.granularity)
    ? req.query.granularity
    : 'daily';
  const overview = analyticsRepo.getOverview(granularity);
  return exportService.streamAnalyticsPdf(res, overview);
}

module.exports = { getOverview, exportCsv, exportPdf };
