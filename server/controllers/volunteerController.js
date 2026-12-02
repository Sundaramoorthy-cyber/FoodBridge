const { getDb } = require('../db/connection');
const volunteerRepo = require('../repositories/volunteerRepository');
const activityLogRepo = require('../repositories/activityLogRepository');
const geoService = require('../services/geoService');
const notificationService = require('../services/notificationService');
const { parsePagination } = require('../middleware/validate');
const { AppError } = require('../middleware/errorHandler');

const VALID_TRANSITIONS = {
  Pending: ['Accepted', 'Rejected'],
  Accepted: ['Picked Up'],
  'Picked Up': ['In Transit'],
  'In Transit': ['Delivered'],
};

function getDashboard(req, res) {
  const volunteer = volunteerRepo.getVolunteerByUserId(req.user.id);
  return res.json({ volunteer });
}

function updateProfile(req, res) {
  const volunteer = volunteerRepo.updateVolunteerProfile(req.user.id, {
    preferredAreas: req.body.preferredAreas,
    vehicleType: req.body.vehicleType,
    isAvailable: req.body.isAvailable === true || req.body.isAvailable === 'true',
    latitude: req.body.latitude,
    longitude: req.body.longitude,
  });
  return res.json({ volunteer });
}

function listAssignments(req, res) {
  const volunteer = volunteerRepo.getVolunteerByUserId(req.user.id);
  if (!volunteer) return res.json({ items: [], total: 0, page: 1, limit: 10 });

  const { page, limit, offset, sortBy, sortDir, search } = parsePagination(
    req.query,
    ['created_at', 'status'],
    'created_at'
  );
  const result = volunteerRepo.listAssignmentsForVolunteer(volunteer.id, {
    limit,
    offset,
    sortBy,
    sortDir,
    status: req.query.status || '',
    search,
  });

  const items = result.items.map((a) => ({
    ...a,
    directions_url: geoService.buildDirectionsUrl(a.hotel_lat, a.hotel_lng, a.ngo_lat, a.ngo_lng),
  }));

  return res.json({ items, total: result.total, page, limit });
}

function updateAssignmentStatus(req, res, next) {
  try {
    const volunteer = volunteerRepo.getVolunteerByUserId(req.user.id);
    const assignment = volunteerRepo.findAssignmentById(req.params.assignmentId);
    if (!assignment || assignment.volunteer_id !== volunteer.id) {
      throw new AppError('Assignment not found.', 404);
    }

    const nextStatus = req.body.status;
    const allowed = VALID_TRANSITIONS[assignment.status] || [];
    if (!allowed.includes(nextStatus)) {
      throw new AppError(
        `Invalid status transition from "${assignment.status}" to "${nextStatus}". Allowed: ${allowed.join(', ') || 'none'}.`,
        400
      );
    }

    const db = getDb();
    const pickupImagePath = req.file ? `/uploads/${req.file.filename}` : assignment.pickup_image_path;
    const deliveryNotes = req.body.deliveryNotes !== undefined ? req.body.deliveryNotes : assignment.delivery_notes;

    const tsFieldMap = {
      Accepted: 'accepted_at',
      'Picked Up': 'picked_up_at',
      'In Transit': 'in_transit_at',
      Delivered: 'delivered_at',
    };
    const tsCol = tsFieldMap[nextStatus];

    const runTx = db.transaction(() => {
      if (tsCol) {
        db.prepare(
          `UPDATE volunteer_assignments
           SET status = ?, pickup_image_path = ?, delivery_notes = ?, ${tsCol} = datetime('now'), updated_at = datetime('now')
           WHERE id = ?`
        ).run(nextStatus, pickupImagePath, deliveryNotes || '', assignment.id);
      } else {
        db.prepare(
          `UPDATE volunteer_assignments
           SET status = ?, delivery_notes = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(nextStatus, deliveryNotes || '', assignment.id);
      }

      if (nextStatus === 'In Transit' || nextStatus === 'Picked Up') {
        db.prepare("UPDATE food_donations SET status = 'In Transit', updated_at = datetime('now') WHERE id = ?").run(
          assignment.donation_id
        );
      } else if (nextStatus === 'Delivered') {
        db.prepare("UPDATE food_donations SET status = 'Distributed', updated_at = datetime('now') WHERE id = ?").run(
          assignment.donation_id
        );
      }
    });

    runTx();

    notificationService.notifyUsers([assignment.ngo_user_id, assignment.hotel_user_id], {
      type: 'VOLUNTEER_STATUS_UPDATE',
      title: `Volunteer Status: ${nextStatus}`,
      message: `${assignment.volunteer_name} updated ${assignment.category} (${assignment.quantity_kg} kg) to ${nextStatus}.`,
      relatedEntityType: 'volunteer_assignment',
      relatedEntityId: assignment.id,
    });

    activityLogRepo.log({
      userId: req.user.id,
      actorRole: req.user.role,
      action: 'VOLUNTEER_STATUS_UPDATED',
      entityType: 'volunteer_assignment',
      entityId: assignment.id,
      details: { from: assignment.status, to: nextStatus },
      ipAddress: req.ip,
    });

    return res.json({ assignment: volunteerRepo.findAssignmentById(assignment.id) });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboard,
  updateProfile,
  listAssignments,
  updateAssignmentStatus,
};
