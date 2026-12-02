const express = require('express');
const { body } = require('express-validator');
const hotelController = require('../controllers/hotelController');
const { requireAuth, requireRole, requireApprovedOrg } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');
const { upload } = require('../middleware/upload');

const router = express.Router();

router.use(requireAuth, requireRole('hotel'));

router.get('/dashboard', hotelController.getDashboard);

router.put(
  '/profile',
  [
    body('name').trim().notEmpty().withMessage('Hotel name is required').escape(),
    body('address').trim().notEmpty().withMessage('Address is required').escape(),
    body('contactPhone').trim().notEmpty().withMessage('Contact phone is required').escape(),
    body('latitude').isFloat({ min: -90, max: 90 }).withMessage('Valid latitude is required'),
    body('longitude').isFloat({ min: -180, max: 180 }).withMessage('Valid longitude is required'),
    handleValidation,
  ],
  hotelController.updateProfile
);

router.get('/donations', hotelController.listDonations);

router.post(
  '/donations',
  requireApprovedOrg,
  upload.single('image'),
  [
    body('foodType').isIn(['EDIBLE', 'NON-EDIBLE']).withMessage('foodType must be EDIBLE or NON-EDIBLE'),
    body('category').trim().notEmpty().withMessage('Category is required').escape(),
    body('description').trim().notEmpty().withMessage('Description is required').escape(),
    body('quantityKg').isFloat({ gt: 0 }).withMessage('Quantity (kg) must be greater than 0'),
    body('estimatedMeals').optional().isInt({ min: 0 }).withMessage('Estimated meals must be >= 0'),
    body('preparationTime').trim().notEmpty().withMessage('Preparation time is required'),
    body('collectionDeadline').trim().notEmpty().withMessage('Collection deadline is required'),
    handleValidation,
  ],
  hotelController.createDonation
);

router.get('/nearby-ngos', requireApprovedOrg, hotelController.getNearbyNgos);

router.post(
  '/donations/:donationId/send-ngo',
  requireApprovedOrg,
  [body('ngoId').trim().notEmpty().withMessage('ngoId is required'), handleValidation],
  hotelController.sendToNgo
);

router.post(
  '/donations/:donationId/remind',
  requireApprovedOrg,
  hotelController.sendPickupReminder
);

module.exports = router;
