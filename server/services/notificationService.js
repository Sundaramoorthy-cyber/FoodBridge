const notificationRepo = require('../repositories/notificationRepository');
const userRepo = require('../repositories/userRepository');

function notifyUser({ userId, type, title, message, relatedEntityType = '', relatedEntityId = '', isDemo = 0 }) {
  if (!userId) return null;
  return notificationRepo.create({
    userId,
    type,
    title,
    message,
    relatedEntityType,
    relatedEntityId,
    isDemo,
  });
}

function notifyUsers(userIds, payload) {
  const uniqueIds = [...new Set((userIds || []).filter(Boolean))];
  return uniqueIds.map((userId) => notifyUser({ ...payload, userId }));
}

function notifyAdmins(payload) {
  const adminIds = userRepo.findAdminIds();
  return notifyUsers(adminIds, payload);
}

module.exports = { notifyUser, notifyUsers, notifyAdmins };
