const { getDb } = require('../db/connection');
const distributionRepo = require('../repositories/distributionRepository');
const donationRepo = require('../repositories/donationRepository');
const volunteerRepo = require('../repositories/volunteerRepository');
const activityLogRepo = require('../repositories/activityLogRepository');
const geoService = require('../services/geoService');
const notificationService = require('../services/notificationService');
const { parsePagination } = require('../middleware/validate');
const { AppError } = require('../middleware/errorHandler');

function getDashboard(req, res) {
  const ngo = req.org || null;
  const stats = ngo ? distributionRepo.getNgoStats(ngo.id) : null;
  return res.json({ ngo, stats });
}

function listRequests(req, res) {
  const ngo = req.org;
  if (!ngo) return res.json({ items: [], total: 0, page: 1, limit: 10 });

  const { page, limit, offset, sortBy, sortDir, search } = parsePagination(
    req.query,
    ['created_at', 'distance_km', 'status'],
    'created_at'
  );

  const result = distributionRepo.listForNgo(ngo.id, {
    limit,
    offset,
    sortBy,
    sortDir,
    search,
    status: req.query.status || '',
    location: req.query.location || '',
    minQuantity: req.query.minQuantity || '',
    deadlineBefore: req.query.deadlineBefore || '',
  });
  return res.json({ ...result, page, limit });
}

function listAvailableDonations(req, res) {
  const ngo = req.org;
  const { page, limit, offset, search } = parsePagination(req.query, ['created_at'], 'created_at');
  const result = distributionRepo.listAvailableDonationsForNgo(ngo.id, {
    limit,
    offset,
    search,
    location: req.query.location || '',
    minQuantity: req.query.minQuantity || '',
    deadlineBefore: req.query.deadlineBefore || '',
  });

  const items = result.items.map((d) => ({
    ...d,
    distance_km: geoService.haversineDistanceKm(ngo.latitude, ngo.longitude, d.hotel_lat, d.hotel_lng),
  }));

  return res.json({ items, total: result.total, page, limit });
}

function claimAvailableDonation(req, res, next) {
  try {
    const ngo = req.org;
    const donation = donationRepo.findDonationById(req.params.donationId);
    if (!donation || donation.food_type !== 'EDIBLE' || donation.status !== 'Available') {
      throw new AppError('Donation is no longer available.', 400);
    }
    const distanceKm = geoService.haversineDistanceKm(
      donation.hotel_lat,
      donation.hotel_lng,
      ngo.latitude,
      ngo.longitude
    );
    const request = distributionRepo.createRequest({
      donationId: donation.id,
      ngoId: ngo.id,
      distanceKm,
    });
    // Auto-accept when NGO directly claims an available donation
    getDb()
      .prepare("UPDATE food_distribution_requests SET status = 'Accepted', responded_at = datetime('now'), updated_at = datetime('now') WHERE id = ?")
      .run(request.id);
    donationRepo.updateDonationStatus(donation.id, 'Accepted');

    notificationService.notifyUser({
      userId: donation.hotel_user_id,
      type: 'NGO_ACCEPTED',
      title: 'NGO Claimed & Accepted Donation',
      message: `${ngo.name} accepted your ${donation.quantity_kg} kg (${donation.category}) donation.`,
      relatedEntityType: 'food_distribution_request',
      relatedEntityId: request.id,
    });

    return res.status(201).json({ request: distributionRepo.findRequestById(request.id) });
  } catch (err) {
    return next(err);
  }
}

function respondToRequest(req, res, next) {
  try {
    const ngo = req.org;
    const request = distributionRepo.findRequestById(req.params.requestId);
    if (!request || request.ngo_id !== ngo.id) {
      throw new AppError('Distribution request not found.', 404);
    }
    if (request.status !== 'Pending') {
      throw new AppError(`Cannot respond to a request in status ${request.status}.`, 400);
    }

    const decision = req.body.decision; // 'Accepted' | 'Rejected'
    const db = getDb();
    db.prepare(
      "UPDATE food_distribution_requests SET status = ?, responded_at = datetime('now'), updated_at = datetime('now') WHERE id = ?"
    ).run(decision, request.id);

    if (decision === 'Accepted') {
      donationRepo.updateDonationStatus(request.donation_id, 'Accepted');
    }

    notificationService.notifyUser({
      userId: request.hotel_user_id,
      type: decision === 'Accepted' ? 'NGO_ACCEPTED' : 'NGO_REJECTED',
      title: `NGO ${decision} Donation`,
      message: `${ngo.name} ${decision.toLowerCase()} your ${request.quantity_kg} kg (${request.category}) donation.`,
      relatedEntityType: 'food_distribution_request',
      relatedEntityId: request.id,
    });

    activityLogRepo.log({
      userId: req.user.id,
      actorRole: req.user.role,
      action: `NGO_${decision.toUpperCase()}_DONATION`,
      entityType: 'food_distribution_request',
      entityId: request.id,
      ipAddress: req.ip,
    });

    return res.json({ request: distributionRepo.findRequestById(request.id) });
  } catch (err) {
    return next(err);
  }
}

