const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { getDb, closeDb } = require('../db/connection');
const { runMigrations } = require('../db/migrate');

async function seed() {
  runMigrations();
  const db = getDb();

  const existing = db.prepare("SELECT id FROM users WHERE email = 'admin@foodbridge.demo'").get();
  if (existing) {
    console.log('[seed] Demo data already present. Skipping.');
    closeDb();
    return;
  }

  const passwordHash = await bcrypt.hash('DemoPass123!', 10);
  const today = new Date().toISOString().slice(0, 10);
  const futureDeadline = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
  const prepTime = new Date(Date.now() - 3600 * 1000).toISOString();

  const adminId = crypto.randomUUID();
  const hotelUserId = crypto.randomUUID();
  const ngoUserId = crypto.randomUUID();
  const volUserId = crypto.randomUUID();
  const munUserId = crypto.randomUUID();
  const bioUserId = crypto.randomUUID();

  const hotelId = crypto.randomUUID();
  const ngoId = crypto.randomUUID();
  const volId = crypto.randomUUID();
  const munId = crypto.randomUUID();
  const bioId = crypto.randomUUID();

  const tx = db.transaction(() => {
    const insertUser = db.prepare(
      `INSERT INTO users (id, email, password_hash, full_name, phone, role, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    );
    insertUser.run(adminId, 'admin@foodbridge.demo', passwordHash, 'System Admin (Demo)', '9000000001', 'admin');
    insertUser.run(hotelUserId, 'hotel@foodbridge.demo', passwordHash, 'Asha Rao (Demo Hotel)', '9000000002', 'hotel');
    insertUser.run(ngoUserId, 'ngo@foodbridge.demo', passwordHash, 'Vikram Nair (Demo NGO)', '9000000003', 'ngo');
    insertUser.run(volUserId, 'volunteer@foodbridge.demo', passwordHash, 'Kiran Das (Demo Volunteer)', '9000000004', 'volunteer');
    insertUser.run(munUserId, 'municipal@foodbridge.demo', passwordHash, 'Meera Iyer (Demo Municipal)', '9000000005', 'municipal');
    insertUser.run(bioUserId, 'bioreactor@foodbridge.demo', passwordHash, 'Suresh Patil (Demo Bio-Reactor)', '9000000006', 'bioreactor');

    db.prepare(
      `INSERT INTO hotels (id, user_id, name, address, district, city, contact_phone, contact_email, latitude, longitude, approval_status, approved_by, approved_at, is_demo)
       VALUES (?, ?, 'GreenLeaf Grand Hotel', '100 Feet Road, Indiranagar', 'Bengaluru Urban', 'Bengaluru', '9000000002', 'hotel@foodbridge.demo', 12.9784, 77.6408, 'approved', ?, datetime('now'), 1)`
    ).run(hotelId, hotelUserId, adminId);

    db.prepare(
      `INSERT INTO ngos (id, user_id, name, registration_number, address, district, city, contact_phone, contact_email, latitude, longitude, service_capacity_kg, approval_status, approved_by, approved_at, is_demo)
       VALUES (?, ?, 'HopePlate Foundation', 'NGO-KA-2026-01', '4th Block, Koramangala', 'Bengaluru Urban', 'Bengaluru', '9000000003', 'ngo@foodbridge.demo', 12.9352, 77.6245, 500, 'approved', ?, datetime('now'), 1)`
    ).run(ngoId, ngoUserId, adminId);

    db.prepare(
      `INSERT INTO volunteers (id, user_id, preferred_areas, vehicle_type, is_available, latitude, longitude, completed_deliveries_count, is_demo)
       VALUES (?, ?, 'Indiranagar, Koramangala', 'Electric Van', 1, 12.9611, 77.6387, 1, 1)`
    ).run(volId, volUserId);

    db.prepare(
      `INSERT INTO municipal_authorities (id, user_id, name, department, district, city, contact_phone, contact_email, approval_status, approved_by, approved_at, is_demo)
       VALUES (?, ?, 'BBMP Sustainability Cell', 'Solid Waste & Food Security', 'Bengaluru Urban', 'Bengaluru', '9000000005', 'municipal@foodbridge.demo', 'approved', ?, datetime('now'), 1)`
    ).run(munId, munUserId, adminId);

    db.prepare(
      `INSERT INTO bio_reactor_facilities (id, user_id, name, address, district, city, contact_phone, contact_email, latitude, longitude, capacity_kg_per_day, approval_status, approved_by, approved_at, is_demo)
       VALUES (?, ?, 'EcoGas Bio-Reactor Plant', 'Peenya Industrial Area', 'Bengaluru Urban', 'Bengaluru', '9000000006', 'bioreactor@foodbridge.demo', 13.0285, 77.5197, 2000, 'approved', ?, datetime('now'), 1)`
    ).run(bioId, bioUserId, adminId);

    // Completed Edible Donation + Distribution + Volunteer Assignment
    const don1Id = crypto.randomUUID();
    const req1Id = crypto.randomUUID();
    const assign1Id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO food_donations (id, hotel_id, food_type, category, description, quantity_kg, estimated_meals, preparation_time, collection_deadline, storage_conditions, transport_conditions, untouched_declaration, status, is_demo)
       VALUES (?, ?, 'EDIBLE', 'Cooked Rice & Dal', 'Freshly prepared banquet surplus', 45.0, 120, ?, ?, 'Hot insulated cambros 65C', 'Covered food-grade van', 1, 'Completed', 1)`
    ).run(don1Id, hotelId, prepTime, futureDeadline);

    db.prepare(
      `INSERT INTO food_distribution_requests (id, donation_id, ngo_id, distance_km, status, people_supported, distribution_notes, responded_at, distributed_at, is_demo)
       VALUES (?, ?, ?, 5.12, 'Completed', 120, 'Distributed at Koramangala community shelter', datetime('now'), datetime('now'), 1)`
    ).run(req1Id, don1Id, ngoId);

    db.prepare(
      `INSERT INTO volunteer_assignments (id, distribution_request_id, volunteer_id, assigned_by_ngo_id, status, delivery_notes, accepted_at, picked_up_at, in_transit_at, delivered_at, completed_at, is_demo)
       VALUES (?, ?, ?, ?, 'Completed', 'Delivered intact in sealed containers', datetime('now'), datetime('now'), datetime('now'), datetime('now'), datetime('now'), 1)`
    ).run(assign1Id, req1Id, volId, ngoId);

    // Scarcity Reports (High & Medium)
    const insertScarcity = db.prepare(
      `INSERT INTO food_scarcity_reports (id, reported_by_user_id, reporter_role, area, district, city, latitude, longitude, people_needing_food, demand_kg, report_date, notes, is_demo)
       VALUES (?, ?, ?, ?, 'Bengaluru Urban', 'Bengaluru', ?, ?, ?, ?, ?, ?, 1)`
    );
    insertScarcity.run(crypto.randomUUID(), ngoUserId, 'ngo', 'KR Market', 12.9634, 77.5772, 240, 110, today, 'High evening demand near transit hub');
    insertScarcity.run(crypto.randomUUID(), munUserId, 'municipal', 'Koramangala', 12.9352, 77.6245, 90, 65, today, 'Shelter meal requirement');

    // Organic Waste -> Bio-Reactor Batch -> Biogas & Manure
    const wasteId = crypto.randomUUID();
    const wasteReqId = crypto.randomUUID();
    const batchId = crypto.randomUUID();
    db.prepare(
      `INSERT INTO organic_waste_records (id, hotel_id, category, description, quantity_kg, status, is_demo)
       VALUES (?, ?, 'Vegetable Trimmings', 'Kitchen prep peels and trimmings', 80.0, 'Processing Completed', 1)`
    ).run(wasteId, hotelId);

    db.prepare(
      `INSERT INTO waste_collection_requests (id, waste_record_id, bio_reactor_id, distance_km, scheduled_date, vehicle_info, assigned_personnel, status, collected_at, received_at, is_demo)
       VALUES (?, ?, ?, 14.2, ?, 'KA-01-BIO-901', 'Ramesh Kumar', 'Processing Completed', datetime('now'), datetime('now'), 1)`
    ).run(wasteReqId, wasteId, bioId, today);

    db.prepare(
      `INSERT INTO bio_reactor_processing_batches (id, bio_reactor_id, waste_collection_id, batch_code, input_waste_kg, status, completed_at, notes, is_demo)
       VALUES (?, ?, ?, 'BR-DEMO-001', 80.0, 'Processing Completed', datetime('now'), 'Anaerobic digestion completed', 1)`
    ).run(batchId, bioId, wasteReqId);

    db.prepare(
      `INSERT INTO biogas_production_records (id, bio_reactor_id, batch_id, record_date, biogas_m3, storage_m3, utilization_m3, utilization_notes, recorded_by_user_id, is_demo)
       VALUES (?, ?, ?, ?, 12.5, 4.0, 8.5, 'Community kitchen burner supply', ?, 1)`
    ).run(crypto.randomUUID(), bioId, batchId, today, bioUserId);

    db.prepare(
      `INSERT INTO organic_manure_records (id, bio_reactor_id, batch_id, record_date, manure_kg, stock_kg, distributed_kg, recipient_type, recipient_notes, recorded_by_user_id, is_demo)
       VALUES (?, ?, ?, ?, 28.0, 18.0, 10.0, 'Municipal Parks', 'Cubbon Park nursery allocation', ?, 1)`
    ).run(crypto.randomUUID(), bioId, batchId, today, bioUserId);
  });

  tx();
  console.log('[seed] Demo data seeded successfully (all rows marked is_demo = 1).');
  closeDb();
}

seed().catch((err) => {
  console.error('[seed] Failed:', err);
  process.exit(1);
});
