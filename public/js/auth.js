import { apiFetch } from './api.js';
import { initNotifications } from './notifications.js';
import { setupMobileNav, showToast } from './ui.js';

export const ROLE_DASHBOARDS = {
  admin: '/pages/admin-dashboard.html',
  hotel: '/pages/hotel-dashboard.html',
  ngo: '/pages/ngo-dashboard.html',
  volunteer: '/pages/volunteer-dashboard.html',
  municipal: '/pages/municipal-dashboard.html',
  bioreactor: '/pages/bioreactor-dashboard.html',
};

export async function getSession() {
  try {
    return await apiFetch('/api/auth/me');
  } catch (err) {
    if (err.status === 401) return null;
    throw err;
  }
}

export async function requireRolePage(allowedRoles) {
  setupMobileNav();
  const session = await getSession();
  if (!session) {
    window.location.href = '/pages/login.html';
    return null;
  }

  if (allowedRoles && !allowedRoles.includes(session.user.role)) {
    window.location.href = ROLE_DASHBOARDS[session.user.role] || '/';
    return null;
  }

  renderAuthNav(session);
  initNotifications();
  return session;
}

export function renderAuthNav(session) {
  const navActions = document.getElementById('nav-actions');
  if (!navActions) return;

  if (!session) {
    navActions.innerHTML = `
      <a href="/pages/login.html" class="btn btn-outline btn-sm">Login</a>
      <a href="/pages/register.html" class="btn btn-primary btn-sm">Register</a>
    `;
    return;
  }

  const dashUrl = ROLE_DASHBOARDS[session.user.role] || '/';
  navActions.innerHTML = `
    <div class="notif-wrapper" id="notif-wrapper">
      <button type="button" class="notif-btn" id="notif-toggle-btn">
        Alerts <span class="notif-count" id="notif-badge">0</span>
      </button>
      <div class="notif-drawer" id="notif-drawer"></div>
    </div>
    <a href="${dashUrl}" class="btn btn-secondary btn-sm">Dashboard</a>
    <a href="/pages/profile.html" class="btn btn-outline btn-sm">Profile</a>
    <button type="button" class="btn btn-outline btn-sm" id="logout-btn">Logout</button>
  `;

  const logoutBtn = document.getElementById('logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      try {
        await apiFetch('/api/auth/logout', { method: 'POST' });
        window.location.href = '/pages/login.html';
      } catch (err) {
        showToast(err.message, true);
      }
    });
  }
}
