import { getState } from '../state.js';
import { esc } from './dom.js';

let active = null;
let el = null;
let keysBound = false;

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.5;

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

function resetTransform() {
  if (!active) return;
  active.zoom = 1;
  active.rotate = 0;
  active.panX = 0;
  active.panY = 0;
}

function applyTransform() {
  if (!active || !el) return;
  const img = el.querySelector('.vault-lb-img');
  const stage = el.querySelector('.vault-lb-stage');
  const zoomLabel = el.querySelector('[data-lb-zoom-reset]');
  const fitBtn = el.querySelector('[data-lb-fit]');
  if (img) {
    img.style.transform = `translate3d(${active.panX}px, ${active.panY}px, 0) scale(${active.zoom}) rotate(${active.rotate}deg)`;
    img.classList.toggle('is-fit', active.fit === 'contain');
  }
  if (stage) {
    stage.classList.toggle('is-zoomed', active.zoom > 1);
  }
  if (zoomLabel) {
    zoomLabel.textContent = `${Math.round(active.zoom * 100)}%`;
  }
  if (fitBtn) {
    fitBtn.textContent = active.fit === 'cover' ? 'Fit' : 'Fill';
    fitBtn.title = active.fit === 'cover' ? 'Show full uncropped image' : 'Fill frame edge-to-edge';
  }
}

function setZoom(nextZoom) {
  if (!active) return;
  const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoom.toFixed(2))));
  active.zoom = clamped;
  if (clamped <= 1) {
    active.panX = 0;
    active.panY = 0;
  }
  applyTransform();
}

function stepLightbox(delta) {
  if (!active || active.items.length <= 1) return;
  const len = active.items.length;
  active.index = (active.index + delta + len) % len;
  resetTransform();
  renderLightbox();
}

function jumpLightbox(nextIndex) {
  if (!active || nextIndex < 0 || nextIndex >= active.items.length || nextIndex === active.index) return;
  active.index = nextIndex;
  resetTransform();
  renderLightbox();
}

