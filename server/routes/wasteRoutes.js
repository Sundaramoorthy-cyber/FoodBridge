const express = require('express');
const { body } = require('express-validator');
const wasteController = require('../controllers/wasteController');
const { requireAuth, requireRole, requireApprovedOrg } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');

const router = express.Router();

router.use(requireAuth, requireRole('hotel'), requireApprovedOrg);

router.get('/records', wasteController.listRecords);
router.post(
  '/records',
  [
    body('category').trim().notEmpty().withMessage('Category is required'),
    body('quantityKg').isFloat({ gt: 0 }).withMessage('Quantity (kg) must be > 0'),
    body('description').optional().trim(),
    handleValidation,
  ],
  wasteController.createDirectWaste
);
router.post(
  '/from-donation',
  [body('donationId').trim().notEmpty().withMessage('donationId is required'), handleValidation],
  wasteController.createFromDonation
);
router.get('/nearby-bioreactors', wasteController.getNearbyBioReactors);
router.post(
  '/records/:wasteId/schedule',
  [
    body('bioReactorId').trim().notEmpty().withMessage('bioReactorId is required'),
    body('scheduledDate').trim().notEmpty().withMessage('scheduledDate is required'),
    body('vehicleInfo').trim().notEmpty().withMessage('vehicleInfo is required'),
    body('assignedPersonnel').trim().notEmpty().withMessage('assignedPersonnel is required'),
    handleValidation,
  ],
  wasteController.scheduleCollection
);

module.exports = router;
