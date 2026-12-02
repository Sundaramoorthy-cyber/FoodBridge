const env = require('../config/env');
const authService = require('../services/authService');
const userRepo = require('../repositories/userRepository');
const { COOKIE_NAME } = require('../middleware/auth');

function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

async function register(req, res, next) {
  try {
    const { user, token } = await authService.register(req.body, req.ip);
    setAuthCookie(res, token);
    return res.status(201).json({ user });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const { user, token } = await authService.login(email, password, req.ip);
    setAuthCookie(res, token);
    return res.json({ user });
  } catch (err) {
    return next(err);
  }
}

function logout(req, res) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
  return res.json({ message: 'Logged out successfully' });
}

function me(req, res) {
  return res.json({
    user: req.user,
    organization: req.org || null,
    volunteer: req.volunteer || null,
  });
}

function updateProfile(req, res, next) {
  try {
    const updated = userRepo.updateProfile(req.user.id, {
      fullName: req.body.fullName,
      phone: req.body.phone,
    });
    return res.json({ user: updated });
  } catch (err) {
    return next(err);
  }
}

async function forgotPassword(req, res, next) {
  try {
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const result = await authService.forgotPassword(req.body.email, baseUrl);
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

async function resetPassword(req, res, next) {
  try {
    const result = await authService.resetPassword(req.body.token, req.body.password);
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  login,
  logout,
  me,
  updateProfile,
  forgotPassword,
  resetPassword,
};
