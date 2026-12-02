const express = require('express');
const { body } = require('express-validator');
const adminController = require('../controllers/adminController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

router.get('/dashboard', adminController.getDashboard);
router.get('/organizations', adminController.listOrganizations);

router.patch(
  '/organizations/:orgType/:orgId/approval',
  [
    body('decision').isIn(['approved', 'rejected']).withMessage('Decision must be approved or rejected'),
    body('rejectionReason').optional().trim().escape(),
    handleValidation,
  ],
  adminController.updateOrgApproval
);

router.get('/users', adminController.listUsers);
router.patch(
  '/users/:userId/status',
  [body('isActive').isBoolean().withMessage('isActive boolean is required'), handleValidation],
  adminController.toggleUserStatus
);

router.get('/activity-logs', adminController.listActivityLogs);
router.get('/monitor', adminController.getMonitor);

router.put(
  '/settings',
  [
    body('highThreshold').optional().isFloat({ min: 1 }).withMessage('highThreshold must be >= 1'),
    body('mediumThreshold').optional().isFloat({ min: 1 }).withMessage('mediumThreshold must be >= 1'),
    handleValidation,
  ],
  adminController.updateSettings
);

module.exports = router;