function listAvailableVolunteers(req, res) {
  return res.json({ items: volunteerRepo.listAvailableVolunteers() });
}

function assignVolunteer(req, res, next) {
  try {
    const ngo = req.org;
    const request = distributionRepo.findRequestById(req.params.requestId);
    if (!request || request.ngo_id !== ngo.id) {
      throw new AppError('Distribution request not found.', 404);
    }
    if (!['Accepted', 'Volunteer Assigned'].includes(request.status)) {
      throw new AppError('Request must be Accepted before assigning a volunteer.', 400);
    }

    const db = getDb();
    const volunteer = db
      .prepare('SELECT v.*, u.full_name FROM volunteers v JOIN users u ON v.user_id = u.id WHERE v.id = ?')
      .get(req.body.volunteerId);
    if (!volunteer) {
      throw new AppError('Volunteer not found.', 404);
    }

    const activeAssign = db
      .prepare(
        "SELECT id FROM volunteer_assignments WHERE distribution_request_id = ? AND status NOT IN ('Rejected')"
      )
      .get(request.id);
    if (activeAssign) {
      throw new AppError('A volunteer is already assigned to this request.', 409);
    }

    const assignment = volunteerRepo.createAssignment({
      distributionRequestId: request.id,
      volunteerId: volunteer.id,
      assignedByNgoId: ngo.id,
    });

    db.prepare(
      "UPDATE food_distribution_requests SET status = 'Volunteer Assigned', updated_at = datetime('now') WHERE id = ?"
    ).run(request.id);

    notificationService.notifyUser({
      userId: volunteer.user_id,
      type: 'VOLUNTEER_ASSIGNED',
      title: 'New Pickup Assignment',
      message: `${ngo.name} assigned you to pick up ${request.quantity_kg} kg from ${request.hotel_name}.`,
      relatedEntityType: 'volunteer_assignment',
      relatedEntityId: assignment.id,
    });

    activityLogRepo.log({
      userId: req.user.id,
      actorRole: req.user.role,
      action: 'VOLUNTEER_ASSIGNED',
      entityType: 'volunteer_assignment',
      entityId: assignment.id,
      details: { volunteerId: volunteer.id, requestId: request.id },
      ipAddress: req.ip,
    });

    return res.status(201).json({ assignment });
  } catch (err) {
    return next(err);
  }
}

function confirmDistribution(req, res, next) {
  try {
    const ngo = req.org;
    const request = distributionRepo.findRequestById(req.params.requestId);
    if (!request || request.ngo_id !== ngo.id) {
      throw new AppError('Distribution request not found.', 404);
    }

    const db = getDb();
    const assignment = db
      .prepare("SELECT * FROM volunteer_assignments WHERE distribution_request_id = ? AND status = 'Delivered'")
      .get(request.id);

    if (!assignment) {
      throw new AppError('Volunteer must mark the assignment as Delivered before distribution can be confirmed.', 400);
    }

    const peopleSupported = parseInt(req.body.peopleSupported, 10) || request.estimated_meals || 1;
    const notes = req.body.distributionNotes || '';

    const runTx = db.transaction(() => {
      db.prepare(
        `UPDATE volunteer_assignments
         SET status = 'Completed', completed_at = datetime('now'), updated_at = datetime('now')
         WHERE id = ?`
      ).run(assignment.id);

      db.prepare(
        `UPDATE food_distribution_requests
         SET status = 'Completed', people_supported = ?, distribution_notes = ?,
             distributed_at = datetime('now'), updated_at = datetime('now')
         WHERE id = ?`
      ).run(peopleSupported, notes, request.id);

      db.prepare(
        "UPDATE food_donations SET status = 'Completed', updated_at = datetime('now') WHERE id = ?"
      ).run(request.donation_id);

      db.prepare(
        "UPDATE volunteers SET completed_deliveries_count = completed_deliveries_count + 1, updated_at = datetime('now') WHERE id = ?"
      ).run(assignment.volunteer_id);
    });

    runTx();

    const volunteerUser = db.prepare('SELECT user_id FROM volunteers WHERE id = ?').get(assignment.volunteer_id);
    notificationService.notifyUsers([request.hotel_user_id, volunteerUser && volunteerUser.user_id], {
      type: 'DISTRIBUTION_COMPLETED',
      title: 'Food Distribution Confirmed',
      message: `${ngo.name} confirmed distribution of ${request.quantity_kg} kg (${peopleSupported} people supported).`,
      relatedEntityType: 'food_distribution_request',
      relatedEntityId: request.id,
    });

    activityLogRepo.log({
      userId: req.user.id,
      actorRole: req.user.role,
      action: 'DISTRIBUTION_CONFIRMED',
      entityType: 'food_distribution_request',
      entityId: request.id,
      details: { peopleSupported },
      ipAddress: req.ip,
    });

    return res.json({ request: distributionRepo.findRequestById(request.id) });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboard,
  listRequests,
  listAvailableDonations,
  claimAvailableDonation,
  respondToRequest,
  listAvailableVolunteers,
  assignVolunteer,
  confirmDistribution,
};
