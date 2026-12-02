const scarcityRepo = require('../repositories/scarcityRepository');
const settingsRepo = require('../repositories/settingsRepository');

function getThresholds() {
  return {
    high: settingsRepo.getNumeric('scarcity_high_threshold', 100),
    medium: settingsRepo.getNumeric('scarcity_medium_threshold', 40),
  };
}

function getAggregatedScarcity(filters = {}) {
  const thresholds = getThresholds();
  const rows = scarcityRepo.getAggregatedAreas(filters);

  let areas = rows.map((row) => {
    const demandKg = Number(row.demand_kg) || 0;
    const supplyKg = Number(row.supply_kg) || 0;
    const people = Number(row.people_needing_food) || 0;
    const shortageKg = Math.max(0, Math.round((demandKg - supplyKg) * 100) / 100);
    const unmetRatio = demandKg > 0 ? shortageKg / demandKg : 0;

    const priorityScore =
      Math.round((shortageKg * 0.5 + people * 0.3 + unmetRatio * 100 * 0.2) * 100) / 100;

    let scarcityLevel = 'Sufficient';
    let markerColor = 'green';
    if (priorityScore >= thresholds.high) {
      scarcityLevel = 'High';
      markerColor = 'red';
    } else if (priorityScore >= thresholds.medium) {
      scarcityLevel = 'Medium';
      markerColor = 'orange';
    }

    return {
      ...row,
      demand_kg: Math.round(demandKg * 100) / 100,
      supply_kg: Math.round(supplyKg * 100) / 100,
      shortage_kg: shortageKg,
      priority_score: priorityScore,
      scarcity_level: scarcityLevel,
      marker_color: markerColor,
    };
  });

  if (filters.level) {
    const target = String(filters.level).toLowerCase();
    areas = areas.filter((a) => a.scarcity_level.toLowerCase() === target);
  }

  areas.sort((a, b) => b.priority_score - a.priority_score);

  return {
    areas,
    thresholds,
    formula: 'Priority Score = (Shortage kg × 0.5) + (People Needing Food × 0.3) + (Unmet Ratio × 100 × 0.2)',
  };
}

module.exports = { getThresholds, getAggregatedScarcity };
