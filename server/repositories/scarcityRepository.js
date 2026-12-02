const crypto = require('crypto');
const { getDb } = require('../db/connection');

const ALLOWED_SORT = ['report_date', 'created_at', 'demand_kg', 'people_needing_food', 'area'];

function createReport({
  reportedByUserId = null,
  reporterRole = 'community',
  area,
  district,
  city,
  latitude,
  longitude,
  peopleNeedingFood,
  demandKg,
  reportDate,
  notes = '',
  isDemo = 0,
}) {
  const id = crypto.randomUUID();
  getDb()
    .prepare(
      `INSERT INTO food_scarcity_reports (
         id, reported_by_user_id, reporter_role, area, district, city,
         latitude, longitude, people_needing_food, demand_kg, report_date, notes, is_demo
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      reportedByUserId,
      reporterRole,
      area,
      district,
      city,
      Number(latitude),
      Number(longitude),
      parseInt(peopleNeedingFood, 10),
      Number(demandKg),
      reportDate,
      notes,
      isDemo ? 1 : 0
    );
  return getDb().prepare('SELECT * FROM food_scarcity_reports WHERE id = ?').get(id);
}

function listReports({ limit, offset, sortBy, sortDir, search, district, city, area, date }) {
  const db = getDb();
  const safeSort = ALLOWED_SORT.includes(sortBy) ? sortBy : 'report_date';
  const safeDir = sortDir === 'ASC' ? 'ASC' : 'DESC';

  const conds = [];
  const params = [];

  if (search) {
    conds.push('(area LIKE ? OR district LIKE ? OR city LIKE ? OR notes LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (district) {
    conds.push('lower(district) = lower(?)');
    params.push(district);
  }
  if (city) {
    conds.push('lower(city) = lower(?)');
    params.push(city);
  }
  if (area) {
    conds.push('lower(area) LIKE lower(?)');
    params.push(`%${area}%`);
  }
  if (date) {
    conds.push('report_date = ?');
    params.push(date);
  }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const items = db
    .prepare(
      `SELECT * FROM food_scarcity_reports ${where} ORDER BY ${safeSort} ${safeDir} LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  const total = db
    .prepare(`SELECT COUNT(*) AS total FROM food_scarcity_reports ${where}`)
    .get(...params).total;

  return { items, total };
}

function getAggregatedAreas({ district, city, area, date }) {
  const db = getDb();
  const conds = [];
  const params = [];

  if (district) {
    conds.push('lower(r.district) LIKE lower(?)');
    params.push(`%${district}%`);
  }
  if (city) {
    conds.push('lower(r.city) LIKE lower(?)');
    params.push(`%${city}%`);
  }
  if (area) {
    conds.push('lower(r.area) LIKE lower(?)');
    params.push(`%${area}%`);
  }
  if (date) {
    conds.push('r.report_date = ?');
    params.push(date);
  }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

  return db
    .prepare(
      `SELECT
         r.area,
         r.district,
         r.city,
         AVG(r.latitude) AS latitude,
         AVG(r.longitude) AS longitude,
         SUM(r.people_needing_food) AS people_needing_food,
         SUM(r.demand_kg) AS demand_kg,
         MAX(r.is_demo) AS has_demo,
         MAX(r.report_date) AS latest_report_date,
         COUNT(r.id) AS report_count,
         COALESCE((
           SELECT SUM(fd.quantity_kg)
           FROM food_distribution_requests fdr
           JOIN food_donations fd ON fdr.donation_id = fd.id
           JOIN ngos n ON fdr.ngo_id = n.id
           WHERE fdr.status = 'Completed'
             AND lower(n.city) = lower(r.city)
             AND (lower(n.address) LIKE '%' || lower(r.area) || '%' OR lower(n.district) = lower(r.district))
         ), 0) AS supply_kg,
         (
           SELECT COUNT(*)
           FROM ngos n
           WHERE n.approval_status = 'approved'
             AND lower(n.city) = lower(r.city)
         ) AS active_ngos,
         (
           SELECT COUNT(*)
           FROM volunteers v
           JOIN users u ON v.user_id = u.id
           WHERE u.is_active = 1 AND v.is_available = 1
             AND (lower(v.preferred_areas) LIKE '%' || lower(r.area) || '%' OR v.preferred_areas = '')
         ) AS active_volunteers
       FROM food_scarcity_reports r
       ${where}
       GROUP BY r.area, r.district, r.city`
    )
    .all(...params);
}

module.exports = { createReport, listReports, getAggregatedAreas };
