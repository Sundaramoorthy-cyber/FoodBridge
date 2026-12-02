import { apiFetch } from './api.js';
import { getSession, renderAuthNav } from './auth.js';
import { initNotifications } from './notifications.js';
import { demoBadge, escapeHtml, formatDate, setupMobileNav } from './ui.js';

function setupWorkflowTabs() {
  document.querySelectorAll('.wf-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.wf-tab-btn').forEach((b) => {
        b.classList.remove('btn-primary');
        b.classList.add('btn-outline');
      });
      btn.classList.remove('btn-outline');
      btn.classList.add('btn-primary');
      document.querySelectorAll('.wf-panel').forEach((p) => p.classList.add('hidden'));
      document.getElementById(`wf-${btn.dataset.wf}`).classList.remove('hidden');
    });
  });
}

async function initLanding() {
  setupMobileNav();
  setupWorkflowTabs();

  const session = await getSession();
  renderAuthNav(session);
  if (session) {
    initNotifications();
  }

  try {
    const stats = await apiFetch('/api/public/impact-stats');
    document.getElementById('stat-edible-kg').textContent = `${Number(stats.edibleKgRedistributed || 0).toFixed(1)} kg`;
    document.getElementById('stat-meals').textContent = String(stats.mealsServed || 0);
    document.getElementById('stat-people').textContent = String(stats.peopleSupported || 0);
    document.getElementById('stat-distributions').textContent = String(stats.completedDistributions || 0);
    document.getElementById('stat-waste-kg').textContent = `${Number(stats.wasteProcessedKg || 0).toFixed(1)} kg`;
    document.getElementById('stat-biogas-m3').textContent = `${Number(stats.biogasProducedM3 || 0).toFixed(1)} m³`;
    document.getElementById('stat-manure-kg').textContent = `${Number(stats.manureProducedKg || 0).toFixed(1)} kg`;
    const p = stats.partners || {};
    const totalPartners = (p.hotels || 0) + (p.ngos || 0) + (p.volunteers || 0) + (p.bioreactors || 0);
    document.getElementById('stat-partners').textContent = String(totalPartners);

    if (stats.hasDemoData) {
      document.getElementById('impact-demo-badge').innerHTML = '<span class="badge badge-demo">Includes Demo data</span>';
    }
  } catch (_) {
    // Keep zero-state on error
  }

  try {
    const recent = await apiFetch('/api/public/recent-impact');
    const rescuesEl = document.getElementById('recent-rescues-list');
    if (!recent.recentDistributions.length) {
      rescuesEl.innerHTML = '<p class="muted">No completed food rescues recorded yet.</p>';
    } else {
      rescuesEl.innerHTML = `<ul style="margin:0;padding-left:18px;">${recent.recentDistributions
        .map(
          (r) =>
            `<li style="margin-bottom:8px;"><strong>${escapeHtml(r.category)}</strong> (${Number(r.quantity_kg).toFixed(1)} kg, ${r.people_supported} people) — ${escapeHtml(r.hotel_name)} &rarr; ${escapeHtml(r.ngo_name)}${demoBadge(r.is_demo)}<br/><small class="muted">${formatDate(r.distributed_at)}</small></li>`
        )
        .join('')}</ul>`;
    }

    const batchesEl = document.getElementById('recent-batches-list');
    if (!recent.recentBatches.length) {
      batchesEl.innerHTML = '<p class="muted">No completed bio-reactor batches recorded yet.</p>';
    } else {
      batchesEl.innerHTML = `<ul style="margin:0;padding-left:18px;">${recent.recentBatches
        .map(
          (b) =>
            `<li style="margin-bottom:8px;"><code>${escapeHtml(b.batch_code)}</code> (${Number(b.input_waste_kg).toFixed(1)} kg processed) — ${escapeHtml(b.bio_reactor_name)} (${escapeHtml(b.city)})${demoBadge(b.is_demo)}<br/><small class="muted">${formatDate(b.completed_at)}</small></li>`
        )
        .join('')}</ul>`;
    }
  } catch (_) {
    // Ignore
  }
}

initLanding();
