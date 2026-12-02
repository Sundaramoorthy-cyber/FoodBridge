export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return escapeHtml(iso);
  return d.toLocaleString();
}

export function demoBadge(isDemo) {
  return Number(isDemo) === 1 ? ' <span class="badge badge-demo">Demo data</span>' : '';
}

export function statusBadge(status) {
  const s = String(status || '').toLowerCase();
  let cls = 'badge-grey';
  if (['approved', 'completed', 'processing completed', 'available', 'sufficient', 'delivered'].includes(s)) {
    cls = 'badge-green';
  } else if (['pending', 'requested', 'collection scheduled', 'medium', 'in transit', 'processing'].includes(s)) {
    cls = 'badge-amber';
  } else if (['accepted', 'picked up', 'volunteer assigned', 'waste collected', 'received at bio-reactor'].includes(s)) {
    cls = 'badge-blue';
  } else if (['rejected', 'expired', 'cancelled', 'high'].includes(s)) {
    cls = 'badge-red';
  }
  return `<span class="badge ${cls}">${escapeHtml(status)}</span>`;
}

export function showToast(message, isError = false) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const el = document.createElement('div');
  el.className = `toast${isError ? ' error' : ''}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 4000);
}

export function confirmDialog(title, message) {
  return new Promise((resolve) => {
    let backdrop = document.getElementById('confirm-modal-backdrop');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'confirm-modal-backdrop';
      backdrop.className = 'modal-backdrop';
      backdrop.innerHTML = `
        <div class="modal-box" role="dialog" aria-modal="true">
          <h3 id="confirm-modal-title" style="margin-top:0;color:var(--green-dark)"></h3>
          <p id="confirm-modal-msg" class="muted"></p>
          <div class="modal-actions">
            <button type="button" class="btn btn-outline" id="confirm-modal-cancel">Cancel</button>
            <button type="button" class="btn btn-danger" id="confirm-modal-ok">Confirm</button>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);
    }

    backdrop.querySelector('#confirm-modal-title').textContent = title;
    backdrop.querySelector('#confirm-modal-msg').textContent = message;
    backdrop.classList.add('open');

    const cleanup = (result) => {
      backdrop.classList.remove('open');
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      resolve(result);
    };

    const okBtn = backdrop.querySelector('#confirm-modal-ok');
    const cancelBtn = backdrop.querySelector('#confirm-modal-cancel');
    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);

    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
  });
}

export function renderPagination(containerEl, { page, limit, total }, onPageChange) {
  if (!containerEl) return;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(total, page * limit);

  containerEl.innerHTML = `
    <div class="pagination">
      <span>Showing ${start}–${end} of ${total}</span>
      <div class="pagination-controls">
        <button type="button" class="btn btn-outline btn-sm" data-page="prev" ${page <= 1 ? 'disabled' : ''}>Prev</button>
        <span>Page ${page} / ${totalPages}</span>
        <button type="button" class="btn btn-outline btn-sm" data-page="next" ${page >= totalPages ? 'disabled' : ''}>Next</button>
      </div>
    </div>
  `;

  const prevBtn = containerEl.querySelector('[data-page="prev"]');
  const nextBtn = containerEl.querySelector('[data-page="next"]');
  if (prevBtn) prevBtn.addEventListener('click', () => page > 1 && onPageChange(page - 1));
  if (nextBtn) nextBtn.addEventListener('click', () => page < totalPages && onPageChange(page + 1));
}

export function setupMobileNav() {
  const toggle = document.getElementById('nav-toggle');
  const links = document.getElementById('nav-links');
  if (toggle && links) {
    toggle.addEventListener('click', () => {
      links.classList.toggle('open');
    });
  }
}
