import { getState } from '../state.js';
import { esc } from './dom.js';

let active = null;
let el = null;
let keysBound = false;

export const isLightboxOpen = () => active !== null;

export function closeLightbox(silent = false) {
  if (!active) return;
  active = null;
  if (el) {
    el.remove();
    el = null;
  }
  if (!getState().modalId) {
    document.body.classList.remove('modal-open');
  }
}

function stepLightbox(delta) {
  if (!active || active.items.length <= 1) return;
  const len = active.items.length;
  active.index = (active.index + delta + len) % len;
  renderLightbox();
}

function renderLightbox() {
  if (!active) return;
  const { items, index } = active;
  const item = items[index];
  if (!item) { closeLightbox(true); return; }

  const isNew = !el;
  if (isNew) {
    el = document.createElement('div');
    el.className = 'vault-lightbox';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Photo preview');
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('[data-lb-close]')) {
        closeLightbox();
        return;
      }
      const stepBtn = e.target.closest('[data-lb-step]');
      if (stepBtn) {
        stepLightbox(Number(stepBtn.dataset.lbStep));
        return;
      }
      const actionBtn = e.target.closest('[data-lb-action]');
      const currentItem = active?.items?.[active.index];
      if (actionBtn && active?.onAction && currentItem) {
        active.onAction(actionBtn, currentItem);
      }
    });
    document.body.appendChild(el);
  }

  const showNav = items.length > 1;
  el.innerHTML = `
    <div class="vault-lb-card">
      <header class="vault-lb-head">
        <div class="vault-lb-student">
          ${item.avatarHtml || ''}
          <div>
            <strong>${esc(item.title)}</strong>
            <small>${esc(item.subtitle || '')}</small>
          </div>
        </div>
        <div class="vault-lb-head-actions">
          ${showNav ? `<span class="vault-lb-count">${index + 1} / ${items.length}</span>` : ''}
          <button class="close" data-lb-close aria-label="Close preview">✕</button>
        </div>
      </header>
      <div class="vault-lb-stage">
        ${showNav ? '<button class="vault-lb-nav prev" data-lb-step="-1" aria-label="Previous photo">‹</button>' : ''}
        <img src="${esc(item.src)}" alt="${esc(item.alt || item.title)}" ${item.fallbackName ? `data-fallback="${esc(item.fallbackName)}" data-fallback-src="${esc(item.fallbackSrc || '')}"` : ''} />
        ${showNav ? '<button class="vault-lb-nav next" data-lb-step="1" aria-label="Next photo">›</button>' : ''}
      </div>
      ${item.footerHtml ? `<footer class="vault-lb-foot">${item.footerHtml}</footer>` : ''}
    </div>`;

  document.body.classList.add('modal-open');
  if (isNew) el.querySelector('[data-lb-close]')?.focus();
}

function bindKeys() {
  if (keysBound) return;
  keysBound = true;
  document.addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeLightbox();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepLightbox(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepLightbox(-1);
    }
  });
}

export function openLightbox({ items, index = 0, onAction = null }) {
  if (!items?.length) return;
  bindKeys();
  active = {
    items,
    index: Math.max(0, Math.min(index, items.length - 1)),
    onAction,
  };
  renderLightbox();
}
