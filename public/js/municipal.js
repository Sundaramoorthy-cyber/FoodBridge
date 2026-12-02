import { apiFetch } from './api.js';
import { requireRolePage } from './auth.js';
import { demoBadge, escapeHtml, showToast, statusBadge } from './ui.js';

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
  const { authority, impact, scarcitySummary } = await apiFetch('/api/municipal/dashboard');
  if (authority) {
    document.getElementById('mun-subtitle').textContent = `${authority.name} — ${authority.city}, ${authority.district}`;
    document.getElementById('approval-badge-wrap').innerHTML = statusBadge(authority.approval_status);
    const banner = document.getElementById('approval-banner');
    if (authority.approval_status !== 'approved') {
      banner.textContent = `Your municipal account is currently "${authority.approval_status}". Admin approval is required before managing facilities or requesting manure.`;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
  }

  document.getElementById('kpi-diverted').textContent = `${impact.recorded.totalDivertedKg} kg`;
  document.getElementById('kpi-co2').textContent = `${impact.estimatedImpact.co2eAvoidedKg} kg`;
  document.getElementById('kpi-energy').textContent = `${impact.estimatedImpact.cleanEnergyKwh} kWh`;
  document.getElementById('kpi-fert').textContent = `${impact.estimatedImpact.fertilizerOffsetKg} kg`;

  document.getElementById('recorded-list').innerHTML = `
    <li>Edible Food Redistributed: <strong>${impact.recorded.edibleKgRedistributed} kg</strong></li>
    <li>Organic Waste Processed: <strong>${impact.recorded.wasteKgProcessed} kg</strong></li>
    <li>Biogas Recorded: <strong>${impact.recorded.biogasM3Produced} m³</strong></li>
    <li>Manure Recorded: <strong>${impact.recorded.manureKgProduced} kg</strong></li>
  `;

  document.getElementById('estimated-list').innerHTML = `
    <li>CO₂e Avoided: <strong>${impact.estimatedImpact.co2eAvoidedKg} kg</strong></li>
    <li>Methane Prevented: <strong>${impact.estimatedImpact.methanePreventedKg} kg</strong></li>
    <li>Clean Energy Equivalent: <strong>${impact.estimatedImpact.cleanEnergyKwh} kWh</strong></li>
    <li>Fertilizer Offset: <strong>${impact.estimatedImpact.fertilizerOffsetKg} kg</strong></li>
  `;

  document.getElementById('assumptions-list').innerHTML = impact.assumptions
    .map((a) => `<li><strong>${escapeHtml(a.metric)}:</strong> ${escapeHtml(a.factor)} — <span class="muted">${escapeHtml(a.basis)}</span></li>`)
    .join('');

  const scBody = document.getElementById('mun-scarcity-tbody');
  scBody.innerHTML = scarcitySummary.length
    ? scarcitySummary
        .map(
          (a) => `<tr><td>${escapeHtml(a.area)} (${escapeHtml(a.city)})${demoBadge(a.has_demo)}</td><td>${a.demand_kg}</td><td>${a.supply_kg}</td><td>${a.shortage_kg}</td><td>${a.priority_score}</td><td>${statusBadge(a.scarcity_level)}</td></tr>`
        )
        .join('')
    : '<tr><td colspan="6" class="empty-state">No scarcity reports recorded yet.</td></tr>';
}

async function loadMonitoring() {
  try {
    const data = await apiFetch('/api/municipal/monitoring');

    const bgBody = document.getElementById('mun-biogas-tbody');
    bgBody.innerHTML = data.biogasRecords.length
      ? data.biogasRecords
          .map(
            (g) => `
          <tr>
            <td><strong>${escapeHtml(g.bio_reactor_name)}</strong>${demoBadge(g.is_demo)}<br/><small>${escapeHtml(g.batch_code)} (${escapeHtml(g.record_date)})</small></td>
            <td>${Number(g.biogas_m3).toFixed(1)}</td>
            <td>${Number(g.utilization_m3).toFixed(1)}</td>
            <td><button type="button" class="btn btn-outline btn-sm util-btn" data-id="${escapeHtml(g.id)}" data-val="${g.utilization_m3}">Update Utilization</button></td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="4" class="empty-state">No biogas records yet.</td></tr>';

    bgBody.querySelectorAll('.util-btn').forEach((btn) =>
      btn.addEventListener('click', async () => {
        const val = window.prompt('Enter utilized biogas (m³):', btn.dataset.val);
        if (val === null) return;
        try {
          await apiFetch(`/api/municipal/biogas/${btn.dataset.id}/utilization`, {
            method: 'PATCH',
            body: { utilizationM3: val, utilizationNotes: 'Municipal utilization update' },
          });
          showToast('Biogas utilization updated');
          loadMonitoring();
        } catch (err) {
          showToast(err.message, true);
        }
      })
    );

    const mnBody = document.getElementById('mun-manure-tbody');
    mnBody.innerHTML = data.manureRecords.length
      ? data.manureRecords
          .map(
            (m) => `
          <tr>
            <td><strong>${escapeHtml(m.bio_reactor_name)}</strong>${demoBadge(m.is_demo)}<br/><small>${escapeHtml(m.batch_code)}</small></td>
            <td>${Number(m.manure_kg).toFixed(1)} / ${Number(m.stock_kg).toFixed(1)} kg</td>
            <td>${statusBadge(m.municipal_request_status)}</td>
            <td>
              ${
                m.municipal_request_status === 'None'
                  ? `<button type="button" class="btn btn-secondary btn-sm req-manure-btn" data-id="${escapeHtml(m.id)}">Request for Parks</button>`
                  : '<span class="muted">Requested</span>'
              }
            </td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="4" class="empty-state">No manure records yet.</td></tr>';

    mnBody.querySelectorAll('.req-manure-btn').forEach((btn) =>
      btn.addEventListener('click', async () => {
        try {
          await apiFetch(`/api/municipal/manure/${btn.dataset.id}/request`, {
            method: 'POST',
            body: { notes: 'Requested for municipal parks landscaping' },
          });
          showToast('Manure request sent to bio-reactor facility');
          loadMonitoring();
        } catch (err) {
          showToast(err.message, true);
        }
      })
    );

    const f = data.facilities;
    document.getElementById('facilities-content').innerHTML = `
      <div class="grid-3">
        <div><h4>Approved Hotels (${f.hotels.length})</h4><ul>${f.hotels.map((x) => `<li>${escapeHtml(x.name)} (${escapeHtml(x.city)})</li>`).join('') || '<li class="muted">None</li>'}</ul></div>
        <div><h4>Approved NGOs (${f.ngos.length})</h4><ul>${f.ngos.map((x) => `<li>${escapeHtml(x.name)} (${escapeHtml(x.city)})</li>`).join('') || '<li class="muted">None</li>'}</ul></div>
        <div><h4>Approved Bio-Reactors (${f.bioreactors.length})</h4><ul>${f.bioreactors.map((x) => `<li>${escapeHtml(x.name)} (${escapeHtml(x.city)})</li>`).join('') || '<li class="muted">None</li>'}</ul></div>
      </div>
    `;
  } catch (_) {
    // Unapproved municipal org
  }
}

async function init() {
  const session = await requireRolePage(['municipal']);
  if (!session) return;
  setupTabs();
  await loadDashboard();
  await loadMonitoring();
}

init();
