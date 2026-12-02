const notificationRepo = require('../repositories/notificationRepository');
const { parsePagination } = require('../middleware/validate');

function list(req, res) {
  const { limit, offset } = parsePagination(req.query, ['created_at'], 'created_at');
  const unreadOnly = req.query.unreadOnly === 'true';
  const result = notificationRepo.listForUser(req.user.id, { limit, offset, unreadOnly });
  return res.json(result);
}

function markRead(req, res) {
  const ok = notificationRepo.markAsRead(req.params.id, req.user.id);
  if (!ok) {
    return res.status(404).json({ error: 'Notification not found' });
  }
  return res.json({ message: 'Notification marked as read' });
}

function markAllRead(req, res) {
  const updated = notificationRepo.markAllAsRead(req.user.id);
  return res.json({ message: 'All notifications marked as read', updated });
}

module.exports = { list, markRead, markAllRead };
