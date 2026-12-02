import { apiFetch } from './api.js';
import { requireRolePage } from './auth.js';
import { confirmDialog, demoBadge, escapeHtml, formatDate, renderPagination, showToast, statusBadge } from './ui.js';

let userState = { page: 1, limit: 10, search: '', role: '', inactiveOnly: false };
let logState = { page: 1, limit: 15, search: '' };

function setupTabs() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.add('hidden'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.remove('hidden');
      if (btn.dataset.tab === 'monitor-tab') loadMonitor();
      if (btn.dataset.tab === 'users-tab') loadUsers();
      if (btn.dataset.tab === 'logs-tab') loadLogs();
    });
  });
}

async function loadDashboard() {
  const data = await apiFetch('/api/admin/dashboard');
  const { counts, totals, settings } = data;
  document.getElementById('kpi-orgs').textContent = `${counts.hotels} / ${counts.ngos} / ${counts.bioreactors}`;
  document.getElementById('kpi-people').textContent = `${counts.volunteers} / ${counts.municipal_orgs}`;
  document.getElementById('kpi-streams').textContent = `${Number(totals.total_edible_kg).toFixed(0)} / ${totals.total_meals} / ${Number(totals.total_waste_kg).toFixed(0)}`;
  document.getElementById('kpi-reqs').textContent = `${totals.active_requests} / ${totals.completed_requests}`;

  const high = settings.find((s) => s.key === 'scarcity_high_threshold');
  const med = settings.find((s) => s.key === 'scarcity_medium_threshold');
  if (high) document.getElementById('set-high').value = high.value;
  if (med) document.getElementById('set-med').value = med.value;
}

async function loadOrgs() {
  const tbody = document.getElementById('orgs-tbody');
  const res = await apiFetch('/api/admin/organizations');
  if (!res.items.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No organizations registered yet.</td></tr>';
    return;
  }
  tbody.innerHTML = res.items
    .map(
      (o) => `
    <tr>
      <td><strong>${escapeHtml(o.name)}</strong>${demoBadge(o.is_demo)}</td>
      <td>${escapeHtml(o.org_type.toUpperCase())}</td>
      <td>${escapeHtml(o.city)}, ${escapeHtml(o.district)}</td>
      <td>${escapeHtml(o.email)}</td>
      <td>${statusBadge(o.approval_status)}</td>
      <td style="white-space:nowrap;">
        ${
          o.approval_status !== 'approved'
            ? `<button type="button" class="btn btn-primary btn-sm approve-btn" data-type="${escapeHtml(o.org_type)}" data-id="${escapeHtml(o.id)}">Approve</button>`
            : ''
        }
        ${
          o.approval_status !== 'rejected'
            ? `<button type="button" class="btn btn-danger btn-sm reject-btn" data-type="${escapeHtml(o.org_type)}" data-id="${escapeHtml(o.id)}">Reject</button>`
            : ''
        }
      </td>
    </tr>`
    )
    .join('');

  tbody.querySelectorAll('.approve-btn').forEach((b) =>
    b.addEventListener('click', () => updateApproval(b.dataset.type, b.dataset.id, 'approved'))
  );
  tbody.querySelectorAll('.reject-btn').forEach((b) =>
    b.addEventListener('click', async () => {
      if (await confirmDialog('Reject Organization', 'Are you sure you want to reject this organization?')) {
        updateApproval(b.dataset.type, b.dataset.id, 'rejected');
      }
    })
  );
}

