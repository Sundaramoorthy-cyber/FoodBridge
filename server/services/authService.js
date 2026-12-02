const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { getDb } = require('../db/connection');
const userRepo = require('../repositories/userRepository');
const activityLogRepo = require('../repositories/activityLogRepository');
const notificationService = require('./notificationService');
const { AppError } = require('../middleware/errorHandler');

const SALT_ROUNDS = 10;

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

function hashResetToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function register(payload, ipAddress = '') {
  const { email, password, fullName, phone, role, organization } = payload;

  const existing = userRepo.findByEmail(email);
  if (existing) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const db = getDb();

  let createdUser;
  const runTx = db.transaction(() => {
    createdUser = userRepo.createUser({
      email,
      passwordHash,
      fullName,
      phone,
      role,
    });

    const org = organization || {};
    if (role === 'hotel' && org.name) {
      db.prepare(
        `INSERT INTO hotels (id, user_id, name, address, district, city, contact_phone, contact_email, latitude, longitude)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        createdUser.id,
        org.name,
        org.address || '',
        org.district || '',
        org.city || '',
        org.contactPhone || phone || '',
        org.contactEmail || email,
        Number(org.latitude) || 12.9716,
        Number(org.longitude) || 77.5946
      );
    } else if (role === 'ngo' && org.name) {
      db.prepare(
        `INSERT INTO ngos (id, user_id, name, registration_number, address, district, city, contact_phone, contact_email, latitude, longitude, service_capacity_kg)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        createdUser.id,
        org.name,
        org.registrationNumber || '',
        org.address || '',
        org.district || '',
        org.city || '',
        org.contactPhone || phone || '',
        org.contactEmail || email,
        Number(org.latitude) || 12.9716,
        Number(org.longitude) || 77.5946,
        Number(org.serviceCapacityKg) || 100
      );
    } else if (role === 'volunteer') {
      db.prepare(
        `INSERT INTO volunteers (id, user_id, preferred_areas, vehicle_type, is_available)
         VALUES (?, ?, ?, ?, 1)`
      ).run(
        crypto.randomUUID(),
        createdUser.id,
        org.preferredAreas || '',
        org.vehicleType || 'Two-Wheeler'
      );
    } else if (role === 'municipal' && org.name) {
      db.prepare(
        `INSERT INTO municipal_authorities (id, user_id, name, department, district, city, contact_phone, contact_email)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        createdUser.id,
        org.name,
        org.department || 'Solid Waste & Food Security',
        org.district || '',
        org.city || '',
        org.contactPhone || phone || '',
        org.contactEmail || email
      );
    } else if (role === 'bioreactor' && org.name) {
      db.prepare(
        `INSERT INTO bio_reactor_facilities (id, user_id, name, address, district, city, contact_phone, contact_email, latitude, longitude, capacity_kg_per_day)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        createdUser.id,
        org.name,
        org.address || '',
        org.district || '',
        org.city || '',
        org.contactPhone || phone || '',
        org.contactEmail || email,
        Number(org.latitude) || 12.9716,
        Number(org.longitude) || 77.5946,
        Number(org.capacityKgPerDay) || 500
      );
    }
  });

  runTx();

  activityLogRepo.log({
    userId: createdUser.id,
    actorRole: createdUser.role,
    action: 'USER_REGISTERED',
    entityType: 'user',
    entityId: createdUser.id,
    details: { email: createdUser.email, role: createdUser.role },
    ipAddress,
  });

  if (['hotel', 'ngo', 'municipal', 'bioreactor'].includes(role)) {
    notificationService.notifyAdmins({
      type: 'ORG_PENDING_APPROVAL',
      title: 'New Organization Pending Approval',
      message: `${fullName} registered a new ${role} account (${email}) awaiting approval.`,
      relatedEntityType: 'user',
      relatedEntityId: createdUser.id,
    });
  }

  const token = signToken(createdUser);
  return { user: createdUser, token };
}

async function login(email, password, ipAddress = '') {
  const userRecord = userRepo.findByEmail(email);
  if (!userRecord) {
    throw new AppError('Invalid email or password.', 401);
  }
  if (!userRecord.is_active) {
    throw new AppError('Your account has been deactivated. Contact an administrator.', 403);
  }

  const match = await bcrypt.compare(password, userRecord.password_hash);
  if (!match) {
    throw new AppError('Invalid email or password.', 401);
  }

  userRepo.updateLastLogin(userRecord.id);
  const safeUser = userRepo.findById(userRecord.id);

  activityLogRepo.log({
    userId: safeUser.id,
    actorRole: safeUser.role,
    action: 'USER_LOGIN',
    entityType: 'user',
    entityId: safeUser.id,
    ipAddress,
  });

  const token = signToken(safeUser);
  return { user: safeUser, token };
}

async function forgotPassword(email, baseUrl) {
  const user = userRepo.findByEmail(email);
  if (!user) {
    // Do not reveal whether email exists
    return { message: 'If that email exists, a password reset link has been generated.' };
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

  userRepo.setResetToken(user.id, tokenHash, expiresAt);

  const resetLink = `${baseUrl}/pages/reset-password.html?token=${rawToken}`;
  if (!env.smtp.host) {
    console.log(`[password-reset] Reset link for ${user.email}: ${resetLink}`);
  }

  activityLogRepo.log({
    userId: user.id,
    actorRole: user.role,
    action: 'PASSWORD_RESET_REQUESTED',
    entityType: 'user',
    entityId: user.id,
  });

  return {
    message: 'If that email exists, a password reset link has been generated.',
    devResetLink: env.nodeEnv === 'development' && !env.smtp.host ? resetLink : undefined,
  };
}

async function resetPassword(rawToken, newPassword) {
  const tokenHash = hashResetToken(rawToken);
  const user = userRepo.findByResetToken(tokenHash);
  if (!user) {
    throw new AppError('Invalid or expired password reset token.', 400);
  }

  const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  userRepo.updatePassword(user.id, passwordHash);

  activityLogRepo.log({
    userId: user.id,
    actorRole: user.role,
    action: 'PASSWORD_RESET_COMPLETED',
    entityType: 'user',
    entityId: user.id,
  });

  return { message: 'Password updated successfully. You may now log in.' };
}

module.exports = { register, login, forgotPassword, resetPassword };
