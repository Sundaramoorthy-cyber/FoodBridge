import { apiFetch } from './api.js';
import { getSession, renderAuthNav } from './auth.js';
import { initNotifications } from './notifications.js';
import { setupMobileNav } from './ui.js';

const charts = {};

function renderChart(id, config) {
  const canvas = document.getElementById(id);
  if (!canvas || typeof window.Chart === 'undefined') return;
  if (charts[id]) charts[id].destroy();
  charts[id] = new window.Chart(canvas, config);
}

async function loadAnalytics() {
  const granularity = document.getElementById('granularity').value;
  document.getElementById('export-csv-btn').href = `/api/analytics/export/csv?granularity=${granularity}`;
  document.getElementById('export-pdf-btn').href = `/api/analytics/export/pdf?granularity=${granularity}`;

  const data = await apiFetch(`/api/analytics/overview?granularity=${granularity}`);

  renderChart('chart-donations', {
    type: 'bar',
    data: {
      labels: data.donationsTrend.map((d) => d.period),
      datasets: [
        { label: 'Edible (kg)', data: data.donationsTrend.map((d) => d.edible_kg), backgroundColor: '#2d6a4f' },
        { label: 'Non-Edible (kg)', data: data.donationsTrend.map((d) => d.non_edible_kg), backgroundColor: '#d97706' },
      ],
    },
    options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } },
  });

  renderChart('chart-distributions', {
    type: 'line',
    data: {
      labels: data.distributionsTrend.map((d) => d.period),
      datasets: [
        { label: 'People Supported', data: data.distributionsTrend.map((d) => d.people_supported), borderColor: '#1b4332', tension: 0.2 },
        { label: 'Completed Distributions', data: data.distributionsTrend.map((d) => d.completed_count), borderColor: '#40916c', tension: 0.2 },
      ],
    },
    options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } },
  });

  renderChart('chart-scarcity', {
    type: 'bar',
    data: {
      labels: data.scarcityAreas.slice(0, 8).map((a) => a.area),
      datasets: [
        { label: 'Demand (kg)', data: data.scarcityAreas.slice(0, 8).map((a) => a.demand_kg), backgroundColor: '#dc2626' },
        { label: 'Supply (kg)', data: data.scarcityAreas.slice(0, 8).map((a) => a.supply_kg), backgroundColor: '#16a34a' },
      ],
    },
    options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } },
  });

  renderChart('chart-edible-share', {
    type: 'doughnut',
    data: {
      labels: data.edibleVsNonEdible.map((x) => x.food_type),
      datasets: [
        {
          data: data.edibleVsNonEdible.map((x) => x.total_kg),
          backgroundColor: ['#2d6a4f', '#f59e0b'],
        },
      ],
    },
    options: { responsive: true, maintainAspectRatio: false },
  });

  const bioPeriods = [...new Set([...data.wasteAndBioTrend.map((x) => x.period), ...data.manureTrend.map((x) => x.period)])].sort();
  const bioMap = Object.fromEntries(data.wasteAndBioTrend.map((x) => [x.period, x.biogas_m3]));
  const manMap = Object.fromEntries(data.manureTrend.map((x) => [x.period, x.manure_kg]));

  renderChart('chart-biogas-manure', {
    type: 'bar',
    data: {
      labels: bioPeriods,
      datasets: [
        { label: 'Biogas (m³)', data: bioPeriods.map((p) => bioMap[p] || 0), backgroundColor: '#1b4332' },
        { label: 'Manure (kg)', data: bioPeriods.map((p) => manMap[p] || 0), backgroundColor: '#74c69d' },
      ],
    },
    options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } },
  });

  const perfLabels = [
    ...data.ngoPerformance.map((n) => `NGO: ${n.name}`),
    ...data.volunteerPerformance.map((v) => `Vol: ${v.full_name}`),
  ];
  const perfValues = [
    ...data.ngoPerformance.map((n) => n.completed_distributions),
    ...data.volunteerPerformance.map((v) => v.completed_deliveries_count),
  ];

  renderChart('chart-performance', {
    type: 'bar',
    data: {
      labels: perfLabels,
      datasets: [{ label: 'Completed Deliveries / Distributions', data: perfValues, backgroundColor: '#40916c' }],
    },
    options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } },
  });
}

async function init() {
  setupMobileNav();
  const session = await getSession();
  renderAuthNav(session);
  if (session) {
    initNotifications();
    if (['admin', 'municipal', 'ngo', 'bioreactor', 'hotel'].includes(session.user.role)) {
      document.getElementById('export-csv-btn').classList.remove('hidden');
      document.getElementById('export-pdf-btn').classList.remove('hidden');
    }
  }

  await loadAnalytics();
  document.getElementById('granularity').addEventListener('change', loadAnalytics);
}

init();
