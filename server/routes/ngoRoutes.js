const express = require('express');
const { body } = require('express-validator');
const ngoController = require('../controllers/ngoController');
const { requireAuth, requireRole, requireApprovedOrg } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');

const router = express.Router();

router.use(requireAuth, requireRole('ngo'));

router.get('/dashboard', ngoController.getDashboard);
router.get('/requests', requireApprovedOrg, ngoController.listRequests);
router.get('/available-donations', requireApprovedOrg, ngoController.listAvailableDonations);
router.post('/donations/:donationId/claim', requireApprovedOrg, ngoController.claimAvailableDonation);

router.post(
  '/requests/:requestId/respond',
  requireApprovedOrg,
  [body('decision').isIn(['Accepted', 'Rejected']).withMessage('Decision must be Accepted or Rejected'), handleValidation],
  ngoController.respondToRequest
);

router.get('/volunteers', requireApprovedOrg, ngoController.listAvailableVolunteers);

router.post(
  '/requests/:requestId/assign-volunteer',
  requireApprovedOrg,
  [body('volunteerId').trim().notEmpty().withMessage('volunteerId is required'), handleValidation],
  ngoController.assignVolunteer
);

router.post(
  '/requests/:requestId/confirm-distribution',
  requireApprovedOrg,
  [
    body('peopleSupported').optional().isInt({ min: 1 }).withMessage('People supported must be >= 1'),
    body('distributionNotes').optional().trim().escape(),
    handleValidation,
  ],
  ngoController.confirmDistribution
);

module.exports = router;
