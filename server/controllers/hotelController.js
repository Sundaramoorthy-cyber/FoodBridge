const { getDb } = require('../db/connection');
const donationRepo = require('../repositories/donationRepository');
const distributionRepo = require('../repositories/distributionRepository');
const activityLogRepo = require('../repositories/activityLogRepository');
const geoService = require('../services/geoService');
const notificationService = require('../services/notificationService');
const { parsePagination } = require('../middleware/validate');
const { AppError } = require('../middleware/errorHandler');

const PLATE_LEFTOVER_CATEGORIES = [
  'plate_leftovers',
  'served_food',
  'table_scraps',
  'half_eaten',
  'plate leftovers',
];

function getDashboard(req, res) {
  const hotel = donationRepo.getHotelByUserId(req.user.id);
  const stats = hotel ? donationRepo.getHotelStats(hotel.id) : null;
  return res.json({ hotel, stats });
}

function updateProfile(req, res) {
  const hotel = donationRepo.upsertHotelProfile(req.user.id, req.body);
  activityLogRepo.log({
    userId: req.user.id,
    actorRole: req.user.role,
    action: 'HOTEL_PROFILE_UPDATED',
    entityType: 'hotel',
    entityId: hotel.id,
    ipAddress: req.ip,
  });
  return res.json({ hotel });
}

function createDonation(req, res, next) {
  try {
    const hotel = req.org;
    const {
      foodType,
      category,
      description,
      quantityKg,
      estimatedMeals,
      preparationTime,
      collectionDeadline,
      storageConditions,
      transportConditions,
      untouchedDeclaration,
    } = req.body;

    // Food safety rule 1: reject expired deadlines
    const deadlineDate = new Date(collectionDeadline);
    if (Number.isNaN(deadlineDate.getTime()) || deadlineDate <= new Date()) {
      throw new AppError('Collection deadline must be a valid future date and time.', 400);
    }

    // Food safety rules for EDIBLE entries
    const normalizedCategory = String(category || '').trim().toLowerCase();
    const isUntouched = untouchedDeclaration === true || untouchedDeclaration === 'true' || untouchedDeclaration === '1';

    if (foodType === 'EDIBLE') {
      if (PLATE_LEFTOVER_CATEGORIES.includes(normalizedCategory)) {
        throw new AppError('Plate-leftover or served-food categories are strictly prohibited for edible donations.', 400);
      }
      if (!isUntouched) {
        throw new AppError('Edible donations require the "untouched, never served from plates" safety declaration.', 400);
      }
      if (!storageConditions || !String(storageConditions).trim()) {
        throw new AppError('Storage conditions are required for edible donations.', 400);
      }
      if (!transportConditions || !String(transportConditions).trim()) {
        throw new AppError('Transport conditions are required for edible donations.', 400);
      }
    }

    const imagePath = req.file ? `/uploads/${req.file.filename}` : null;

    const donation = donationRepo.createDonation(hotel.id, {
      foodType,
      category,
      description,
      quantityKg,
      estimatedMeals,
      preparationTime,
      collectionDeadline,
      storageConditions: storageConditions || 'Standard sealed bin',
      transportConditions: transportConditions || 'Covered waste transport',
      untouchedDeclaration: isUntouched,
      imagePath,
    });

    activityLogRepo.log({
      userId: req.user.id,
      actorRole: req.user.role,
      action: 'FOOD_DONATION_CREATED',
      entityType: 'food_donation',
      entityId: donation.id,
      details: { foodType, quantityKg, category },
      ipAddress: req.ip,
    });

    return res.status(201).json({ donation });
  } catch (err) {
    return next(err);
  }
}

function listDonations(req, res) {
  const hotel = donationRepo.getHotelByUserId(req.user.id);
  if (!hotel) {
    return res.json({ items: [], total: 0, page: 1, limit: 10 });
  }
  const { page, limit, offset, sortBy, sortDir, search } = parsePagination(
    req.query,
    ['created_at', 'quantity_kg', 'collection_deadline', 'status', 'food_type'],
    'created_at'
  );
  const result = donationRepo.listDonationsForHotel(hotel.id, {
    limit,
    offset,
    sortBy,
    sortDir,
    search,
    foodType: req.query.foodType || '',
    status: req.query.status || '',
  });
  return res.json({ ...result, page, limit });
}

function getNearbyNgos(req, res, next) {
  try {
    const hotel = req.org;
    const ngos = donationRepo.getApprovedNgos().map((ngo) => ({
      ...ngo,
      distance_km: geoService.haversineDistanceKm(
        hotel.latitude,
        hotel.longitude,
        ngo.latitude,
        ngo.longitude
      ),
    }));
    ngos.sort((a, b) => a.distance_km - b.distance_km);
    return res.json({ items: ngos });
  } catch (err) {
    return next(err);
  }
}