async function updateApproval(orgType, orgId, decision) {
  try {
    await apiFetch(`/api/admin/organizations/${orgType}/${orgId}/approval`, {
      method: 'PATCH',
      body: { decision },
    });
    showToast(`Organization ${decision}`);
    await loadDashboard();
    await loadOrgs();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function loadMonitor() {
  const data = await apiFetch('/api/admin/monitor');
  const aBody = document.getElementById('mon-assign-tbody');
  aBody.innerHTML = data.assignments.length
    ? data.assignments
        .map(
          (a) =>
            `<tr><td>${escapeHtml(a.volunteer_name)}${demoBadge(a.is_demo)}</td><td>${escapeHtml(a.hotel_name)} &rarr; ${escapeHtml(a.ngo_name)}</td><td>${Number(a.quantity_kg).toFixed(1)} kg</td><td>${statusBadge(a.status)}</td></tr>`
        )
        .join('')
    : '<tr><td colspan="4" class="empty-state">No assignments yet.</td></tr>';

  const wBody = document.getElementById('mon-waste-tbody');
  wBody.innerHTML = data.wasteCollections.length
    ? data.wasteCollections
        .map(
          (w) =>
            `<tr><td>${escapeHtml(w.hotel_name)} &rarr; ${escapeHtml(w.bio_reactor_name)}${demoBadge(w.is_demo)}</td><td>${Number(w.quantity_kg).toFixed(1)} kg</td><td>${escapeHtml(w.vehicle_info)}</td><td>${statusBadge(w.status)}</td></tr>`
        )
        .join('')
    : '<tr><td colspan="4" class="empty-state">No waste collections yet.</td></tr>';
}

async function loadUsers() {
  const tbody = document.getElementById('users-tbody');
  const qs = new URLSearchParams(userState);
  const res = await apiFetch(`/api/admin/users?${qs.toString()}`);
  if (!res.items.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty-state">No users found.</td></tr>';
  } else {
    tbody.innerHTML = res.items
      .map(
        (u) => `
      <tr>
        <td><strong>${escapeHtml(u.full_name)}</strong>${demoBadge(u.is_demo)}<br/><small class="muted">${escapeHtml(u.email)}</small></td>
        <td>${escapeHtml(u.role)}</td>
        <td>${u.last_login_at ? formatDate(u.last_login_at) : '<span class="muted">Never</span>'}</td>
        <td>${u.is_active ? '<span class="badge badge-green">Active</span>' : '<span class="badge badge-red">Inactive</span>'}</td>
        <td>
          ${
            u.role !== 'admin'
              ? `<button type="button" class="btn btn-outline btn-sm toggle-user-btn" data-id="${escapeHtml(u.id)}" data-active="${u.is_active ? '0' : '1'}">${u.is_active ? 'Deactivate' : 'Activate'}</button>`
              : '<span class="muted">Admin</span>'
          }
        </td>
      </tr>`
      )
      .join('');

    tbody.querySelectorAll('.toggle-user-btn').forEach((b) =>
      b.addEventListener('click', async () => {
        const nextActive = b.dataset.active === '1';
        if (!nextActive && !(await confirmDialog('Deactivate User', 'Deactivate this user account?'))) return;
        try {
          await apiFetch(`/api/admin/users/${b.dataset.id}/status`, {
            method: 'PATCH',
            body: { isActive: nextActive },
          });
          showToast('User status updated');
          loadUsers();
        } catch (err) {
          showToast(err.message, true);
        }
      })
    );
  }
  renderPagination(document.getElementById('users-pagination'), res, (p) => {
    userState.page = p;
    loadUsers();
  });
}

async function loadLogs() {
  const tbody = document.getElementById('logs-tbody');
  const qs = new URLSearchParams(logState);
  const res = await apiFetch(`/api/admin/activity-logs?${qs.toString()}`);
  if (!res.items.length) {
    tbody.innerHTML = '<tr><td colspan="4" class="empty-state">No activity logs found.</td></tr>';
  } else {
    tbody.innerHTML = res.items
      .map(
        (l) => `
      <tr>
        <td>${formatDate(l.created_at)}</td>
        <td>${escapeHtml(l.actor_name || 'System')} (${escapeHtml(l.actor_role)})</td>
        <td><code>${escapeHtml(l.action)}</code></td>
        <td>${escapeHtml(l.entity_type)}</td>
      </tr>`
      )
      .join('');
  }
  renderPagination(document.getElementById('logs-pagination'), res, (p) => {
    logState.page = p;
    loadLogs();
  });
}

async function init() {
  const session = await requireRolePage(['admin']);
  if (!session) return;

  setupTabs();
  await loadDashboard();
  await loadOrgs();

  document.getElementById('u-filter-btn').addEventListener('click', () => {
    userState.search = document.getElementById('u-search').value;
    userState.role = document.getElementById('u-role').value;
    userState.inactiveOnly = document.getElementById('u-inactive').checked;
    userState.page = 1;
    loadUsers();
  });

  document.getElementById('log-filter-btn').addEventListener('click', () => {
    logState.search = document.getElementById('log-search').value;
    logState.page = 1;
    loadLogs();
  });

  document.getElementById('settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: {
          highThreshold: document.getElementById('set-high').value,
          mediumThreshold: document.getElementById('set-med').value,
        },
      });
      showToast('Scarcity thresholds updated');
    } catch (err) {
      showToast(err.message, true);
    }
  });
}

init();
