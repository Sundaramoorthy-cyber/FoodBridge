const adminRepo = require('../repositories/adminRepository');
const activityLogRepo = require('../repositories/activityLogRepository');
const settingsRepo = require('../repositories/settingsRepository');
const scarcityService = require('../services/scarcityService');
const notificationService = require('../services/notificationService');
const { parsePagination } = require('../middleware/validate');
const { AppError } = require('../middleware/errorHandler');

function getDashboard(req, res) {
  const summary = adminRepo.getGlobalSummary();
  const scarcity = scarcityService.getAggregatedScarcity({});
  const settings = settingsRepo.getAll();
  return res.json({ ...summary, scarcityCount: scarcity.areas.length, settings });
}

function listOrganizations(req, res) {
  return res.json({ items: adminRepo.listPendingOrganizations() });
}

function updateOrgApproval(req, res, next) {
  try {
    const { orgType, orgId } = req.params;
    const { decision, rejectionReason } = req.body;
    const updated = adminRepo.setOrganizationApproval(
      orgType,
      orgId,
      decision,
      req.user.id,
      rejectionReason || ''
    );
    if (!updated) throw new AppError('Organization not found.', 404);

    notificationService.notifyUser({
      userId: updated.user_id,
      type: decision === 'approved' ? 'ORG_APPROVED' : 'ORG_REJECTED',
      title: `Organization ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
      message:
        decision === 'approved'
          ? `Your ${orgType} organization "${updated.name}" has been approved by Admin.`
          : `Your ${orgType} organization "${updated.name}" was rejected. Reason: ${rejectionReason || 'Not specified'}.`,
      relatedEntityType: orgType,
      relatedEntityId: updated.id,
    });

    activityLogRepo.log({
      userId: req.user.id,
      actorRole: req.user.role,
      action: `ADMIN_${decision.toUpperCase()}_ORG`,
      entityType: orgType,
      entityId: updated.id,
      ipAddress: req.ip,
    });

    return res.json({ organization: updated });
  } catch (err) {
    return next(err);
  }
}

function listUsers(req, res) {
  const { page, limit, offset, search } = parsePagination(req.query, ['created_at'], 'created_at');
  const result = adminRepo.listUsers({
    limit,
    offset,
    search,
    role: req.query.role || '',
    inactiveOnly: req.query.inactiveOnly === 'true',
  });
  return res.json({ ...result, page, limit });
}

function toggleUserStatus(req, res, next) {
  try {
    if (req.params.userId === req.user.id) {
      throw new AppError('You cannot deactivate your own admin account.', 400);
    }
    const updated = adminRepo.toggleUserActive(req.params.userId, req.body.isActive);
    if (!updated) throw new AppError('User not found.', 404);

    activityLogRepo.log({
      userId: req.user.id,
      actorRole: req.user.role,
      action: req.body.isActive ? 'ADMIN_ACTIVATED_USER' : 'ADMIN_DEACTIVATED_USER',
      entityType: 'user',
      entityId: updated.id,
      ipAddress: req.ip,
    });

    return res.json({ user: updated });
  } catch (err) {
    return next(err);
  }
}

function listActivityLogs(req, res) {
  const { page, limit, offset, sortBy, sortDir, search } = parsePagination(
    req.query,
    ['created_at', 'action', 'actor_role', 'entity_type'],
    'created_at'
  );
  const result = activityLogRepo.list({
    limit,
    offset,
    sortBy,
    sortDir,
    search,
    role: req.query.role || '',
  });
  return res.json({ ...result, page, limit });
}

function updateSettings(req, res) {
  const { highThreshold, mediumThreshold } = req.body;
  if (highThreshold !== undefined) {
    settingsRepo.upsert('scarcity_high_threshold', highThreshold, '', req.user.id);
  }
  if (mediumThreshold !== undefined) {
    settingsRepo.upsert('scarcity_medium_threshold', mediumThreshold, '', req.user.id);
  }
  activityLogRepo.log({
    userId: req.user.id,
    actorRole: req.user.role,
    action: 'ADMIN_SETTINGS_UPDATED',
    entityType: 'settings',
    details: { highThreshold, mediumThreshold },
    ipAddress: req.ip,
  });
  return res.json({ settings: settingsRepo.getAll() });
}

function getMonitor(req, res) {
  return res.json(adminRepo.getGlobalOperationsMonitor());
}

module.exports = {
  getDashboard,
  listOrganizations,
  updateOrgApproval,
  listUsers,
  toggleUserStatus,
  listActivityLogs,
  updateSettings,
  getMonitor,
};
