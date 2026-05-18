function ensureToastStyles() {
  if (document.getElementById('toast-styles')) return;
  const style = document.createElement('style');
  style.id = 'toast-styles';
  style.textContent = `
    #toast-container { position: fixed; bottom: 24px; right: 24px; z-index: 9999; display: flex; flex-direction: column; gap: 10px; }
    .toast { background: var(--color-bg-card); color: var(--color-text); border: 1px solid var(--color-border); border-left: 6px solid var(--color-primary); padding: 12px 14px; border-radius: var(--radius-md); min-width: 260px; box-shadow: 0 12px 24px var(--color-shadow); display: flex; justify-content: space-between; align-items: center; gap: 12px; animation: toastIn 0.2s ease; }
    .toast.info { border-left-color: var(--color-primary); }
    .toast.success { border-left-color: var(--color-success); }
    .toast.error { border-left-color: var(--color-danger); }
    .toast.warning { border-left-color: var(--color-warning); }
    .toast button { background: transparent; border: none; color: var(--color-text-muted); font-size: 16px; cursor: pointer; }
    @keyframes toastIn { from { transform: translateY(6px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
  `;
  document.head.appendChild(style);
}

function showToast(message, type = 'success') {
  ensureToastStyles();
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span>${message}</span>
    <button aria-label="Close toast">&times;</button>
  `;

  toast.querySelector('button').addEventListener('click', () => {
    toast.remove();
  });

  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}
