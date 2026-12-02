-- FoodBridge Initial Schema (18 tables)
-- All tables use UUID TEXT primary keys, created_at/updated_at timestamps,
-- strict CHECK constraints, foreign keys, and indexes on FKs/statuses/coords/dates.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('admin', 'hotel', 'ngo', 'volunteer', 'municipal', 'bioreactor')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  reset_token TEXT,
  reset_token_expires_at TEXT,
  last_login_at TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hotels (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  district TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  contact_phone TEXT NOT NULL,
  contact_email TEXT NOT NULL DEFAULT '',
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  approved_at TEXT,
  rejection_reason TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ngos (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  registration_number TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL,
  district TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  contact_phone TEXT NOT NULL,
  contact_email TEXT NOT NULL DEFAULT '',
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  service_capacity_kg REAL NOT NULL DEFAULT 0 CHECK (service_capacity_kg >= 0),
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  approved_at TEXT,
  rejection_reason TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS volunteers (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  preferred_areas TEXT NOT NULL DEFAULT '',
  vehicle_type TEXT NOT NULL DEFAULT 'Two-Wheeler',
  is_available INTEGER NOT NULL DEFAULT 1 CHECK (is_available IN (0, 1)),
  latitude REAL,
  longitude REAL,
  completed_deliveries_count INTEGER NOT NULL DEFAULT 0 CHECK (completed_deliveries_count >= 0),
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS municipal_authorities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'Solid Waste & Food Security',
  district TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  contact_phone TEXT NOT NULL,
  contact_email TEXT NOT NULL DEFAULT '',
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  approved_at TEXT,
  rejection_reason TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bio_reactor_facilities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  district TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  contact_phone TEXT NOT NULL,
  contact_email TEXT NOT NULL DEFAULT '',
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  capacity_kg_per_day REAL NOT NULL DEFAULT 500 CHECK (capacity_kg_per_day >= 0),
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  approved_at TEXT,
  rejection_reason TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS food_donations (
  id TEXT PRIMARY KEY,
  hotel_id TEXT NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  food_type TEXT NOT NULL CHECK (food_type IN ('EDIBLE', 'NON-EDIBLE')),
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  quantity_kg REAL NOT NULL CHECK (quantity_kg > 0),
  estimated_meals INTEGER NOT NULL DEFAULT 0 CHECK (estimated_meals >= 0),
  preparation_time TEXT NOT NULL,
  collection_deadline TEXT NOT NULL,
  storage_conditions TEXT NOT NULL,
  transport_conditions TEXT NOT NULL,
  untouched_declaration INTEGER NOT NULL DEFAULT 0 CHECK (untouched_declaration IN (0, 1)),
  image_path TEXT,
  status TEXT NOT NULL DEFAULT 'Available' CHECK (
    status IN ('Available', 'Requested', 'Accepted', 'In Transit', 'Distributed', 'Waste Registered', 'Completed', 'Expired')
  ),
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS food_distribution_requests (
  id TEXT PRIMARY KEY,
  donation_id TEXT NOT NULL REFERENCES food_donations(id) ON DELETE CASCADE,
  ngo_id TEXT NOT NULL REFERENCES ngos(id) ON DELETE CASCADE,
  distance_km REAL NOT NULL DEFAULT 0 CHECK (distance_km >= 0),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (
    status IN ('Pending', 'Accepted', 'Rejected', 'Volunteer Assigned', 'Completed', 'Cancelled')
  ),
  people_supported INTEGER NOT NULL DEFAULT 0 CHECK (people_supported >= 0),
  distribution_notes TEXT NOT NULL DEFAULT '',
  responded_at TEXT,
  distributed_at TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (donation_id, ngo_id)
);

CREATE TABLE IF NOT EXISTS volunteer_assignments (
  id TEXT PRIMARY KEY,
  distribution_request_id TEXT NOT NULL REFERENCES food_distribution_requests(id) ON DELETE CASCADE,
  volunteer_id TEXT NOT NULL REFERENCES volunteers(id) ON DELETE CASCADE,
  assigned_by_ngo_id TEXT NOT NULL REFERENCES ngos(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (
    status IN ('Pending', 'Accepted', 'Picked Up', 'In Transit', 'Delivered', 'Completed', 'Rejected')
  ),
  pickup_image_path TEXT,
  delivery_notes TEXT NOT NULL DEFAULT '',
  accepted_at TEXT,
  picked_up_at TEXT,
  in_transit_at TEXT,
  delivered_at TEXT,
  completed_at TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS food_scarcity_reports (
  id TEXT PRIMARY KEY,
  reported_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reporter_role TEXT NOT NULL CHECK (reporter_role IN ('admin', 'hotel', 'ngo', 'volunteer', 'municipal', 'bioreactor', 'community')),
  area TEXT NOT NULL,
  district TEXT NOT NULL,
  city TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  people_needing_food INTEGER NOT NULL CHECK (people_needing_food > 0),
  demand_kg REAL NOT NULL CHECK (demand_kg > 0),
  report_date TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS organic_waste_records (
  id TEXT PRIMARY KEY,
  hotel_id TEXT NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  donation_id TEXT REFERENCES food_donations(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  quantity_kg REAL NOT NULL CHECK (quantity_kg > 0),
  status TEXT NOT NULL DEFAULT 'Waste Registered' CHECK (
    status IN ('Waste Registered', 'Collection Scheduled', 'Waste Collected', 'Received at Bio-Reactor', 'Processing', 'Processing Completed')
  ),
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS waste_collection_requests (
  id TEXT PRIMARY KEY,
  waste_record_id TEXT NOT NULL UNIQUE REFERENCES organic_waste_records(id) ON DELETE CASCADE,
  bio_reactor_id TEXT NOT NULL REFERENCES bio_reactor_facilities(id) ON DELETE CASCADE,
  distance_km REAL NOT NULL DEFAULT 0 CHECK (distance_km >= 0),
  scheduled_date TEXT NOT NULL,
  vehicle_info TEXT NOT NULL DEFAULT '',
  assigned_personnel TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Collection Scheduled' CHECK (
    status IN ('Waste Registered', 'Collection Scheduled', 'Waste Collected', 'Received at Bio-Reactor', 'Processing', 'Processing Completed')
  ),
  collected_at TEXT,
  received_at TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bio_reactor_processing_batches (
  id TEXT PRIMARY KEY,
  bio_reactor_id TEXT NOT NULL REFERENCES bio_reactor_facilities(id) ON DELETE CASCADE,
  waste_collection_id TEXT NOT NULL UNIQUE REFERENCES waste_collection_requests(id) ON DELETE CASCADE,
  batch_code TEXT NOT NULL UNIQUE,
  input_waste_kg REAL NOT NULL CHECK (input_waste_kg > 0),
  status TEXT NOT NULL DEFAULT 'Processing' CHECK (status IN ('Processing', 'Processing Completed')),
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  notes TEXT NOT NULL DEFAULT '',
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS biogas_production_records (
  id TEXT PRIMARY KEY,
  bio_reactor_id TEXT NOT NULL REFERENCES bio_reactor_facilities(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL REFERENCES bio_reactor_processing_batches(id) ON DELETE CASCADE,
  record_date TEXT NOT NULL,
  biogas_m3 REAL NOT NULL CHECK (biogas_m3 >= 0),
  storage_m3 REAL NOT NULL DEFAULT 0 CHECK (storage_m3 >= 0),
  utilization_m3 REAL NOT NULL DEFAULT 0 CHECK (utilization_m3 >= 0),
  utilization_notes TEXT NOT NULL DEFAULT '',
  recorded_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS organic_manure_records (
  id TEXT PRIMARY KEY,
  bio_reactor_id TEXT NOT NULL REFERENCES bio_reactor_facilities(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL REFERENCES bio_reactor_processing_batches(id) ON DELETE CASCADE,
  record_date TEXT NOT NULL,
  manure_kg REAL NOT NULL CHECK (manure_kg >= 0),
  stock_kg REAL NOT NULL DEFAULT 0 CHECK (stock_kg >= 0),
  distributed_kg REAL NOT NULL DEFAULT 0 CHECK (distributed_kg >= 0),
  recipient_type TEXT NOT NULL DEFAULT '',
  recipient_notes TEXT NOT NULL DEFAULT '',
  requested_by_municipal_id TEXT REFERENCES municipal_authorities(id) ON DELETE SET NULL,
  municipal_request_status TEXT NOT NULL DEFAULT 'None' CHECK (
    municipal_request_status IN ('None', 'Requested', 'Approved', 'Delivered')
  ),
  recorded_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  related_entity_type TEXT NOT NULL DEFAULT '',
  related_entity_id TEXT NOT NULL DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL DEFAULT 'system',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL DEFAULT '',
  entity_id TEXT NOT NULL DEFAULT '',
  details_json TEXT NOT NULL DEFAULT '{}',
  ip_address TEXT NOT NULL DEFAULT '',
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  value TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Indexes on foreign keys, status columns, coordinates, and date columns
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_is_active ON users(is_active);
CREATE INDEX IF NOT EXISTS idx_hotels_approval ON hotels(approval_status);
CREATE INDEX IF NOT EXISTS idx_hotels_coords ON hotels(latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_ngos_approval ON ngos(approval_status);
CREATE INDEX IF NOT EXISTS idx_ngos_coords ON ngos(latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_volunteers_available ON volunteers(is_available);
CREATE INDEX IF NOT EXISTS idx_municipal_approval ON municipal_authorities(approval_status);
CREATE INDEX IF NOT EXISTS idx_bioreactors_approval ON bio_reactor_facilities(approval_status);
CREATE INDEX IF NOT EXISTS idx_bioreactors_coords ON bio_reactor_facilities(latitude, longitude);

CREATE INDEX IF NOT EXISTS idx_donations_hotel ON food_donations(hotel_id);
CREATE INDEX IF NOT EXISTS idx_donations_status ON food_donations(status);
CREATE INDEX IF NOT EXISTS idx_donations_type ON food_donations(food_type);
CREATE INDEX IF NOT EXISTS idx_donations_deadline ON food_donations(collection_deadline);
CREATE INDEX IF NOT EXISTS idx_donations_created ON food_donations(created_at);

CREATE INDEX IF NOT EXISTS idx_dist_req_donation ON food_distribution_requests(donation_id);
CREATE INDEX IF NOT EXISTS idx_dist_req_ngo ON food_distribution_requests(ngo_id);
CREATE INDEX IF NOT EXISTS idx_dist_req_status ON food_distribution_requests(status);

CREATE INDEX IF NOT EXISTS idx_vol_assign_req ON volunteer_assignments(distribution_request_id);
CREATE INDEX IF NOT EXISTS idx_vol_assign_vol ON volunteer_assignments(volunteer_id);
CREATE INDEX IF NOT EXISTS idx_vol_assign_status ON volunteer_assignments(status);

CREATE INDEX IF NOT EXISTS idx_scarcity_location ON food_scarcity_reports(district, city, area);
CREATE INDEX IF NOT EXISTS idx_scarcity_date ON food_scarcity_reports(report_date);
CREATE INDEX IF NOT EXISTS idx_scarcity_coords ON food_scarcity_reports(latitude, longitude);

CREATE INDEX IF NOT EXISTS idx_waste_hotel ON organic_waste_records(hotel_id);
CREATE INDEX IF NOT EXISTS idx_waste_status ON organic_waste_records(status);
CREATE INDEX IF NOT EXISTS idx_waste_req_bioreactor ON waste_collection_requests(bio_reactor_id);
CREATE INDEX IF NOT EXISTS idx_waste_req_status ON waste_collection_requests(status);
CREATE INDEX IF NOT EXISTS idx_waste_req_date ON waste_collection_requests(scheduled_date);

CREATE INDEX IF NOT EXISTS idx_batches_bioreactor ON bio_reactor_processing_batches(bio_reactor_id);
CREATE INDEX IF NOT EXISTS idx_batches_status ON bio_reactor_processing_batches(status);
CREATE INDEX IF NOT EXISTS idx_biogas_bioreactor_date ON biogas_production_records(bio_reactor_id, record_date);
CREATE INDEX IF NOT EXISTS idx_manure_bioreactor_date ON organic_manure_records(bio_reactor_id, record_date);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_activity_logs_user ON activity_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs(created_at);

-- Default system settings for Scarcity Thresholds
INSERT OR IGNORE INTO settings (id, key, value, description) VALUES
  ('setting-scarcity-high', 'scarcity_high_threshold', '100', 'Priority score threshold for High Scarcity (Red marker)'),
  ('setting-scarcity-medium', 'scarcity_medium_threshold', '40', 'Priority score threshold for Medium Scarcity (Orange marker)');
