import { apiFetch } from './api.js';
import { requireRolePage } from './auth.js';
import { confirmDialog, demoBadge, escapeHtml, renderPagination, showToast, statusBadge } from './ui.js';

let state = { page: 1, limit: 8, search: '', status: '' };
let pickupAssignmentId = null;
let routeMap = null;
let routeLayer = null;

async function loadProfile() {
  const { volunteer } = await apiFetch('/api/volunteer/dashboard');
  if (!volunteer) return;
  document.getElementById('v-areas').value = volunteer.preferred_areas || '';
  document.getElementById('v-vehicle').value = volunteer.vehicle_type || '';
  document.getElementById('v-available').checked = Boolean(volunteer.is_available);
  document.getElementById('vol-completed-badge').textContent = `${volunteer.completed_deliveries_count || 0} Completed Deliveries`;
}

async function loadAssignments() {
  const tbody = document.getElementById('vol-tbody');
  tbody.innerHTML = '<tr><td colspan="5" class="loading-state">Loading assignments...</td></tr>';

  const qs = new URLSearchParams(state);
  const res = await apiFetch(`/api/volunteer/assignments?${qs.toString()}`);

  if (!res.items.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty-state">No assignments found.</td></tr>';
  } else {
    tbody.innerHTML = res.items
      .map((a) => {
        let actionHtml = '<span class="muted">—</span>';
        if (a.status === 'Pending') {
          actionHtml = `
            <button type="button" class="btn btn-primary btn-sm status-btn" data-id="${escapeHtml(a.id)}" data-next="Accepted">Accept</button>
            <button type="button" class="btn btn-danger btn-sm reject-btn" data-id="${escapeHtml(a.id)}">Reject</button>
          `;
        } else if (a.status === 'Accepted') {
          actionHtml = `<button type="button" class="btn btn-primary btn-sm pickup-btn" data-id="${escapeHtml(a.id)}">Mark Picked Up</button>`;
        } else if (a.status === 'Picked Up') {
          actionHtml = `<button type="button" class="btn btn-primary btn-sm status-btn" data-id="${escapeHtml(a.id)}" data-next="In Transit">Mark In Transit</button>`;
        } else if (a.status === 'In Transit') {
          actionHtml = `<button type="button" class="btn btn-primary btn-sm status-btn" data-id="${escapeHtml(a.id)}" data-next="Delivered">Mark Delivered</button>`;
        }

        return `
          <tr>
            <td>
              <strong>Pickup:</strong> ${escapeHtml(a.hotel_name)} (${escapeHtml(a.hotel_city)})${demoBadge(a.is_demo)}<br/>
              <strong>Deliver to:</strong> ${escapeHtml(a.ngo_name)} (${escapeHtml(a.ngo_city)})
            </td>
            <td>${escapeHtml(a.category)}<br/><small class="muted">${Number(a.quantity_kg).toFixed(1)} kg</small></td>
            <td>
              ${statusBadge(a.status)}
              ${a.pickup_image_path ? `<br/><a href="${escapeHtml(a.pickup_image_path)}" target="_blank">Pickup Photo</a>` : ''}
            </td>
            <td>
              ${
                a.directions_url
                  ? `<button type="button" class="btn btn-secondary btn-sm preview-route-btn" data-hlat="${a.hotel_lat}" data-hlng="${a.hotel_lng}" data-nlat="${a.ngo_lat}" data-nlng="${a.ngo_lng}" data-hname="${escapeHtml(a.hotel_name)}" data-nname="${escapeHtml(a.ngo_name)}" data-url="${escapeHtml(a.directions_url)}">Preview Map</button>`
                  : '<span class="muted">—</span>'
              }
            </td>
            <td style="white-space:nowrap;">${actionHtml}</td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('.status-btn').forEach((btn) => {
      btn.addEventListener('click', () => updateStatus(btn.dataset.id, btn.dataset.next));
    });
    tbody.querySelectorAll('.reject-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (await confirmDialog('Reject Assignment', 'Are you sure you want to reject this pickup assignment?')) {
          updateStatus(btn.dataset.id, 'Rejected');
        }
      });
    });
    tbody.querySelectorAll('.pickup-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        pickupAssignmentId = btn.dataset.id;
        document.getElementById('pickup-modal').classList.add('open');
      });
    });
    tbody.querySelectorAll('.preview-route-btn').forEach((btn) => {
      btn.addEventListener('click', () => openRoutePreview(btn.dataset));
    });
  }

  renderPagination(document.getElementById('vol-pagination'), res, (p) => {
    state.page = p;
    loadAssignments();
  });
}

function openRoutePreview(d) {
  document.getElementById('route-modal-title').textContent = `${d.hname} → ${d.nname}`;
  document.getElementById('route-ext-link').href = d.url;
  document.getElementById('route-modal').classList.add('open');

  if (typeof window.L === 'undefined') return;
  setTimeout(() => {
    if (!routeMap) {
      routeMap = window.L.map('route-map').setView([Number(d.hlat), Number(d.hlng)], 12);
      window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(routeMap);
      routeLayer = window.L.layerGroup().addTo(routeMap);
    }
    routeMap.invalidateSize();
    routeLayer.clearLayers();
    const p1 = [Number(d.hlat), Number(d.hlng)];
    const p2 = [Number(d.nlat), Number(d.nlng)];
    window.L.circleMarker(p1, { radius: 8, color: '#15803d', fillColor: '#15803d', fillOpacity: 0.9 })
      .bindPopup(`<strong>Pickup:</strong> ${escapeHtml(d.hname)}`)
      .addTo(routeLayer);
    window.L.circleMarker(p2, { radius: 8, color: '#1d4ed8', fillColor: '#1d4ed8', fillOpacity: 0.9 })
      .bindPopup(`<strong>Destination:</strong> ${escapeHtml(d.nname)}`)
      .addTo(routeLayer);
    window.L.polyline([p1, p2], { color: '#2d6a4f', weight: 3, dashArray: '6,6' }).addTo(routeLayer);
    routeMap.fitBounds([p1, p2], { padding: [35, 35] });
  }, 80);
}

async function updateStatus(assignmentId, nextStatus) {
  try {
    await apiFetch(`/api/volunteer/assignments/${assignmentId}/status`, {
      method: 'PATCH',
      body: { status: nextStatus },
    });
    showToast(`Status updated to ${nextStatus}`);
    loadAssignments();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function init() {
  const session = await requireRolePage(['volunteer']);
  if (!session) return;

  await loadProfile();
  await loadAssignments();

  document.getElementById('vol-profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/volunteer/profile', {
        method: 'PUT',
        body: {
          preferredAreas: document.getElementById('v-areas').value,
          vehicleType: document.getElementById('v-vehicle').value,
          isAvailable: document.getElementById('v-available').checked,
        },
      });
      showToast('Volunteer profile updated');
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('vol-filter-btn').addEventListener('click', () => {
    state.search = document.getElementById('vol-search').value;
    state.status = document.getElementById('vol-status-filter').value;
    state.page = 1;
    loadAssignments();
  });

  document.getElementById('pickup-modal-close').addEventListener('click', () => {
    document.getElementById('pickup-modal').classList.remove('open');
  });

  document.getElementById('route-modal-close').addEventListener('click', () => {
    document.getElementById('route-modal').classList.remove('open');
  });

  document.getElementById('pickup-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    formData.set('status', 'Picked Up');
    try {
      await apiFetch(`/api/volunteer/assignments/${pickupAssignmentId}/status`, {
        method: 'PATCH',
        body: formData,
      });
      document.getElementById('pickup-modal').classList.remove('open');
      e.target.reset();
      showToast('Pickup confirmed');
      loadAssignments();
    } catch (err) {
      showToast(err.message, true);
    }
  });
}

init();
