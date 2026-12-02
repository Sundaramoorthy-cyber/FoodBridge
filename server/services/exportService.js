const PDFDocument = require('pdfkit');

function escapeCsvCell(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function generateAnalyticsCsv(overview) {
  const lines = [];
  lines.push('Section,Label,Metric 1,Metric 2,Metric 3');

  const rec = overview.impact.recorded;
  lines.push(`Impact Summary,Edible Food Redistributed,${rec.edibleKgRedistributed} kg,,`);
  lines.push(`Impact Summary,Organic Waste Processed,${rec.wasteKgProcessed} kg,,`);
  lines.push(`Impact Summary,Biogas Produced,${rec.biogasM3Produced} m3,,`);
  lines.push(`Impact Summary,Manure Produced,${rec.manureKgProduced} kg,,`);

  overview.scarcityAreas.forEach((a) => {
    lines.push(
      [
        'Area Scarcity',
        `${a.area} (${a.city})`,
        `Demand: ${a.demand_kg} kg`,
        `Supply: ${a.supply_kg} kg`,
        `Score: ${a.priority_score} (${a.scarcity_level})`,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  });

  overview.ngoPerformance.forEach((n) => {
    lines.push(
      [
        'NGO Performance',
        n.name,
        `Distributions: ${n.completed_distributions}`,
        `People Supported: ${n.people_supported}`,
        '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  });

  overview.volunteerPerformance.forEach((v) => {
    lines.push(
      [
        'Volunteer Performance',
        v.full_name,
        `Completed Deliveries: ${v.completed_deliveries_count}`,
        `Vehicle: ${v.vehicle_type}`,
        '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  });

  return lines.join('\r\n');
}

function streamAnalyticsPdf(res, overview) {
  const doc = new PDFDocument({ margin: 45 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="foodbridge-analytics-report.pdf"');
  doc.pipe(res);

  doc.fontSize(20).fillColor('#1B4332').text('FoodBridge — Sustainability & Operations Report');
  doc.fontSize(10).fillColor('#555555').text(`Generated: ${new Date().toISOString()} | Granularity: ${overview.granularity}`);
  doc.moveDown();

  const rec = overview.impact.recorded;
  const est = overview.impact.estimatedImpact;

  doc.fontSize(14).fillColor('#1B4332').text('1. Recorded Totals');
  doc.fontSize(11).fillColor('#222222')
    .text(`- Edible Food Redistributed: ${rec.edibleKgRedistributed} kg`)
    .text(`- Organic Waste Processed: ${rec.wasteKgProcessed} kg`)
    .text(`- Biogas Produced: ${rec.biogasM3Produced} m3`)
    .text(`- Organic Manure Produced: ${rec.manureKgProduced} kg`);
  doc.moveDown();

  doc.fontSize(14).fillColor('#1B4332').text('2. Estimated Environmental Impact (Assumptions Applied)');
  doc.fontSize(11).fillColor('#222222')
    .text(`- CO2e Avoided: ${est.co2eAvoidedKg} kg`)
    .text(`- Methane Prevented: ${est.methanePreventedKg} kg`)
    .text(`- Clean Energy Equivalent: ${est.cleanEnergyKwh} kWh`)
    .text(`- Synthetic Fertilizer Offset: ${est.fertilizerOffsetKg} kg`);
  doc.moveDown();

  doc.fontSize(14).fillColor('#1B4332').text('3. Area Scarcity Summary');
  if (!overview.scarcityAreas.length) {
    doc.fontSize(10).text('No scarcity reports recorded.');
  } else {
    overview.scarcityAreas.slice(0, 15).forEach((a) => {
      doc
        .fontSize(10)
        .text(
          `${a.area} (${a.city}) — Demand: ${a.demand_kg} kg | Supply: ${a.supply_kg} kg | Shortage: ${a.shortage_kg} kg | Score: ${a.priority_score} [${a.scarcity_level}]`
        );
    });
  }
  doc.moveDown();

  doc.fontSize(14).fillColor('#1B4332').text('4. Impact Assumptions');
  overview.impact.assumptions.forEach((a) => {
    doc.fontSize(9).fillColor('#444444').text(`• ${a.metric}: ${a.factor} (${a.basis})`);
  });

  doc.end();
}

module.exports = { generateAnalyticsCsv, streamAnalyticsPdf };
