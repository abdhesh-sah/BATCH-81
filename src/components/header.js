import { getState, setState } from '../state.js';
import { $, svgIcon } from '../utils/dom.js';
import { initAuthUi, renderAuthUi } from './authUi.js';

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
      (v) => `<button class="nav-link" data-view="${v.id}">${v.label}</button>`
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

  $('#skip-btn')?.addEventListener('click', () => enterClass('journey'));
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