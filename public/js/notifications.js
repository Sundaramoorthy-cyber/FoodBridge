import { apiFetch } from './api.js';
import { escapeHtml, formatDate } from './ui.js';

export async function initNotifications() {
  const toggleBtn = document.getElementById('notif-toggle-btn');
  const drawer = document.getElementById('notif-drawer');
  const badge = document.getElementById('notif-badge');
  if (!toggleBtn || !drawer || !badge) return;

  async function refresh() {
    try {
      const data = await apiFetch('/api/notifications?limit=15');
      badge.textContent = String(data.unreadCount || 0);
      badge.style.display = data.unreadCount > 0 ? 'inline-block' : 'none';

      if (!data.items.length) {
        drawer.innerHTML = '<p class="muted" style="text-align:center;margin:16px 0;">No notifications yet.</p>';
        return;
      }

      drawer.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <strong style="color:var(--green-dark)">Notifications</strong>
          <button type="button" class="btn btn-outline btn-sm" id="notif-mark-all">Mark all read</button>
        </div>
        ${data.items
          .map(
            (n) => `
          <div class="notif-item ${n.is_read ? '' : 'unread'}" data-notif-id="${escapeHtml(n.id)}">
            <div style="font-weight:600;color:var(--green-dark);">${escapeHtml(n.title)}</div>
            <div>${escapeHtml(n.message)}</div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
              <small class="muted">${formatDate(n.created_at)}</small>
              ${
                n.is_read
                  ? ''
                  : `<button type="button" class="btn btn-outline btn-sm notif-read-one" data-id="${escapeHtml(n.id)}">Mark read</button>`
              }
            </div>
          </div>`
          )
          .join('')}
      `;

      const markAllBtn = drawer.querySelector('#notif-mark-all');
      if (markAllBtn) {
        markAllBtn.addEventListener('click', async () => {
          await apiFetch('/api/notifications/read-all', { method: 'PATCH' });
          refresh();
        });
      }

      drawer.querySelectorAll('.notif-read-one').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await apiFetch(`/api/notifications/${btn.dataset.id}/read`, { method: 'PATCH' });
          refresh();
        });
      });
    } catch (_) {
      // Ignore silent polling errors
    }
  }

  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    drawer.classList.toggle('open');
    if (drawer.classList.contains('open')) {
      refresh();
    }
  });

  document.addEventListener('click', (e) => {
    if (!drawer.contains(e.target) && e.target !== toggleBtn) {
      drawer.classList.remove('open');
    }
  });

  refresh();
}
