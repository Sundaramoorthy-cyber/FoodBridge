import { apiFetch } from './api.js';
import { ROLE_DASHBOARDS, requireRolePage } from './auth.js';
import { showToast } from './ui.js';

const page = document.body.dataset.authPage;
const alertEl = document.getElementById('auth-alert');

function showAlert(msg, isSuccess = false) {
  if (!alertEl) return;
  alertEl.textContent = msg;
  alertEl.className = `alert ${isSuccess ? 'alert-success' : 'alert-error'}`;
  alertEl.classList.remove('hidden');
}

if (page === 'login') {
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    alertEl.classList.add('hidden');
    const form = e.target;
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: {
          email: form.email.value,
          password: form.password.value,
        },
      });
      window.location.href = ROLE_DASHBOARDS[data.user.role] || '/';
    } catch (err) {
      showAlert(err.message);
    }
  });
}

if (page === 'register') {
  const roleSelect = document.getElementById('role');
  const toggleFields = () => {
    const role = roleSelect.value;
    const isVol = role === 'volunteer';
    const isMun = role === 'municipal';
    document.querySelectorAll('.org-only').forEach((el) => el.classList.toggle('hidden', isVol));
    document.querySelectorAll('.geo-only').forEach((el) => el.classList.toggle('hidden', isVol || isMun));
    document.querySelectorAll('.vol-only').forEach((el) => el.classList.toggle('hidden', !isVol));
  };
  roleSelect.addEventListener('change', toggleFields);
  toggleFields();

  document.getElementById('register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    alertEl.classList.add('hidden');
    const form = e.target;
    const role = form.role.value;

    const organization =
      role === 'volunteer'
        ? {
            preferredAreas: form.preferredAreas.value,
            vehicleType: form.vehicleType.value,
          }
        : {
            name: form.orgName.value || `${form.fullName.value} Org`,
            city: form.orgCity.value,
            district: form.orgDistrict.value,
            address: form.orgAddress.value,
            latitude: parseFloat(form.orgLat.value) || 12.9716,
            longitude: parseFloat(form.orgLng.value) || 77.5946,
          };

    try {
      const data = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: {
          role,
          fullName: form.fullName.value,
          email: form.email.value,
          phone: form.phone.value,
          password: form.password.value,
          organization,
        },
      });
      window.location.href = ROLE_DASHBOARDS[data.user.role] || '/';
    } catch (err) {
      showAlert(err.message);
    }
  });
}

if (page === 'forgot') {
  document.getElementById('forgot-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: { email: e.target.email.value },
      });
      showAlert(res.devResetLink ? `${res.message} Dev link: ${res.devResetLink}` : res.message, true);
    } catch (err) {
      showAlert(err.message);
    }
  });
}

if (page === 'reset') {
  const params = new URLSearchParams(window.location.search);
  const tokenInput = document.getElementById('token');
  if (params.get('token')) tokenInput.value = params.get('token');

  document.getElementById('reset-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: {
          token: e.target.token.value,
          password: e.target.password.value,
        },
      });
      showAlert(res.message, true);
    } catch (err) {
      showAlert(err.message);
    }
  });
}

if (page === 'profile') {
  (async () => {
    const session = await requireRolePage();
    if (!session) return;
    document.getElementById('profile-role-line').textContent = `Signed in as ${session.user.role.toUpperCase()}`;
    document.getElementById('email').value = session.user.email;
    document.getElementById('fullName').value = session.user.full_name;
    document.getElementById('phone').value = session.user.phone || '';

    document.getElementById('profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/api/auth/profile', {
          method: 'PUT',
          body: {
            fullName: document.getElementById('fullName').value,
            phone: document.getElementById('phone').value,
          },
        });
        showToast('Profile updated');
      } catch (err) {
        showAlert(err.message);
      }
    });
  })();
}
