const express = require('express');
const { body } = require('express-validator');
const authController = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');

const router = express.Router();

const ALLOWED_PUBLIC_ROLES = ['hotel', 'ngo', 'volunteer', 'municipal', 'bioreactor'];

router.post(
  '/register',
  [
    body('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
    body('password')
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters long'),
    body('fullName').trim().notEmpty().withMessage('Full name is required').escape(),
    body('phone').optional().trim().escape(),
    body('role')
      .isIn(ALLOWED_PUBLIC_ROLES)
      .withMessage('Role must be hotel, ngo, volunteer, municipal, or bioreactor'),
    handleValidation,
  ],
  authController.register
);

router.post(
  '/login',
  [
    body('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
    body('password').notEmpty().withMessage('Password is required'),
    handleValidation,
  ],
  authController.login
);

router.post('/logout', authController.logout);

router.get('/me', requireAuth, authController.me);

router.put(
  '/profile',
  requireAuth,
  [
    body('fullName').trim().notEmpty().withMessage('Full name is required').escape(),
    body('phone').optional().trim().escape(),
    handleValidation,
  ],
  authController.updateProfile
);

router.post(
  '/forgot-password',
  [body('email').isEmail().withMessage('Valid email is required').normalizeEmail(), handleValidation],
  authController.forgotPassword
);

router.post(
  '/reset-password',
  [
    body('token').trim().notEmpty().withMessage('Reset token is required'),
    body('password')
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters long'),
    handleValidation,
  ],
  authController.resetPassword
);

module.exports = router;
