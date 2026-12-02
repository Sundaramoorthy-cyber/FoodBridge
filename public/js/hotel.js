import { apiFetch } from './api.js';
import { requireRolePage } from './auth.js';
import { demoBadge, escapeHtml, formatDate, renderPagination, showToast, statusBadge } from './ui.js';

let histState = { page: 1, limit: 8, search: '', foodType: '', sortBy: 'created_at', sortDir: 'DESC' };
let selectedDonationId = null;
let selectedWasteId = null;

function setupTabs() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.add('hidden'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.remove('hidden');
    });
  });
}

function setDefaultDates() {
  const now = new Date();
  const prep = new Date(now.getTime() - 30 * 60000);
  const dead = new Date(now.getTime() + 4 * 3600 * 1000);
  const toLocal = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  document.getElementById('preparationTime').value = toLocal(prep);
  document.getElementById('collectionDeadline').value = toLocal(dead);
  document.getElementById('br-date').value = toLocal(dead);
}

async function loadDashboard() {
  const data = await apiFetch('/api/hotel/dashboard');
  const { hotel, stats } = data;
  if (hotel) {
    document.getElementById('hotel-subtitle').textContent = `${hotel.name} — ${hotel.city}, ${hotel.district}`;
    document.getElementById('approval-badge-wrap').innerHTML = statusBadge(hotel.approval_status);
    document.getElementById('h-name').value = hotel.name || '';
    document.getElementById('h-phone').value = hotel.contact_phone || '';
    document.getElementById('h-city').value = hotel.city || '';
    document.getElementById('h-district').value = hotel.district || '';
    document.getElementById('h-address').value = hotel.address || '';
    document.getElementById('h-lat').value = hotel.latitude ?? '';
    document.getElementById('h-lng').value = hotel.longitude ?? '';

    const banner = document.getElementById('approval-banner');
    if (hotel.approval_status !== 'approved') {
      banner.textContent = `Your hotel account is currently "${hotel.approval_status}". An Admin must approve your organization before you can submit donations or dispatch requests.`;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
  }
  if (stats) {
    document.getElementById('kpi-edible').textContent = `${Number(stats.edible_kg || 0).toFixed(1)} kg`;
    document.getElementById('kpi-meals').textContent = String(stats.estimated_meals || 0);
    document.getElementById('kpi-waste').textContent = `${Number(stats.non_edible_kg || 0).toFixed(1)} kg`;
    document.getElementById('kpi-completed').textContent = String(stats.completed_count || 0);
  }
}

async function loadHistory() {
  const tbody = document.getElementById('history-tbody');
  tbody.innerHTML = '<tr><td colspan="6" class="loading-state">Loading donations...</td></tr>';
  const qs = new URLSearchParams({
    page: histState.page,
    limit: histState.limit,
    search: histState.search,
    foodType: histState.foodType,
    sortBy: histState.sortBy,
    sortDir: histState.sortDir,
  });
  const res = await apiFetch(`/api/hotel/donations?${qs.toString()}`);

  if (!res.items.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No food or waste entries recorded yet.</td></tr>';
  } else {
    tbody.innerHTML = res.items
      .map(
        (d) => {
          const msLeft = new Date(d.collection_deadline).getTime() - Date.now();
          const expiringSoon = msLeft > 0 && msLeft < 4 * 3600 * 1000 && !['Completed', 'Expired'].includes(d.status);
          return `
      <tr>
        <td>${d.image_path ? `<img src="${escapeHtml(d.image_path)}" alt="Food" class="thumb-img" />` : '<span class="muted">—</span>'}</td>
        <td>
          <strong>${escapeHtml(d.food_type)}</strong>${demoBadge(d.is_demo)}<br/>
          <span>${escapeHtml(d.category)}</span>
        </td>
        <td>${Number(d.quantity_kg).toFixed(1)} kg<br/><small class="muted">${d.estimated_meals} meals</small></td>
        <td>
          ${formatDate(d.collection_deadline)}
          ${expiringSoon ? '<br/><span class="badge badge-red">Expiring Soon</span>' : ''}
        </td>
        <td>${statusBadge(d.status)}</td>
        <td style="white-space:nowrap;">
          ${
            d.food_type === 'EDIBLE' && ['Available', 'Requested'].includes(d.status)
              ? `<button type="button" class="btn btn-secondary btn-sm send-ngo-btn" data-id="${escapeHtml(d.id)}" data-cat="${escapeHtml(d.category)}">Send to NGO</button>`
              : d.food_type === 'NON-EDIBLE' && d.status === 'Waste Registered'
              ? `<button type="button" class="btn btn-outline btn-sm reg-waste-btn" data-id="${escapeHtml(d.id)}">Register Waste</button>`
              : ''
          }
          ${
            d.food_type === 'EDIBLE' && ['Requested', 'Accepted', 'In Transit'].includes(d.status)
              ? `<button type="button" class="btn btn-outline btn-sm remind-btn" data-id="${escapeHtml(d.id)}">Send Reminder</button>`
              : ''
          }
        </td>
      </tr>`;
        }
      )
      .join('');

    tbody.querySelectorAll('.send-ngo-btn').forEach((btn) => {
      btn.addEventListener('click', () => openNgoModal(btn.dataset.id, btn.dataset.cat));
    });
    tbody.querySelectorAll('.remind-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const r = await apiFetch(`/api/hotel/donations/${btn.dataset.id}/remind`, { method: 'POST' });
          showToast(r.message);
        } catch (err) {
          showToast(err.message, true);
        }
      });
    });
    tbody.querySelectorAll('.reg-waste-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiFetch('/api/waste/from-donation', { method: 'POST', body: { donationId: btn.dataset.id } });
          showToast('Registered in Organic Waste module');
          loadWasteRecords();
          loadHistory();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    });
  }

  renderPagination(document.getElementById('history-pagination'), res, (p) => {
    histState.page = p;
    loadHistory();
  });
}

