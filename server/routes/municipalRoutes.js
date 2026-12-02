const express = require('express');
const { body } = require('express-validator');
const municipalController = require('../controllers/municipalController');
const { requireAuth, requireRole, requireApprovedOrg } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');

const router = express.Router();

router.use(requireAuth, requireRole('municipal'));

router.get('/dashboard', municipalController.getDashboard);
router.get('/monitoring', requireApprovedOrg, municipalController.getMonitoring);

router.post(
  '/manure/:manureId/request',
  requireApprovedOrg,
  [body('notes').optional().trim().escape(), handleValidation],
  municipalController.requestManure
);

router.patch(
  '/biogas/:biogasId/utilization',
  requireApprovedOrg,
  [
    body('utilizationM3').isFloat({ min: 0 }).withMessage('utilizationM3 must be >= 0'),
    body('utilizationNotes').optional().trim().escape(),
    handleValidation,
  ],
  municipalController.recordBiogasUtilization
);

module.exports = router;