function downloadCurrent() {
  if (!active) return;
  const item = active.items[active.index];
  if (!item?.src) return;
  const a = document.createElement('a');
  a.href = item.src;
  const safeName = String(item.title || 'acem-2081-photo').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  a.download = `${safeName || 'photo'}.jpg`;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function filmstripHtml(items, index) {
  if (items.length <= 1) return '';
  const windowSize = 13;
  const half = Math.floor(windowSize / 2);
  let start = Math.max(0, index - half);
  let end = Math.min(items.length, start + windowSize);
  if (end - start < windowSize) {
    start = Math.max(0, end - windowSize);
  }
  const thumbs = [];
  for (let i = start; i < end; i++) {
    const it = items[i];
    thumbs.push(`
      <button type="button" class="vault-lb-thumb ${i === index ? 'active' : ''}" data-lb-jump="${i}" aria-label="View item ${i + 1}: ${esc(it.title || '')}">
        <img src="${esc(it.src)}" alt="" loading="lazy" ${it.fallbackName ? `data-fallback="${esc(it.fallbackName)}" data-fallback-src="${esc(it.fallbackSrc || '')}"` : ''} />
      </button>`);
  }
  return `<div class="vault-lb-strip" role="region" aria-label="Photo strip">${thumbs.join('')}</div>`;
}

function bindStageInteractions() {
  if (!el) return;
  const stage = el.querySelector('.vault-lb-stage');
  if (!stage) return;

  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let basePanX = 0;
  let basePanY = 0;
  let touchStartX = 0;
  let touchStartY = 0;

  stage.addEventListener('wheel', (e) => {
    if (!active) return;
    e.preventDefault();
    const dir = e.deltaY < 0 ? 1 : -1;
    setZoom(active.zoom + dir * 0.25);
  }, { passive: false });

  stage.addEventListener('dblclick', (e) => {
    if (!active || e.target.closest('button')) return;
    setZoom(active.zoom > 1 ? 1 : 2);
  });

  stage.addEventListener('pointerdown', (e) => {
    if (!active || e.button !== 0 || e.target.closest('button')) return;
    if (active.zoom <= 1) return;
    dragging = true;
    moved = false;
    startX = e.clientX;
    startY = e.clientY;
    basePanX = active.panX;
    basePanY = active.panY;
    stage.classList.add('is-dragging');
    stage.setPointerCapture?.(e.pointerId);
  });

  stage.addEventListener('pointermove', (e) => {
    if (!dragging || !active) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
    const limit = 240 * active.zoom;
    active.panX = Math.max(-limit, Math.min(limit, basePanX + dx));
    active.panY = Math.max(-limit, Math.min(limit, basePanY + dy));
    applyTransform();
  });

  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove('is-dragging');
    if (e.pointerId !== undefined) stage.releasePointerCapture?.(e.pointerId);
    if (moved) {
      stage.dataset.justDragged = '1';
      setTimeout(() => { delete stage.dataset.justDragged; }, 60);
    }
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  stage.addEventListener('touchstart', (e) => {
    if (!active || e.touches.length !== 1 || active.zoom > 1) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }, { passive: true });

  stage.addEventListener('touchend', (e) => {
    if (!active || e.changedTouches.length !== 1 || active.zoom > 1) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      stepLightbox(dx < 0 ? 1 : -1);
    }
  }, { passive: true });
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
      const jumpBtn = e.target.closest('[data-lb-jump]');
      if (jumpBtn) {
        jumpLightbox(Number(jumpBtn.dataset.lbJump));
        return;
      }
      if (e.target.closest('[data-lb-zoom-in]')) {
        setZoom(active.zoom + ZOOM_STEP);
        return;
      }
      if (e.target.closest('[data-lb-zoom-out]')) {
        setZoom(active.zoom - ZOOM_STEP);
        return;
      }
      if (e.target.closest('[data-lb-zoom-reset]')) {
        resetTransform();
        applyTransform();
        return;
      }
      if (e.target.closest('[data-lb-rotate]')) {
        active.rotate = (active.rotate + 90) % 360;
        applyTransform();
        return;
      }
      if (e.target.closest('[data-lb-fit]')) {
        active.fit = active.fit === 'cover' ? 'contain' : 'cover';
        applyTransform();
        return;
      }
      if (e.target.closest('[data-lb-download]')) {
        downloadCurrent();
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
  const leftCap = item.captionLeft ?? item.subtitle ?? '';
  const rightCap = item.captionRight ?? (item.title ? `ACEM Batch 2081 · ${item.title}` : '');
  el.innerHTML = `
    <div class="vault-lb-card">
      <span class="ds-rivet tl" aria-hidden="true"></span>
      <span class="ds-rivet tr" aria-hidden="true"></span>
      <span class="ds-rivet bl" aria-hidden="true"></span>
      <span class="ds-rivet br" aria-hidden="true"></span>

      <header class="vault-lb-head">
        <div class="vault-lb-student">
          ${item.avatarHtml || ''}
          <div class="vault-lb-titles">
            <strong>${esc(item.title)}</strong>
            ${item.subtitle ? `<small>${esc(item.subtitle)}</small>` : ''}
          </div>
        </div>
        <div class="vault-lb-head-actions">
          <div class="vault-lb-tools" role="group" aria-label="Image controls">
            <button type="button" class="vault-lb-tool" data-lb-zoom-out title="Zoom out (-)" aria-label="Zoom out">−</button>
            <button type="button" class="vault-lb-tool is-pct" data-lb-zoom-reset title="Reset zoom (0)" aria-label="Reset zoom">${Math.round(active.zoom * 100)}%</button>
            <button type="button" class="vault-lb-tool" data-lb-zoom-in title="Zoom in (+)" aria-label="Zoom in">+</button>
            <button type="button" class="vault-lb-tool is-fit-btn" data-lb-fit title="Show full uncropped image" aria-label="Toggle fill or fit">Fit</button>
            <button type="button" class="vault-lb-tool" data-lb-rotate title="Rotate 90° (R)" aria-label="Rotate 90 degrees">↻</button>
            <button type="button" class="vault-lb-tool" data-lb-download title="Download image" aria-label="Download image">⬇</button>
          </div>
          ${showNav ? `<span class="vault-lb-count">${index + 1} / ${items.length}</span>` : ''}
          <button type="button" class="close ds-close" data-lb-close aria-label="Close preview">✕</button>
        </div>
      </header>

      <div class="vault-lb-stage">
        <div class="vault-lb-ambient" style="background-image:url('${esc(item.src)}')" aria-hidden="true"></div>
        ${showNav ? '<button type="button" class="vault-lb-nav prev" data-lb-step="-1" aria-label="Previous photo">‹</button>' : ''}
        <div class="vault-lb-frame is-loading">
          <span class="vault-lb-spinner" aria-hidden="true"></span>
          <img class="vault-lb-img" src="${esc(item.src)}" alt="${esc(item.alt || item.title)}" ${item.fallbackName ? `data-fallback="${esc(item.fallbackName)}" data-fallback-src="${esc(item.fallbackSrc || '')}"` : ''} />
        </div>
        ${(leftCap || rightCap) ? `
          <div class="vault-lb-captions" aria-hidden="true">
            <span class="vault-lb-cap-l">${esc(leftCap)}</span>
            <span class="vault-lb-cap-r">${esc(rightCap)}</span>
          </div>` : ''}
        ${showNav ? '<button type="button" class="vault-lb-nav next" data-lb-step="1" aria-label="Next photo">›</button>' : ''}
      </div>

      ${filmstripHtml(items, index)}

      ${item.footerHtml ? `<footer class="vault-lb-foot">${item.footerHtml}</footer>` : ''}
    </div>`;

  const frame = el.querySelector('.vault-lb-frame');
  const img = el.querySelector('.vault-lb-img');
  if (img && frame) {
    const markReady = () => frame.classList.remove('is-loading');
    if (img.complete) markReady();
    else {
      img.addEventListener('load', markReady, { once: true });
      img.addEventListener('error', markReady, { once: true });
    }
  }

  bindStageInteractions();
  applyTransform();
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
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      setZoom(active.zoom + ZOOM_STEP);
    } else if (e.key === '-') {
      e.preventDefault();
      setZoom(active.zoom - ZOOM_STEP);
    } else if (e.key === '0') {
      e.preventDefault();
      resetTransform();
      applyTransform();
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      active.rotate = (active.rotate + 90) % 360;
      applyTransform();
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
    zoom: 1,
    rotate: 0,
    panX: 0,
    panY: 0,
    fit: 'cover',
  };
  renderLightbox();
}
