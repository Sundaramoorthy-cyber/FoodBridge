import { apiFetch } from './api.js';
import { requireRolePage } from './auth.js';
import { demoBadge, escapeHtml, formatDate, showToast, statusBadge } from './ui.js';

const NEXT_STAGE = {
  'Collection Scheduled': 'Waste Collected',
  'Waste Collected': 'Received at Bio-Reactor',
  'Received at Bio-Reactor': 'Processing',
  Processing: 'Processing Completed',
};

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

async function loadDashboard() {
  const { facility, stats } = await apiFetch('/api/bioreactor/dashboard');
  if (facility) {
    document.getElementById('br-subtitle').textContent = `${facility.name} — ${facility.city}, ${facility.district}`;
    document.getElementById('approval-badge-wrap').innerHTML = statusBadge(facility.approval_status);
    const banner = document.getElementById('approval-banner');
    if (facility.approval_status !== 'approved') {
      banner.textContent = `Your facility is currently "${facility.approval_status}". Admin approval is required before operating.`;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
  }
  if (stats) {
    document.getElementById('kpi-waste').textContent = `${stats.wasteReceivedKg.toFixed(1)} / ${stats.wasteProcessedKg.toFixed(1)} kg`;
    document.getElementById('kpi-biogas').textContent = `${stats.biogasProducedM3.toFixed(1)} m³`;
    document.getElementById('kpi-manure').textContent = `${stats.manureProducedKg.toFixed(1)} kg`;
    document.getElementById('kpi-batches').textContent = `${stats.pendingBatches} / ${stats.completionRate}%`;
  }
}

async function loadCollections() {
  const tbody = document.getElementById('collections-tbody');
  const res = await apiFetch('/api/bioreactor/collections?limit=30');
  if (!res.items.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No incoming waste collections scheduled yet.</td></tr>';
    return;
  }
  tbody.innerHTML = res.items
    .map((c) => {
      const next = NEXT_STAGE[c.status];
      return `
        <tr>
          <td><strong>${escapeHtml(c.hotel_name)}</strong>${demoBadge(c.is_demo)}<br/><span>${escapeHtml(c.category)}</span></td>
          <td>${Number(c.quantity_kg).toFixed(1)} kg</td>
          <td>${formatDate(c.scheduled_date)}<br/><small class="muted">${escapeHtml(c.vehicle_info)} (${escapeHtml(c.assigned_personnel)})</small></td>
          <td>${c.batch_code ? `<code>${escapeHtml(c.batch_code)}</code>` : '<span class="muted">—</span>'}</td>
          <td>${statusBadge(c.status)}</td>
          <td>
            ${
              next
                ? `<button type="button" class="btn btn-primary btn-sm advance-btn" data-id="${escapeHtml(c.id)}" data-next="${escapeHtml(next)}">Mark ${escapeHtml(next)}</button>`
                : '<span class="muted">Done</span>'
            }
          </td>
        </tr>
      `;
    })
    .join('');

  tbody.querySelectorAll('.advance-btn').forEach((b) =>
    b.addEventListener('click', async () => {
      try {
        await apiFetch(`/api/bioreactor/collections/${b.dataset.id}/stage`, {
          method: 'PATCH',
          body: { status: b.dataset.next },
        });
        showToast(`Updated to ${b.dataset.next}`);
        await loadDashboard();
        await loadCollections();
        await loadBatches();
      } catch (err) {
        showToast(err.message, true);
      }
    })
  );
}

async function loadBatches() {
  const res = await apiFetch('/api/bioreactor/batches?limit=50');
  const options = res.items.length
    ? res.items
        .map((b) => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.batch_code)} — ${escapeHtml(b.hotel_name)} (${b.input_waste_kg} kg, ${escapeHtml(b.status)})</option>`)
        .join('')
    : '<option value="">No processing batches yet</option>';
  document.getElementById('bg-batch').innerHTML = options;
  document.getElementById('mn-batch').innerHTML = options;
}

async function loadReports() {
  const period = document.getElementById('report-period').value;
  const res = await apiFetch(`/api/bioreactor/reports?period=${period}`);

  const bgBody = document.getElementById('biogas-report-tbody');
  bgBody.innerHTML = res.biogas.length
    ? res.biogas
        .map(
          (r) => `<tr><td>${escapeHtml(r.period)}${demoBadge(r.is_demo)}</td><td>${Number(r.biogas_m3).toFixed(1)}</td><td>${Number(r.storage_m3).toFixed(1)}</td><td>${Number(r.utilization_m3).toFixed(1)}</td></tr>`
        )
        .join('')
    : '<tr><td colspan="4" class="empty-state">No biogas records yet.</td></tr>';

  const mnBody = document.getElementById('manure-report-tbody');
  mnBody.innerHTML = res.manure.length
    ? res.manure
        .map(
          (r) => `<tr><td>${escapeHtml(r.period)}${demoBadge(r.is_demo)}</td><td>${Number(r.manure_kg).toFixed(1)}</td><td>${Number(r.stock_kg).toFixed(1)}</td><td>${Number(r.distributed_kg).toFixed(1)}</td></tr>`
        )
        .join('')
    : '<tr><td colspan="4" class="empty-state">No manure records yet.</td></tr>';

  const reqBody = document.getElementById('manure-requests-tbody');
  const reqs = (res.manureRecords || []).filter((m) => m.municipal_request_status && m.municipal_request_status !== 'None');
  reqBody.innerHTML = reqs.length
    ? reqs
        .map(
          (m) => `
        <tr>
          <td><code>${escapeHtml(m.batch_code)}</code> (${escapeHtml(m.record_date)})${demoBadge(m.is_demo)}</td>
          <td>${Number(m.manure_kg).toFixed(1)} kg</td>
          <td>${escapeHtml(m.municipal_name || 'Municipal Authority')}</td>
          <td>${statusBadge(m.municipal_request_status)}</td>
          <td>
            ${
              m.municipal_request_status === 'Requested'
                ? `<button type="button" class="btn btn-primary btn-sm manure-status-btn" data-id="${escapeHtml(m.id)}" data-status="Approved">Approve</button>`
                : m.municipal_request_status === 'Approved'
                ? `<button type="button" class="btn btn-secondary btn-sm manure-status-btn" data-id="${escapeHtml(m.id)}" data-status="Delivered">Mark Delivered</button>`
                : '<span class="muted">Delivered</span>'
            }
          </td>
        </tr>`
        )
        .join('')
    : '<tr><td colspan="5" class="empty-state">No municipal park manure requests yet.</td></tr>';

  reqBody.querySelectorAll('.manure-status-btn').forEach((btn) =>
    btn.addEventListener('click', async () => {
      try {
        await apiFetch(`/api/bioreactor/manure/${btn.dataset.id}/status`, {
          method: 'PATCH',
          body: { status: btn.dataset.status },
        });
        showToast(`Manure request ${btn.dataset.status.toLowerCase()}`);
        loadReports();
      } catch (err) {
        showToast(err.message, true);
      }
    })
  );
}

async function init() {
  const session = await requireRolePage(['bioreactor']);
  if (!session) return;

  setupTabs();
  const today = new Date().toISOString().slice(0, 10);
  document.getElementById('bg-date').value = today;
  document.getElementById('mn-date').value = today;

  await loadDashboard();
  try {
    await loadCollections();
    await loadBatches();
    await loadReports();
  } catch (_) {
    // Unapproved org
  }

  document.getElementById('report-period').addEventListener('change', loadReports);

  document.getElementById('biogas-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/bioreactor/biogas', {
        method: 'POST',
        body: {
          batchId: document.getElementById('bg-batch').value,
          recordDate: document.getElementById('bg-date').value,
          biogasM3: document.getElementById('bg-m3').value,
          storageM3: document.getElementById('bg-storage').value,
          utilizationM3: document.getElementById('bg-util').value,
          utilizationNotes: document.getElementById('bg-notes').value,
        },
      });
      showToast('Biogas production recorded');
      e.target.reset();
      document.getElementById('bg-date').value = today;
      await loadDashboard();
      await loadReports();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('manure-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/bioreactor/manure', {
        method: 'POST',
        body: {
          batchId: document.getElementById('mn-batch').value,
          recordDate: document.getElementById('mn-date').value,
          manureKg: document.getElementById('mn-kg').value,
          stockKg: document.getElementById('mn-stock').value,
          distributedKg: document.getElementById('mn-dist').value,
          recipientNotes: document.getElementById('mn-notes').value,
        },
      });
      showToast('Organic manure recorded');
      e.target.reset();
      document.getElementById('mn-date').value = today;
      await loadDashboard();
      await loadReports();
    } catch (err) {
      showToast(err.message, true);
    }
  });
}

init();
