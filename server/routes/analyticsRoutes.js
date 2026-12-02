const express = require('express');
const analyticsController = require('../controllers/analyticsController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/overview', analyticsController.getOverview);

router.get(
  '/export/csv',
  requireAuth,
  requireRole('admin', 'municipal', 'ngo', 'bioreactor', 'hotel'),
  analyticsController.exportCsv
);

router.get(
  '/export/pdf',
  requireAuth,
  requireRole('admin', 'municipal', 'ngo', 'bioreactor', 'hotel'),
  analyticsController.exportPdf
);

module.exports = router;
