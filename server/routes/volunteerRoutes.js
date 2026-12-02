const express = require('express');
const { body } = require('express-validator');
const volunteerController = require('../controllers/volunteerController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');
const { upload } = require('../middleware/upload');

const router = express.Router();

router.use(requireAuth, requireRole('volunteer'));

router.get('/dashboard', volunteerController.getDashboard);

router.put(
  '/profile',
  [
    body('preferredAreas').optional().trim().escape(),
    body('vehicleType').optional().trim().escape(),
    handleValidation,
  ],
  volunteerController.updateProfile
);

router.get('/assignments', volunteerController.listAssignments);

router.patch(
  '/assignments/:assignmentId/status',
  upload.single('pickupImage'),
  [
    body('status')
      .isIn(['Accepted', 'Rejected', 'Picked Up', 'In Transit', 'Delivered'])
      .withMessage('Invalid assignment status'),
    body('deliveryNotes').optional().trim().escape(),
    handleValidation,
  ],
  volunteerController.updateAssignmentStatus
);

module.exports = router;