async function openNgoModal(donationId, category) {
  selectedDonationId = donationId;
  document.getElementById('ngo-modal-desc').textContent = `Select a nearby approved NGO for "${category}".`;
  const select = document.getElementById('nearby-ngo-select');
  select.innerHTML = '<option>Loading nearby NGOs...</option>';
  document.getElementById('ngo-modal').classList.add('open');

  try {
    const res = await apiFetch('/api/hotel/nearby-ngos');
    if (!res.items.length) {
      select.innerHTML = '<option value="">No approved NGOs found</option>';
      return;
    }
    select.innerHTML = res.items
      .map((n) => `<option value="${escapeHtml(n.id)}">${escapeHtml(n.name)} (${n.distance_km} km — ${escapeHtml(n.city)})</option>`)
      .join('');
  } catch (err) {
    showToast(err.message, true);
  }
}

async function loadWasteRecords() {
  const tbody = document.getElementById('waste-tbody');
  if (!tbody) return;
  try {
    const res = await apiFetch('/api/waste/records?limit=20');
    if (!res.items.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-state">No organic waste records yet.</td></tr>';
      return;
    }
    tbody.innerHTML = res.items
      .map(
        (w) => `
      <tr>
        <td><strong>${escapeHtml(w.category)}</strong>${demoBadge(w.is_demo)}</td>
        <td>${Number(w.quantity_kg).toFixed(1)} kg</td>
        <td>${statusBadge(w.status)}</td>
        <td>${w.bio_reactor_name ? `${escapeHtml(w.bio_reactor_name)}<br/><small class="muted">${formatDate(w.scheduled_date)}</small>` : '<span class="muted">Not scheduled</span>'}</td>
        <td>
          ${
            w.status === 'Waste Registered'
              ? `<button type="button" class="btn btn-secondary btn-sm schedule-waste-btn" data-id="${escapeHtml(w.id)}">Schedule Bio-Reactor</button>`
              : '<span class="muted">—</span>'
          }
        </td>
      </tr>`
      )
      .join('');

    tbody.querySelectorAll('.schedule-waste-btn').forEach((btn) => {
      btn.addEventListener('click', () => openWasteModal(btn.dataset.id));
    });
  } catch (_) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty-state">Unable to load waste records.</td></tr>';
  }
}

