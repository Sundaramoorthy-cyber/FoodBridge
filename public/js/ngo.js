import { apiFetch } from './api.js';
import { requireRolePage } from './auth.js';
import { confirmDialog, demoBadge, escapeHtml, formatDate, renderPagination, showToast, statusBadge } from './ui.js';

let reqState = { page: 1, limit: 8, search: '', location: '', minQuantity: '', status: '' };
let selectedRequestId = null;

function setupTabs() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.add('hidden'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.remove('hidden');
      if (btn.dataset.tab === 'browse-tab') loadAvailable();
    });
  });
}

async function loadDashboard() {
  const { ngo, stats } = await apiFetch('/api/ngo/dashboard');
  if (ngo) {
    document.getElementById('ngo-subtitle').textContent = `${ngo.name} — ${ngo.city}, ${ngo.district}`;
    document.getElementById('approval-badge-wrap').innerHTML = statusBadge(ngo.approval_status);
    const banner = document.getElementById('approval-banner');
    if (ngo.approval_status !== 'approved') {
      banner.textContent = `Your NGO is currently "${ngo.approval_status}". Admin approval is required before accepting donations.`;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
  }
  if (stats) {
    document.getElementById('kpi-kg').textContent = `${Number(stats.total_food_received_kg || 0).toFixed(1)} kg`;
    document.getElementById('kpi-meals').textContent = String(stats.meals_distributed || 0);
    document.getElementById('kpi-people').textContent = String(stats.people_supported || 0);
    document.getElementById('kpi-counts').textContent = `${stats.active_donations || 0} / ${stats.completed_distributions || 0}`;
  }
}

async function loadRequests() {
  const tbody = document.getElementById('requests-tbody');
  tbody.innerHTML = '<tr><td colspan="6" class="loading-state">Loading requests...</td></tr>';
  try {
    const qs = new URLSearchParams(reqState);
    const res = await apiFetch(`/api/ngo/requests?${qs.toString()}`);

    if (!res.items.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No distribution requests found.</td></tr>';
    } else {
      tbody.innerHTML = res.items
        .map((r) => {
          let actions = '<span class="muted">—</span>';
          if (r.status === 'Pending') {
            actions = `
              <button type="button" class="btn btn-primary btn-sm accept-btn" data-id="${escapeHtml(r.id)}">Accept</button>
              <button type="button" class="btn btn-danger btn-sm reject-btn" data-id="${escapeHtml(r.id)}">Reject</button>
            `;
          } else if (r.status === 'Accepted') {
            actions = `<button type="button" class="btn btn-secondary btn-sm assign-vol-btn" data-id="${escapeHtml(r.id)}">Assign Volunteer</button>`;
          } else if (r.volunteer_status === 'Delivered') {
            actions = `<button type="button" class="btn btn-primary btn-sm confirm-dist-btn" data-id="${escapeHtml(r.id)}" data-meals="${escapeHtml(r.estimated_meals)}">Confirm Distribution</button>`;
          }
          return `
            <tr>
              <td><strong>${escapeHtml(r.hotel_name)}</strong>${demoBadge(r.is_demo)}<br/><span>${escapeHtml(r.category)}</span><br/><small class="muted">${escapeHtml(r.hotel_city)}</small></td>
              <td>${Number(r.quantity_kg).toFixed(1)} kg<br/><small class="muted">${r.estimated_meals} meals</small></td>
              <td>${Number(r.distance_km).toFixed(2)} km</td>
              <td>${statusBadge(r.status)}</td>
              <td>${r.volunteer_status ? `${statusBadge(r.volunteer_status)}<br/><small class="muted">${escapeHtml(r.volunteer_name || '')}</small>` : '<span class="muted">Unassigned</span>'}</td>
              <td style="white-space:nowrap;">${actions}</td>
            </tr>
          `;
        })
        .join('');

      tbody.querySelectorAll('.accept-btn').forEach((b) =>
        b.addEventListener('click', () => respond(b.dataset.id, 'Accepted'))
      );
      tbody.querySelectorAll('.reject-btn').forEach((b) =>
        b.addEventListener('click', async () => {
          if (await confirmDialog('Reject Donation', 'Are you sure you want to reject this donation request?')) {
            respond(b.dataset.id, 'Rejected');
          }
        })
      );
      tbody.querySelectorAll('.assign-vol-btn').forEach((b) =>
        b.addEventListener('click', () => openVolModal(b.dataset.id))
      );
      tbody.querySelectorAll('.confirm-dist-btn').forEach((b) =>
        b.addEventListener('click', () => openDistModal(b.dataset.id, b.dataset.meals))
      );
    }

    renderPagination(document.getElementById('requests-pagination'), res, (p) => {
      reqState.page = p;
      loadRequests();
    });
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state">${escapeHtml(err.message)}</td></tr>`;
  }
}

async function respond(requestId, decision) {
  try {
    await apiFetch(`/api/ngo/requests/${requestId}/respond`, { method: 'POST', body: { decision } });
    showToast(`Request ${decision.toLowerCase()}`);
    await loadDashboard();
    await loadRequests();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function openVolModal(requestId) {
  selectedRequestId = requestId;
  const select = document.getElementById('vol-select');
  select.innerHTML = '<option>Loading volunteers...</option>';
  document.getElementById('vol-modal').classList.add('open');

  try {
    const res = await apiFetch('/api/ngo/volunteers');
    select.innerHTML = res.items.length
      ? res.items
          .map(
            (v) =>
              `<option value="${escapeHtml(v.id)}">${escapeHtml(v.full_name)} (${escapeHtml(v.vehicle_type)} — ${escapeHtml(v.preferred_areas || 'All areas')})</option>`
          )
          .join('')
      : '<option value="">No available volunteers</option>';
  } catch (err) {
    showToast(err.message, true);
  }
}

function openDistModal(requestId, defaultMeals) {
  selectedRequestId = requestId;
  document.getElementById('dist-people').value = defaultMeals || 10;
  document.getElementById('dist-notes').value = '';
  document.getElementById('dist-modal').classList.add('open');
}

async function loadAvailable() {
  const tbody = document.getElementById('avail-tbody');
  tbody.innerHTML = '<tr><td colspan="6" class="loading-state">Loading available donations...</td></tr>';
  try {
    const qs = new URLSearchParams({
      search: document.getElementById('avail-search').value,
      location: document.getElementById('avail-location').value,
    });
    const res = await apiFetch(`/api/ngo/available-donations?${qs.toString()}`);
    if (!res.items.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No unclaimed edible donations available right now.</td></tr>';
      return;
    }
    tbody.innerHTML = res.items
      .map(
        (d) => `
      <tr>
        <td><strong>${escapeHtml(d.hotel_name)}</strong><br/><small class="muted">${escapeHtml(d.hotel_city)}</small></td>
        <td>${escapeHtml(d.category)}${demoBadge(d.is_demo)}</td>
        <td>${Number(d.quantity_kg).toFixed(1)} kg (${d.estimated_meals} meals)</td>
        <td>${formatDate(d.collection_deadline)}</td>
        <td>${Number(d.distance_km).toFixed(2)} km</td>
        <td><button type="button" class="btn btn-primary btn-sm claim-btn" data-id="${escapeHtml(d.id)}">Claim &amp; Accept</button></td>
      </tr>`
      )
      .join('');

    tbody.querySelectorAll('.claim-btn').forEach((b) =>
      b.addEventListener('click', async () => {
        try {
          await apiFetch(`/api/ngo/donations/${b.dataset.id}/claim`, { method: 'POST' });
          showToast('Donation claimed');
          loadAvailable();
          loadRequests();
          loadDashboard();
        } catch (err) {
          showToast(err.message, true);
        }
      })
    );
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state">${escapeHtml(err.message)}</td></tr>`;
  }
}

async function init() {
  const session = await requireRolePage(['ngo']);
  if (!session) return;

  setupTabs();
  await loadDashboard();
  await loadRequests();

  document.getElementById('req-filter-btn').addEventListener('click', () => {
    reqState.search = document.getElementById('req-search').value;
    reqState.location = document.getElementById('req-location').value;
    reqState.minQuantity = document.getElementById('req-min-qty').value;
    reqState.status = document.getElementById('req-status').value;
    reqState.page = 1;
    loadRequests();
  });

  document.getElementById('avail-filter-btn').addEventListener('click', loadAvailable);

  document.getElementById('vol-modal-close').addEventListener('click', () => {
    document.getElementById('vol-modal').classList.remove('open');
  });

  document.getElementById('vol-modal-assign').addEventListener('click', async () => {
    const volunteerId = document.getElementById('vol-select').value;
    if (!volunteerId || !selectedRequestId) return;
    try {
      await apiFetch(`/api/ngo/requests/${selectedRequestId}/assign-volunteer`, {
        method: 'POST',
        body: { volunteerId },
      });
      document.getElementById('vol-modal').classList.remove('open');
      showToast('Volunteer assigned');
      loadRequests();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('dist-modal-close').addEventListener('click', () => {
    document.getElementById('dist-modal').classList.remove('open');
  });

  document.getElementById('dist-modal-confirm').addEventListener('click', async () => {
    try {
      await apiFetch(`/api/ngo/requests/${selectedRequestId}/confirm-distribution`, {
        method: 'POST',
        body: {
          peopleSupported: document.getElementById('dist-people').value,
          distributionNotes: document.getElementById('dist-notes').value,
        },
      });
      document.getElementById('dist-modal').classList.remove('open');
      showToast('Distribution confirmed');
      await loadDashboard();
      await loadRequests();
    } catch (err) {
      showToast(err.message, true);
    }
  });
}

init();
