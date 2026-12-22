import { getState, setState } from '../state.js';
import { $, svgIcon } from '../utils/dom.js';
import { initAuthUi, renderAuthUi } from './authUi.js';

const NAV_ICONS = {
  journey: '<svg class="nav-ico" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><polygon points="12.8,7.2 11.2,11.2 7.2,12.8 8.8,8.8" fill="currentColor" stroke="none"/></svg>',
  yearbook: '<svg class="nav-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 4.5h5.5a2 2 0 0 1 1.5.7 2 2 0 0 1 1.5-.7H17v11h-5.5a1.8 1.8 0 0 0-1.5.8 1.8 1.8 0 0 0-1.5-.8H3v-11z"/><path d="M10 5.2v11"/></svg>',
  roster: '<svg class="nav-ico" viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="4" width="14" height="9" rx="1.4"/><path d="M6.5 16h7M10 13v3"/></svg>',
  vault: '<svg class="nav-ico" viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="5.5" width="15" height="10.5" rx="2"/><path d="M6.5 5.5L8 3.5h4l1.5 2"/><circle cx="10" cy="10.8" r="2.5"/></svg>',
  wall: '<svg class="nav-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 4.5h11v8.5l-3 3h-8v-11.5z"/><path d="M12.5 16v-3h3M7.5 8h5M7.5 11h3.5"/></svg>',
};

const UNDERLINE_SVG = '<svg class="nav-underline" viewBox="0 0 92 8" preserveAspectRatio="none" aria-hidden="true"><path d="M2 5.5C24 2.2 58 2 80 4.2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="87" cy="4.8" r="1.6" fill="currentColor"/></svg>';

export const VIEWS = [
  { id: 'journey', label: 'The Journey' },
  { id: 'yearbook', label: 'Yearbook View' },
  { id: 'roster', label: 'Classrooms' },
  { id: 'vault', label: 'Batch Media Vault' },
  { id: 'wall', label: 'The Wall' },
];

export function initHeader({ enterClass, goBoot }) {
  initAuthUi();
  $('#boot-nav')?.remove();

  const classNav = $('#class-nav');
  if (classNav) {
    classNav.innerHTML = VIEWS.map(
      (v) => `<button class="nav-link" data-view="${v.id}">${NAV_ICONS[v.id] || ''}<span>${v.label}</span>${UNDERLINE_SVG}</button>`
    ).join('');

    classNav.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      setState({ view: b.dataset.view });
    });
  }

  $('#brand-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    if (getState().mode === 'class') setState({ view: 'journey' });
  });

  $('#replay-btn')?.addEventListener('click', goBoot);

  $('#sound-btn')?.addEventListener('click', () => {
    setState({ sound: !getState().sound });
  });

  $('#search-input')?.addEventListener('input', (e) => {
    setState({ query: e.target.value });
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (getState().mode === 'boot') enterClass('journey');
      $('#search-input')?.focus();
    }
  });
}

export function renderHeader(s) {
  const isClass = s.mode === 'class';
  document.body.dataset.mode = s.mode;
  if (isClass) document.body.dataset.view = s.view;
  else delete document.body.dataset.view;

  const header = $('#site-header') || $('header');
  if (header) {
    header.hidden = !isClass;
  }
  if (!isClass) return;

  const brandTitle = $('#brand-title');
  if (brandTitle) {
    brandTitle.textContent = 'ACEM Batch 2081';
  }

  const brandSub = $('#brand-sub');
  if (brandSub) brandSub.hidden = true;

  const classNav = $('#class-nav');
  if (classNav) {
    classNav.hidden = false;
    classNav.querySelectorAll('.nav-link').forEach((b) => {
      b.classList.toggle('active', b.dataset.view === s.view);
    });
  }

  renderAuthUi(s);

  const soundBtn = $('#sound-btn');
  if (soundBtn) soundBtn.innerHTML = s.sound ? svgIcon.volumeOn : svgIcon.volumeOff;

  const searchInput = $('#search-input');
  const cleanQuery = s.query.trim();
  if (searchInput && searchInput.value.trim() !== cleanQuery) {
    searchInput.value = s.query;
  }
}