const express = require('express');
const { getDb } = require('../db/connection');

const router = express.Router();

router.get('/impact-stats', (req, res) => {
  const db = getDb();

  const edibleRow = db
    .prepare(
      `SELECT
         COALESCE(SUM(fd.quantity_kg), 0) AS total_edible_kg,
         COALESCE(SUM(fd.estimated_meals), 0) AS total_meals,
         COALESCE(SUM(fdr.people_supported), 0) AS total_people_supported,
         COUNT(fdr.id) AS completed_distributions
       FROM food_distribution_requests fdr
       JOIN food_donations fd ON fdr.donation_id = fd.id
       WHERE fdr.status = 'Completed'`
    )
    .get();

  const wasteRow = db
    .prepare(
      `SELECT COALESCE(SUM(input_waste_kg), 0) AS total_waste_processed_kg
       FROM bio_reactor_processing_batches
       WHERE status = 'Processing Completed'`
    )
    .get();

  const biogasRow = db
    .prepare('SELECT COALESCE(SUM(biogas_m3), 0) AS total_biogas_m3 FROM biogas_production_records')
    .get();

  const manureRow = db
    .prepare('SELECT COALESCE(SUM(manure_kg), 0) AS total_manure_kg FROM organic_manure_records')
    .get();

  const orgCounts = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM hotels WHERE approval_status = 'approved') AS hotels,
         (SELECT COUNT(*) FROM ngos WHERE approval_status = 'approved') AS ngos,
         (SELECT COUNT(*) FROM volunteers) AS volunteers,
         (SELECT COUNT(*) FROM bio_reactor_facilities WHERE approval_status = 'approved') AS bioreactors`
    )
    .get();

  const demoCount = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM food_donations WHERE is_demo = 1) +
         (SELECT COUNT(*) FROM food_scarcity_reports WHERE is_demo = 1) +
         (SELECT COUNT(*) FROM organic_waste_records WHERE is_demo = 1) AS demo_records`
    )
    .get();

  return res.json({
    edibleKgRedistributed: Number(edibleRow.total_edible_kg) || 0,
    mealsServed: Number(edibleRow.total_meals) || 0,
    peopleSupported: Number(edibleRow.total_people_supported) || 0,
    completedDistributions: Number(edibleRow.completed_distributions) || 0,
    wasteProcessedKg: Number(wasteRow.total_waste_processed_kg) || 0,
    biogasProducedM3: Number(biogasRow.total_biogas_m3) || 0,
    manureProducedKg: Number(manureRow.total_manure_kg) || 0,
    partners: orgCounts,
    hasDemoData: (demoCount.demo_records || 0) > 0,
  });
});

router.get('/recent-impact', (req, res) => {
  const db = getDb();
  const recentDistributions = db
    .prepare(
      `SELECT fd.category, fd.quantity_kg, fd.estimated_meals, fdr.people_supported,
              fdr.distributed_at, h.name AS hotel_name, n.name AS ngo_name, n.city, fdr.is_demo
       FROM food_distribution_requests fdr
       JOIN food_donations fd ON fdr.donation_id = fd.id
       JOIN hotels h ON fd.hotel_id = h.id
       JOIN ngos n ON fdr.ngo_id = n.id
       WHERE fdr.status = 'Completed'
       ORDER BY fdr.distributed_at DESC
       LIMIT 5`
    )
    .all();

  const recentBatches = db
    .prepare(
      `SELECT p.batch_code, p.input_waste_kg, p.completed_at, b.name AS bio_reactor_name, b.city, p.is_demo
       FROM bio_reactor_processing_batches p
       JOIN bio_reactor_facilities b ON p.bio_reactor_id = b.id
       WHERE p.status = 'Processing Completed'
       ORDER BY p.completed_at DESC
       LIMIT 5`
    )
    .all();

  return res.json({ recentDistributions, recentBatches });
});

module.exports = router;
