const { getDb } = require('../db/connection');
const scarcityService = require('../services/scarcityService');
const impactService = require('../services/impactService');

function getPeriodExpr(col, granularity) {
  if (granularity === 'weekly') return `strftime('%Y-W%W', ${col})`;
  if (granularity === 'monthly') return `substr(${col}, 1, 7)`;
  return `substr(${col}, 1, 10)`;
}

function getOverview(granularity = 'daily') {
  const db = getDb();
  const dPeriod = getPeriodExpr('created_at', granularity);
  const rPeriod = getPeriodExpr('distributed_at', granularity);
  const wPeriod = getPeriodExpr('record_date', granularity);

  const donationsTrend = db
    .prepare(
      `SELECT ${dPeriod} AS period,
              SUM(CASE WHEN food_type = 'EDIBLE' THEN quantity_kg ELSE 0 END) AS edible_kg,
              SUM(CASE WHEN food_type = 'NON-EDIBLE' THEN quantity_kg ELSE 0 END) AS non_edible_kg
       FROM food_donations
       GROUP BY ${dPeriod}
       ORDER BY period ASC
       LIMIT 30`
    )
    .all();

  const distributionsTrend = db
    .prepare(
      `SELECT ${rPeriod} AS period,
              COUNT(*) AS completed_count,
              COALESCE(SUM(people_supported), 0) AS people_supported
       FROM food_distribution_requests
       WHERE status = 'Completed' AND distributed_at IS NOT NULL
       GROUP BY ${rPeriod}
       ORDER BY period ASC
       LIMIT 30`
    )
    .all();

  const edibleVsNonEdible = db
    .prepare(
      `SELECT food_type, COALESCE(SUM(quantity_kg), 0) AS total_kg, COUNT(*) AS entries
       FROM food_donations
       GROUP BY food_type`
    )
    .all();

  const wasteAndBioTrend = db
    .prepare(
      `SELECT ${wPeriod} AS period,
              COALESCE(SUM(biogas_m3), 0) AS biogas_m3
       FROM biogas_production_records
       GROUP BY ${wPeriod}
       ORDER BY period ASC
       LIMIT 30`
    )
    .all();

  const manureTrend = db
    .prepare(
      `SELECT ${wPeriod} AS period,
              COALESCE(SUM(manure_kg), 0) AS manure_kg
       FROM organic_manure_records
       GROUP BY ${wPeriod}
       ORDER BY period ASC
       LIMIT 30`
    )
    .all();

  const volunteerPerformance = db
    .prepare(
      `SELECT u.full_name, v.completed_deliveries_count, v.vehicle_type, v.is_demo
       FROM volunteers v
       JOIN users u ON v.user_id = u.id
       ORDER BY v.completed_deliveries_count DESC
       LIMIT 10`
    )
    .all();

  const ngoPerformance = db
    .prepare(
      `SELECT n.name,
              COUNT(CASE WHEN r.status = 'Completed' THEN 1 END) AS completed_distributions,
              COALESCE(SUM(CASE WHEN r.status = 'Completed' THEN r.people_supported ELSE 0 END), 0) AS people_supported,
              n.is_demo
       FROM ngos n
       LEFT JOIN food_distribution_requests r ON r.ngo_id = n.id
       WHERE n.approval_status = 'approved'
       GROUP BY n.id
       ORDER BY people_supported DESC
       LIMIT 10`
    )
    .all();

  const scarcity = scarcityService.getAggregatedScarcity({});
  const impact = impactService.getEnvironmentalImpact();

  return {
    granularity,
    donationsTrend,
    distributionsTrend,
    edibleVsNonEdible,
    wasteAndBioTrend,
    manureTrend,
    volunteerPerformance,
    ngoPerformance,
    scarcityAreas: scarcity.areas,
    impact,
  };
}

module.exports = { getOverview };
