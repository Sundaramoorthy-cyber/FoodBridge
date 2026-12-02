const { getDb } = require('../db/connection');

const IMPACT_ASSUMPTIONS = [
  {
    metric: 'CO₂e Avoided from Landfill',
    factor: '2.5 kg CO₂e per kg of food/organic waste diverted',
    basis: 'Standard food-waste landfill methane & decomposition emission factor (EPA WARM / FAO reference).',
  },
  {
    metric: 'Methane (CH₄) Prevented',
    factor: '0.06 kg CH₄ per kg of organic waste processed in bio-reactor',
    basis: 'Controlled anaerobic digestion captures methane instead of open landfill release.',
  },
  {
    metric: 'Clean Energy Equivalent',
    factor: '6.0 kWh per m³ of recorded biogas',
    basis: 'Average energy content of ~60% methane biogas.',
  },
  {
    metric: 'Synthetic Fertilizer Offset',
    factor: '0.4 kg synthetic fertilizer offset per kg of recorded organic manure',
    basis: 'Nutrient substitution ratio for municipal parks and urban landscaping.',
  },
];

function getEnvironmentalImpact() {
  const db = getDb();

  const edibleKg = db
    .prepare(
      `SELECT COALESCE(SUM(fd.quantity_kg), 0) AS kg
       FROM food_distribution_requests fdr
       JOIN food_donations fd ON fdr.donation_id = fd.id
       WHERE fdr.status = 'Completed'`
    )
    .get().kg;

  const wasteKg = db
    .prepare(
      `SELECT COALESCE(SUM(input_waste_kg), 0) AS kg
       FROM bio_reactor_processing_batches
       WHERE status = 'Processing Completed'`
    )
    .get().kg;

  const biogasM3 = db
    .prepare('SELECT COALESCE(SUM(biogas_m3), 0) AS m3 FROM biogas_production_records')
    .get().m3;

  const manureKg = db
    .prepare('SELECT COALESCE(SUM(manure_kg), 0) AS kg FROM organic_manure_records')
    .get().kg;

  const totalDivertedKg = Number(edibleKg) + Number(wasteKg);

  return {
    recorded: {
      edibleKgRedistributed: Math.round(Number(edibleKg) * 100) / 100,
      wasteKgProcessed: Math.round(Number(wasteKg) * 100) / 100,
      totalDivertedKg: Math.round(totalDivertedKg * 100) / 100,
      biogasM3Produced: Math.round(Number(biogasM3) * 100) / 100,
      manureKgProduced: Math.round(Number(manureKg) * 100) / 100,
    },
    estimatedImpact: {
      co2eAvoidedKg: Math.round(totalDivertedKg * 2.5 * 100) / 100,
      methanePreventedKg: Math.round(Number(wasteKg) * 0.06 * 100) / 100,
      cleanEnergyKwh: Math.round(Number(biogasM3) * 6.0 * 100) / 100,
      fertilizerOffsetKg: Math.round(Number(manureKg) * 0.4 * 100) / 100,
    },
    assumptions: IMPACT_ASSUMPTIONS,
  };
}

module.exports = { getEnvironmentalImpact, IMPACT_ASSUMPTIONS };
