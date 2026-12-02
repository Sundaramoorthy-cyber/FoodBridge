import { apiFetch } from './api.js';
import { getSession, renderAuthNav } from './auth.js';
import { initNotifications } from './notifications.js';
import { demoBadge, escapeHtml, setupMobileNav, showToast, statusBadge } from './ui.js';

let map = null;
let markerLayer = null;
let chartInstance = null;

function initMap() {
  if (typeof window.L === 'undefined') return;
  map = window.L.map('scarcity-map').setView([12.9716, 77.5946], 11);
  window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(map);
  markerLayer = window.L.layerGroup().addTo(map);
}

function renderMapMarkers(areas) {
  if (!map || !markerLayer) return;
  markerLayer.clearLayers();
  const bounds = [];

  areas.forEach((a) => {
    if (!Number.isFinite(Number(a.latitude)) || !Number.isFinite(Number(a.longitude))) return;
    const color = a.marker_color === 'red' ? '#dc2626' : a.marker_color === 'orange' ? '#ea580c' : '#16a34a';
    const marker = window.L.circleMarker([a.latitude, a.longitude], {
      radius: 10,
      color,
      fillColor: color,
      fillOpacity: 0.75,
      weight: 2,
    });
    marker.bindPopup(
      `<strong>${escapeHtml(a.area)}</strong> (${escapeHtml(a.city)})<br/>
       Level: <strong>${escapeHtml(a.scarcity_level)}</strong> (Score: ${a.priority_score})<br/>
       Demand: ${a.demand_kg} kg | Supply: ${a.supply_kg} kg<br/>
       Shortage: ${a.shortage_kg} kg | People: ${a.people_needing_food}`
    );
    marker.addTo(markerLayer);
    bounds.push([a.latitude, a.longitude]);
  });

  if (bounds.length) {
    map.fitBounds(bounds, { padding: [30, 30], maxZoom: 13 });
  }
}

function renderChart(areas) {
  const ctx = document.getElementById('scarcity-chart');
  if (!ctx || typeof window.Chart === 'undefined') return;
  if (chartInstance) chartInstance.destroy();

  const top = areas.slice(0, 10);
  chartInstance = new window.Chart(ctx, {
    type: 'bar',
    data: {
      labels: top.map((a) => a.area),
      datasets: [
        { label: 'Demand (kg)', data: top.map((a) => a.demand_kg), backgroundColor: '#ea580c' },
        { label: 'Supply (kg)', data: top.map((a) => a.supply_kg), backgroundColor: '#2d6a4f' },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { y: { beginAtZero: true } },
    },
  });
}

async function loadScarcityData() {
  const qs = new URLSearchParams({
    district: document.getElementById('f-district').value,
    city: document.getElementById('f-city').value,
    area: document.getElementById('f-area').value,
    date: document.getElementById('f-date').value,
    level: document.getElementById('f-level').value,
  });

  const data = await apiFetch(`/api/scarcity/areas?${qs.toString()}`);
  document.getElementById('formula-text').textContent = data.formula;
  document.getElementById('threshold-text').textContent =
    `Thresholds (from settings): High >= ${data.thresholds.high} (Red) | Medium >= ${data.thresholds.medium} (Orange) | Sufficient < ${data.thresholds.medium} (Green)`;

  const tbody = document.getElementById('areas-tbody');
  if (!data.areas.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="empty-state">No scarcity reports match the selected filters.</td></tr>';
  } else {
    tbody.innerHTML = data.areas
      .map(
        (a) => `
      <tr>
        <td><strong>${escapeHtml(a.area)}</strong>${demoBadge(a.has_demo)}<br/><small class="muted">${escapeHtml(a.city)}, ${escapeHtml(a.district)}</small></td>
        <td>${a.people_needing_food}</td>
        <td>${a.demand_kg} kg</td>
        <td>${a.supply_kg} kg</td>
        <td><strong>${a.shortage_kg} kg</strong></td>
        <td>${a.active_ngos} NGOs / ${a.active_volunteers} Vols</td>
        <td><strong>${a.priority_score}</strong></td>
        <td>${statusBadge(a.scarcity_level)}</td>
      </tr>`
      )
      .join('');
  }

  renderMapMarkers(data.areas);
  renderChart(data.areas);
}

async function init() {
  setupMobileNav();
  const session = await getSession();
  renderAuthNav(session);
  if (session) initNotifications();

  document.getElementById('s-date').value = new Date().toISOString().slice(0, 10);
  initMap();
  await loadScarcityData();

  document.getElementById('apply-filters-btn').addEventListener('click', loadScarcityData);
  document.getElementById('reset-filters-btn').addEventListener('click', () => {
    ['f-district', 'f-city', 'f-area', 'f-date', 'f-level'].forEach((id) => {
      document.getElementById(id).value = '';
    });
    loadScarcityData();
  });

  document.getElementById('scarcity-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/scarcity/reports', {
        method: 'POST',
        body: {
          area: document.getElementById('s-area').value,
          city: document.getElementById('s-city').value,
          district: document.getElementById('s-district').value,
          reportDate: document.getElementById('s-date').value,
          peopleNeedingFood: document.getElementById('s-people').value,
          demandKg: document.getElementById('s-demand').value,
          latitude: document.getElementById('s-lat').value,
          longitude: document.getElementById('s-lng').value,
          notes: document.getElementById('s-notes').value,
        },
      });
      showToast('Scarcity demand report submitted');
      e.target.reset();
      document.getElementById('s-city').value = 'Bengaluru';
      document.getElementById('s-district').value = 'Bengaluru Urban';
      document.getElementById('s-lat').value = '12.9352';
      document.getElementById('s-lng').value = '77.6245';
      document.getElementById('s-date').value = new Date().toISOString().slice(0, 10);
      await loadScarcityData();
    } catch (err) {
      showToast(err.message, true);
    }
  });
}

init();