function sendToNgo(req, res, next) {
  try {
    const hotel = req.org;
    const donation = donationRepo.findDonationById(req.params.donationId);
    if (!donation || donation.hotel_id !== hotel.id) {
      throw new AppError('Donation not found.', 404);
    }
    if (donation.food_type !== 'EDIBLE') {
      throw new AppError('Only EDIBLE donations can be sent to NGOs.', 400);
    }

    const db = getDb();
    const ngo = db
      .prepare("SELECT * FROM ngos WHERE id = ? AND approval_status = 'approved'")
      .get(req.body.ngoId);
    if (!ngo) {
      throw new AppError('Selected NGO not found or not approved.', 404);
    }

    const existing = db
      .prepare('SELECT id FROM food_distribution_requests WHERE donation_id = ? AND ngo_id = ?')
      .get(donation.id, ngo.id);
    if (existing) {
      throw new AppError('A request for this donation has already been sent to this NGO.', 409);
    }

    const distanceKm = geoService.haversineDistanceKm(
      hotel.latitude,
      hotel.longitude,
      ngo.latitude,
      ngo.longitude
    );

    const request = distributionRepo.createRequest({
      donationId: donation.id,
      ngoId: ngo.id,
      distanceKm,
    });

    if (donation.status === 'Available') {
      donationRepo.updateDonationStatus(donation.id, 'Requested');
    }

    notificationService.notifyUser({
      userId: ngo.user_id,
      type: 'NEW_DONATION_REQUEST',
      title: 'New Edible Food Donation Request',
      message: `${hotel.name} offered ${donation.quantity_kg} kg (${donation.category}) — ${distanceKm} km away.`,
      relatedEntityType: 'food_distribution_request',
      relatedEntityId: request.id,
    });

    activityLogRepo.log({
      userId: req.user.id,
      actorRole: req.user.role,
      action: 'DONATION_SENT_TO_NGO',
      entityType: 'food_distribution_request',
      entityId: request.id,
      details: { donationId: donation.id, ngoId: ngo.id, distanceKm },
      ipAddress: req.ip,
    });

    return res.status(201).json({ request });
  } catch (err) {
    return next(err);
  }
}

function sendPickupReminder(req, res, next) {
  try {
    const hotel = req.org;
    const donation = donationRepo.findDonationById(req.params.donationId);
    if (!donation || donation.hotel_id !== hotel.id) {
      throw new AppError('Donation not found.', 404);
    }

    const db = getDb();
    const recipients = db
      .prepare(
        `SELECT n.user_id AS ngo_user_id, vu.id AS volunteer_user_id
         FROM food_distribution_requests r
         JOIN ngos n ON r.ngo_id = n.id
         LEFT JOIN volunteer_assignments va ON va.distribution_request_id = r.id AND va.status NOT IN ('Rejected', 'Completed')
         LEFT JOIN volunteers v ON va.volunteer_id = v.id
         LEFT JOIN users vu ON v.user_id = vu.id
         WHERE r.donation_id = ? AND r.status IN ('Pending', 'Accepted', 'Volunteer Assigned')`
      )
      .all(donation.id);

    const userIds = [];
    recipients.forEach((r) => {
      if (r.ngo_user_id) userIds.push(r.ngo_user_id);
      if (r.volunteer_user_id) userIds.push(r.volunteer_user_id);
    });

    if (!userIds.length) {
      throw new AppError('No active NGO or volunteer assigned to remind for this donation.', 400);
    }

    notificationService.notifyUsers(userIds, {
      type: 'PICKUP_REMINDER',
      title: 'Urgent Pickup Reminder',
      message: `Reminder from ${hotel.name}: ${donation.quantity_kg} kg (${donation.category}) must be collected before ${donation.collection_deadline}.`,
      relatedEntityType: 'food_donation',
      relatedEntityId: donation.id,
    });

    activityLogRepo.log({
      userId: req.user.id,
      actorRole: req.user.role,
      action: 'PICKUP_REMINDER_SENT',
      entityType: 'food_donation',
      entityId: donation.id,
      details: { recipientsCount: userIds.length },
      ipAddress: req.ip,
    });

    return res.json({ message: `Pickup reminder sent to ${userIds.length} recipient(s).` });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboard,
  updateProfile,
  createDonation,
  listDonations,
  getNearbyNgos,
  sendToNgo,
  sendPickupReminder,
};
