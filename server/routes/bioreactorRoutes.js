const express = require('express');
const { body } = require('express-validator');
const bioreactorController = require('../controllers/bioreactorController');
const { requireAuth, requireRole, requireApprovedOrg } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');

const router = express.Router();

router.use(requireAuth, requireRole('bioreactor'));

router.get('/dashboard', bioreactorController.getDashboard);
router.get('/collections', requireApprovedOrg, bioreactorController.listCollections);

router.patch(
  '/collections/:collectionId/stage',
  requireApprovedOrg,
  [
    body('status')
      .isIn(['Waste Collected', 'Received at Bio-Reactor', 'Processing', 'Processing Completed'])
      .withMessage('Invalid waste stage'),
    handleValidation,
  ],
  bioreactorController.advanceCollectionStage
);

router.get('/batches', requireApprovedOrg, bioreactorController.listBatches);

router.post(
  '/biogas',
  requireApprovedOrg,
  [
    body('batchId').trim().notEmpty().withMessage('batchId is required'),
    body('recordDate').trim().notEmpty().withMessage('recordDate is required'),
    body('biogasM3').isFloat({ min: 0 }).withMessage('biogasM3 must be >= 0'),
    handleValidation,
  ],
  bioreactorController.recordBiogas
);

router.post(
  '/manure',
  requireApprovedOrg,
  [
    body('batchId').trim().notEmpty().withMessage('batchId is required'),
    body('recordDate').trim().notEmpty().withMessage('recordDate is required'),
    body('manureKg').isFloat({ min: 0 }).withMessage('manureKg must be >= 0'),
    handleValidation,
  ],
  bioreactorController.recordManure
);

router.get('/reports', requireApprovedOrg, bioreactorController.getReports);

router.patch(
  '/manure/:manureId/status',
  requireApprovedOrg,
  [body('status').isIn(['Approved', 'Delivered']).withMessage('Status must be Approved or Delivered'), handleValidation],
  bioreactorController.updateManureRequestStatus
);

module.exports = router;
