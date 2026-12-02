const wasteRepo = require('../repositories/wasteRepository');
const donationRepo = require('../repositories/donationRepository');
const geoService = require('../services/geoService');
const notificationService = require('../services/notificationService');
const activityLogRepo = require('../repositories/activityLogRepository');
const { parsePagination } = require('../middleware/validate');
const { AppError } = require('../middleware/errorHandler');

function listRecords(req, res) {
  const hotel = req.org;
  const { page, limit, offset } = parsePagination(req.query, ['created_at'], 'created_at');
  const result = wasteRepo.listWasteForHotel(hotel.id, { limit, offset });
  return res.json({ ...result, page, limit });
}

function createDirectWaste(req, res, next) {
  try {
    const hotel = req.org;
    const waste = wasteRepo.createWasteRecord({
      hotelId: hotel.id,
      category: req.body.category,
      description: req.body.description || '',
      quantityKg: req.body.quantityKg,
    });

    activityLogRepo.log({
      userId: req.user.id,
      actorRole: req.user.role,
      action: 'ORGANIC_WASTE_REGISTERED',
      entityType: 'organic_waste_record',
      entityId: waste.id,
      details: { category: waste.category, quantityKg: waste.quantity_kg },
      ipAddress: req.ip,
    });

    return res.status(201).json({ waste });
  } catch (err) {
    return next(err);
  }
}

function createFromDonation(req, res, next) {
  try {
    const hotel = req.org;
    const donation = donationRepo.findDonationById(req.body.donationId);
    if (!donation || donation.hotel_id !== hotel.id) {
      throw new AppError('Donation not found.', 404);
    }
    if (donation.food_type !== 'NON-EDIBLE') {
      throw new AppError('Only NON-EDIBLE entries can be registered as organic waste.', 400);
    }
    const existing = wasteRepo.findWasteByDonationId(donation.id);
    if (existing) {
      return res.json({ waste: existing });
    }

    const waste = wasteRepo.createWasteRecord({
      hotelId: hotel.id,
      donationId: donation.id,
      category: donation.category,
      description: donation.description,
      quantityKg: donation.quantity_kg,
    });

    return res.status(201).json({ waste });
  } catch (err) {
    return next(err);
  }
}

function getNearbyBioReactors(req, res) {
  const hotel = req.org;
  const list = wasteRepo.getApprovedBioReactors().map((b) => ({
    ...b,
    distance_km: geoService.haversineDistanceKm(hotel.latitude, hotel.longitude, b.latitude, b.longitude),
  }));
  list.sort((a, b) => a.distance_km - b.distance_km);
  return res.json({ items: list });
}

function scheduleCollection(req, res, next) {
  try {
    const hotel = req.org;
    const waste = wasteRepo.findWasteById(req.params.wasteId);
    if (!waste || waste.hotel_id !== hotel.id) {
      throw new AppError('Waste record not found.', 404);
    }
    if (waste.status !== 'Waste Registered') {
      throw new AppError('Waste collection is already scheduled or processed.', 400);
    }

    const reactors = wasteRepo.getApprovedBioReactors();
    const target = reactors.find((b) => b.id === req.body.bioReactorId);
    if (!target) {
      throw new AppError('Approved bio-reactor facility not found.', 404);
    }

    const distanceKm = geoService.haversineDistanceKm(
      hotel.latitude,
      hotel.longitude,
      target.latitude,
      target.longitude
    );

    const collection = wasteRepo.scheduleCollection({
      wasteRecordId: waste.id,
      bioReactorId: target.id,
      distanceKm,
      scheduledDate: req.body.scheduledDate,
      vehicleInfo: req.body.vehicleInfo,
      assignedPersonnel: req.body.assignedPersonnel,
    });

    notificationService.notifyUser({
      userId: target.user_id,
      type: 'WASTE_COLLECTION_SCHEDULED',
      title: 'New Organic Waste Collection Scheduled',
      message: `${hotel.name} scheduled ${waste.quantity_kg} kg (${waste.category}) for ${req.body.scheduledDate}.`,
      relatedEntityType: 'waste_collection_request',
      relatedEntityId: collection.id,
    });

    activityLogRepo.log({
      userId: req.user.id,
      actorRole: req.user.role,
      action: 'WASTE_COLLECTION_SCHEDULED',
      entityType: 'waste_collection_request',
      entityId: collection.id,
      ipAddress: req.ip,
    });

    return res.status(201).json({ collection });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listRecords,
  createDirectWaste,
  createFromDonation,
  getNearbyBioReactors,
  scheduleCollection,
};
