const express = require('express');
const { body } = require('express-validator');
const scarcityController = require('../controllers/scarcityController');
const { optionalAuth } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');

const router = express.Router();

router.get('/areas', scarcityController.getAreas);
router.get('/reports', scarcityController.listReports);

router.post(
  '/reports',
  optionalAuth,
  [
    body('area').trim().notEmpty().withMessage('Area is required').escape(),
    body('district').trim().notEmpty().withMessage('District is required').escape(),
    body('city').trim().notEmpty().withMessage('City is required').escape(),
    body('latitude').isFloat({ min: -90, max: 90 }).withMessage('Valid latitude is required'),
    body('longitude').isFloat({ min: -180, max: 180 }).withMessage('Valid longitude is required'),
    body('peopleNeedingFood').isInt({ gt: 0 }).withMessage('People needing food must be > 0'),
    body('demandKg').isFloat({ gt: 0 }).withMessage('Demand (kg) must be > 0'),
    body('reportDate').trim().notEmpty().withMessage('Report date is required'),
    body('notes').optional().trim().escape(),
    handleValidation,
  ],
  scarcityController.createReport
);

module.exports = router;