async function openWasteModal(wasteId) {
  selectedWasteId = wasteId;
  const select = document.getElementById('br-select');
  select.innerHTML = '<option>Loading bio-reactors...</option>';
  document.getElementById('waste-modal').classList.add('open');
  try {
    const res = await apiFetch('/api/waste/nearby-bioreactors');
    select.innerHTML = res.items.length
      ? res.items.map((b) => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)} (${b.distance_km} km)</option>`).join('')
      : '<option value="">No approved bio-reactors</option>';
  } catch (err) {
    showToast(err.message, true);
  }
}

async function init() {
  const session = await requireRolePage(['hotel']);
  if (!session) return;

  setupTabs();
  setDefaultDates();
  await loadDashboard();
  await loadHistory();
  await loadWasteRecords();

  document.getElementById('foodType').addEventListener('change', (e) => {
    document.getElementById('untouched-wrap').classList.toggle('hidden', e.target.value !== 'EDIBLE');
  });

  document.getElementById('donation-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const alertEl = document.getElementById('donation-alert');
    alertEl.classList.add('hidden');

    const formData = new FormData(e.target);
    formData.set('untouchedDeclaration', document.getElementById('untouchedDeclaration').checked ? 'true' : 'false');

    try {
      const res = await apiFetch('/api/hotel/donations', { method: 'POST', body: formData });
      if (res.donation.food_type === 'NON-EDIBLE') {
        await apiFetch('/api/waste/from-donation', { method: 'POST', body: { donationId: res.donation.id } });
      }
      showToast('Food entry submitted successfully');
      e.target.reset();
      setDefaultDates();
      await loadDashboard();
      await loadHistory();
      await loadWasteRecords();
    } catch (err) {
      alertEl.textContent = err.message;
      alertEl.className = 'alert alert-error';
      alertEl.classList.remove('hidden');
    }
  });

  document.getElementById('hist-filter-btn').addEventListener('click', () => {
    histState.search = document.getElementById('hist-search').value;
    histState.foodType = document.getElementById('hist-type').value;
    const [sortBy, sortDir] = document.getElementById('hist-sort').value.split(':');
    histState.sortBy = sortBy;
    histState.sortDir = sortDir;
    histState.page = 1;
    loadHistory();
  });

  document.getElementById('ngo-modal-close').addEventListener('click', () => {
    document.getElementById('ngo-modal').classList.remove('open');
  });

  document.getElementById('ngo-modal-send').addEventListener('click', async () => {
    const ngoId = document.getElementById('nearby-ngo-select').value;
    if (!ngoId || !selectedDonationId) return;
    try {
      await apiFetch(`/api/hotel/donations/${selectedDonationId}/send-ngo`, {
        method: 'POST',
        body: { ngoId },
      });
      document.getElementById('ngo-modal').classList.remove('open');
      showToast('Request sent to NGO');
      loadHistory();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('waste-modal-close').addEventListener('click', () => {
    document.getElementById('waste-modal').classList.remove('open');
  });

  document.getElementById('waste-modal-save').addEventListener('click', async () => {
    try {
      await apiFetch(`/api/waste/records/${selectedWasteId}/schedule`, {
        method: 'POST',
        body: {
          bioReactorId: document.getElementById('br-select').value,
          scheduledDate: document.getElementById('br-date').value,
          vehicleInfo: document.getElementById('br-vehicle').value,
          assignedPersonnel: document.getElementById('br-person').value,
        },
      });
      document.getElementById('waste-modal').classList.remove('open');
      showToast('Organic waste collection scheduled');
      loadWasteRecords();
      loadHistory();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('direct-waste-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/waste/records', {
        method: 'POST',
        body: {
          category: document.getElementById('w-cat').value,
          quantityKg: document.getElementById('w-qty').value,
          description: document.getElementById('w-desc').value,
        },
      });
      showToast('Organic waste registered');
      e.target.reset();
      loadWasteRecords();
      loadDashboard();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('hotel-profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/hotel/profile', {
        method: 'PUT',
        body: {
          name: document.getElementById('h-name').value,
          contactPhone: document.getElementById('h-phone').value,
          city: document.getElementById('h-city').value,
          district: document.getElementById('h-district').value,
          address: document.getElementById('h-address').value,
          latitude: document.getElementById('h-lat').value,
          longitude: document.getElementById('h-lng').value,
        },
      });
      showToast('Hotel profile saved');
      loadDashboard();
    } catch (err) {
      showToast(err.message, true);
    }
  });
}

init();
