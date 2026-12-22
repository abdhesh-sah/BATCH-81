import { CONFIG } from '../config.js';
import { allPhotos, photosForStudent } from '../lib/photoStore.js';
import { getState, setState, subscribe } from '../state.js';
import { esc } from '../utils/dom.js';
import { closeLightbox, openLightbox } from '../utils/lightbox.js';
import { avatarImg, avatarSrc, defaultAvatarForRoll, DEPT_ORDER, deptName, students } from '../utils/students.js';
import { notesFor, totalNotes } from './notes.js';

const PAGE_SIZE = 48;

const DEPT_META = {
  BCT: { short: 'Computer', room: 'BCT · Room 204', badge: 'Compiler wizard!' },
  BEI: { short: 'Electronics', room: 'BEI · Lab 102', badge: 'Circuit whisperer!' },
  BCE: { short: 'Civil', room: 'BCE · Studio 301', badge: 'Blueprint master!' },
  BEL: { short: 'Electrical', room: 'BEL · Bay 108', badge: 'High-voltage pro!' },
};

const VARIANT_CAPTIONS = [
  'Best lab partner!',
  'Compiler wizard!',
  'Exam night savior',
];

const ROOM_CHIP_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4" width="14" height="12" rx="2"/><path d="M7 9h6M7 12h4"/></svg>`;
const PHOTO_STAT_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="4" width="15" height="12" rx="2"/><circle cx="7" cy="8.5" r="1.4"/><path d="M3.5 14l4-4 3 3 2.5-2.5 3.5 3.5"/></svg>`;
const NOTE_STAT_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 15.5V4.5A1.5 1.5 0 0 1 5.5 3h9A1.5 1.5 0 0 1 16 4.5v8L12.5 16h-7A1.5 1.5 0 0 1 4 15.5z"/><path d="M7 7h6M7 10h4"/></svg>`;
const FLOURISH_SVG = `<svg class="yb-flourish" viewBox="0 0 96 22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M94 11c-20 0-36-7-56-7-11 0-19 5-19 10 0 4 4 6 8 5 4-1 5-5 2-7-4-3-13-1-27 1"/></svg>`;
const SIG_SVG = `<svg class="yb-sig" viewBox="0 0 64 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 17c6-9 11-12 12-9 1 3-7 9-4 10 3 1 11-8 14-7 2 1-4 7 0 7 4 0 10-6 13-5 2 1 1 4 5 4 4 0 9-3 14-4"/></svg>`;

const ybState = {
  dept: 'all',
  sort: 'roll',
  layout: 'collage',
  limit: PAGE_SIZE,
};

let cleanupBound = false;

function deptRank(d) {
  const i = DEPT_ORDER.indexOf(d);
  return i === -1 ? 99 : i;
}

function sortStudents(items, mode) {
  const copy = [...items];
  if (mode === 'name') return copy.sort((a, b) => a.name.localeCompare(b.name));
  return copy.sort((a, b) => deptRank(a.dept) - deptRank(b.dept) || a.roll.localeCompare(b.roll));
}

function openPortraitLightbox(items, idx) {
  openLightbox({
    items: items.map((s) => ({
      src: avatarSrc(s),
      alt: `Portrait of ${s.name}`,
      title: s.name,
      subtitle: `${s.roll} · ${deptName(s.dept)} · ACEM Batch ${CONFIG.batch}`,
      fallbackName: s.name,
      fallbackSrc: defaultAvatarForRoll(s.roll),
      studentId: s.id,
      footerHtml: `
        <button class="btn" data-lb-action="datasheet">Open Datasheet</button>
        <button class="btn primary" data-lb-action="gallery">View Gallery (${photosForStudent(s).length})</button>`,
    })),
    index: idx,
    onAction: (btn, item) => {
      closeLightbox(true);
      setState({
        modalId: item.studentId,
        gallery: btn.dataset.lbAction === 'gallery',
      });
    },
  });
}

function buildPills(list, activeDept) {
  const counts = new Map();
  for (const s of list) counts.set(s.dept, (counts.get(s.dept) || 0) + 1);
  const depts = [...counts.keys()].sort((a, b) => deptRank(a) - deptRank(b));
  return (
    `<button type="button" class="yb-pill ${activeDept === 'all' ? 'active' : ''}" data-yb-dept="all">All Majors</button>` +
    depts
      .map((d) => {
        const short = DEPT_META[d]?.short;
        const label = short ? `${d} (${short})` : d;
        return `<button type="button" class="yb-pill ${activeDept === d ? 'active' : ''}" data-yb-dept="${esc(d)}">${esc(label)}</button>`;
      })
      .join('')
  );
}

function cardOrnamentHtml(variant) {
  if (variant === 0) {
    return '<span class="yb-tape yb-tape-top" aria-hidden="true"></span><span class="yb-clip" aria-hidden="true"></span>';
  }
  if (variant === 1) {
    return '<span class="yb-tape yb-tape-diag" aria-hidden="true"></span><span class="yb-clip yb-clip-lg" aria-hidden="true"></span>';
  }
  return '<span class="yb-tape yb-tape-washi" aria-hidden="true"></span>';
}

function scrapAttachmentHtml(s, variant, meta) {
  const pics = photosForStudent(s).map((p) => p.src);
  if (variant === 0) {
    const thumb = pics[0];
    const cap = s.labPartner ? 'Best lab partner!' : VARIANT_CAPTIONS[0];
    return `
      <button type="button" class="yb-mini-polaroid" data-yb-modal="${s.id}" data-gallery="1" title="Open ${esc(s.name)}'s gallery">
        <span class="yb-mini-img">${thumb ? `<img src="${esc(thumb)}" alt="" loading="lazy" />` : '<span class="yb-photo-empty">No photo yet</span>'}</span>
        <span class="yb-mini-cap">${esc(cap)}</span>
      </button>`;
  }
  if (variant === 1) {
    const badge = s.specialization || meta.badge || VARIANT_CAPTIONS[1];
    return `
      <div class="yb-mini-codecard" aria-hidden="true">
        <span class="yb-code-lines"></span>
        <span class="yb-mini-cap">${esc(badge)}</span>
      </div>`;
  }
  return `
    <button type="button" class="yb-mini-strip" data-yb-modal="${s.id}" data-gallery="1" title="Open ${esc(s.name)}'s gallery">
      <span class="yb-strip-frames">
        ${pics.length ? pics.slice(0, 2).map((src) => `<img src="${esc(src)}" alt="" loading="lazy" />`).join('') : '<span class="yb-photo-empty">No photo yet</span>'}
      </span>
      <span class="yb-mini-cap">${esc(VARIANT_CAPTIONS[2])}</span>
    </button>`;
}

function updateHeroStats(page) {
  const el = page.querySelector('#yb-hero-stats');
  if (!el) return;
  const totalPhotos = allPhotos().length;
  const notesCount = totalNotes();
  const pinnedTotal = totalPhotos + notesCount;
  el.innerHTML = `
    <span>${students.length} Classmates</span>
    <span class="yb-dot" aria-hidden="true">·</span>
    <span>${DEPT_ORDER.length} Departments</span>
    <span class="yb-dot" aria-hidden="true">·</span>
    <span>${notesCount.toLocaleString()} Yearbook Notes</span>
    <span class="yb-dot" aria-hidden="true">·</span>
    <span>${pinnedTotal.toLocaleString()} Memories Pinned</span>`;
}

function renderResults(page, list) {
  const deptsInList = new Set(list.map((s) => s.dept));
  if (ybState.dept !== 'all' && !deptsInList.has(ybState.dept)) {
    ybState.dept = 'all';
  }

  const filtered = ybState.dept === 'all' ? list : list.filter((s) => s.dept === ybState.dept);
  const sorted = sortStudents(filtered, ybState.sort);
  const visible = sorted.slice(0, ybState.limit);
  const remaining = sorted.length - visible.length;
  const isCollage = ybState.layout === 'collage';

  updateHeroStats(page);
  page.querySelector('#yb-pills').innerHTML = buildPills(list, ybState.dept);
  page.querySelector('#yb-count').textContent = `Showing ${visible.length} of ${sorted.length} classmates`;
  page.querySelectorAll('[data-yb-sort]').forEach((b) => {
    b.classList.toggle('active', b.dataset.ybSort === ybState.sort);
  });
  page.querySelectorAll('[data-yb-layout]').forEach((b) => {
    b.classList.toggle('active', b.dataset.ybLayout === ybState.layout);
  });

  const results = page.querySelector('#yb-results');
  results.innerHTML = sorted.length
    ? `<div class="yb-grid ${isCollage ? 'is-collage' : 'is-grid'}">
        ${visible
          .map((s, idx) => {
            const notes = notesFor(s.id).length;
            const galleryCount = photosForStudent(s).length;
            const variant = idx % 3;
            const meta = DEPT_META[s.dept] || { room: `${s.dept} · Batch ${CONFIG.batch}`, badge: 'Batch 2081' };
            const tagline = s.quote
              ? `“${s.quote}”`
              : s.project
                ? `Project: ${s.project}`
                : s.specialization
                  ? s.specialization
                  : `“${deptName(s.dept)} · ACEM Batch ${CONFIG.batch}”`;

            return `
              <article class="yb-card yb-v-${variant}" data-yb-card="${s.id}">
                ${isCollage ? cardOrnamentHtml(variant) : ''}
                <div class="yb-photo-wrap">
                  <button type="button" class="yb-photo" data-yb-photo="${idx}" aria-label="Preview portrait of ${esc(s.name)}">
                    ${avatarImg(s)}
                    <span class="yb-room-chip">${ROOM_CHIP_SVG}<span>${esc(meta.room)}</span></span>
                  </button>
                  ${isCollage ? scrapAttachmentHtml(s, variant, meta) : ''}
                </div>
                <div class="yb-body">
                  <div class="yb-head">
                    <h3>${esc(s.name)}</h3>
                    <p class="yb-meta">${esc(s.roll)} · ${esc(deptName(s.dept))}</p>
                  </div>
                  <div class="yb-quote-row">
                    <p class="yb-quote">${esc(tagline)}</p>
                    ${isCollage && variant === 0 ? SIG_SVG : ''}
                  </div>
                  <div class="yb-foot">
                    <span class="yb-stats">
                      <span>${PHOTO_STAT_SVG} ${galleryCount} Photos</span>
                      <span class="yb-stat-dot" aria-hidden="true">·</span>
                      <span>${NOTE_STAT_SVG} ${notes} ${notes === 1 ? 'Note' : 'Notes'}</span>
                    </span>
                    <div class="yb-foot-btns">
                      <button type="button" class="yb-sign-btn" data-yb-note="${s.id}" title="Sign yearbook" aria-label="Leave a note for ${esc(s.name)}">✎</button>
                      <button type="button" class="yb-view-btn" data-yb-modal="${s.id}" data-gallery="0">View Yearbook ✍</button>
                    </div>
                  </div>
                </div>
              </article>`;
          })
          .join('')}
      </div>
      ${
        remaining > 0
          ? `<div class="vault-more">
              <button type="button" class="btn primary" data-yb-more>Show More (${Math.min(PAGE_SIZE, remaining)} of ${remaining} left)</button>
              <button type="button" class="btn" data-yb-all>Show All (${sorted.length})</button>
            </div>`
          : ''
      }`
    : `<div class="empty"><b>No matching classmate</b><p>Try a name, roll number, or major (BCT, BEI, BCE, BEL).</p></div>`;

  results._sorted = sorted;
}

export function renderYearbook(root, list = students, query = '') {
  if (!cleanupBound) {
    cleanupBound = true;
    subscribe((st) => {
      if (st.mode !== 'class' || st.view !== 'yearbook') closeLightbox(true);
    });
  }

  let page = root.querySelector('.yb-page');
  if (!page) {
    root.innerHTML = `
      <div class="page yb-page">
        <div class="yb-ambient" aria-hidden="true">
          <span class="yb-grid-patch tl"></span>
          <span class="yb-grid-patch tr"></span>
          <span class="yb-grid-patch bl"></span>
          <span class="yb-corner-tape"></span>
        </div>

        <header class="yb-hero">
          <div class="yb-title-row">
            ${FLOURISH_SVG}
            <h2 class="yb-title">The Class of ’81</h2>
            <span class="yb-flourish-flip">${FLOURISH_SVG}</span>
          </div>
          <p class="yb-subtitle">Faces that defined our journey. Moments that became memories. Click a card to sign their yearbook.</p>
          <div id="yb-hero-stats" class="yb-hero-stats"></div>
        </header>

        <div class="yb-toolbar">
          <label class="yb-search">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>
            <input id="yb-search-input" type="search" placeholder="Find a classmate by name, roll, or nickname..." autocomplete="off" />
          </label>
          <div class="yb-pills" id="yb-pills" role="group" aria-label="Filter yearbook by major"></div>
        </div>

        <div class="yb-subbar">
          <span id="yb-count" class="yb-count"></span>
          <div class="yb-sub-controls">
            <div class="yb-seg" role="group" aria-label="Sort yearbook">
              <button type="button" class="yb-seg-btn" data-yb-sort="roll">Sort by Roll No.</button>
              <button type="button" class="yb-seg-btn" data-yb-sort="name">Name A–Z</button>
            </div>
            <span class="yb-sub-sep" aria-hidden="true"></span>
            <div class="yb-seg" role="group" aria-label="Yearbook card layout">
              <button type="button" class="yb-seg-btn" data-yb-layout="grid">⊞ Grid View</button>
              <button type="button" class="yb-seg-btn" data-yb-layout="collage">◫ Collage View</button>
            </div>
          </div>
        </div>

        <div id="yb-results"></div>
      </div>`;

    page = root.querySelector('.yb-page');

    const input = page.querySelector('#yb-search-input');
    input.addEventListener('input', (e) => {
      ybState.limit = PAGE_SIZE;
      setState({ query: e.target.value });
    });

    page.addEventListener('click', (e) => {
      const deptBtn = e.target.closest('[data-yb-dept]');
      if (deptBtn) {
        ybState.dept = deptBtn.dataset.ybDept;
        ybState.limit = PAGE_SIZE;
        renderResults(page, page._lastList || list);
        return;
      }

      const sortBtn = e.target.closest('[data-yb-sort]');
      if (sortBtn) {
        ybState.sort = sortBtn.dataset.ybSort;
        renderResults(page, page._lastList || list);
        return;
      }

      const layoutBtn = e.target.closest('[data-yb-layout]');
      if (layoutBtn) {
        ybState.layout = layoutBtn.dataset.ybLayout;
        renderResults(page, page._lastList || list);
        return;
      }

      if (e.target.closest('[data-yb-more]')) {
        ybState.limit += PAGE_SIZE;
        renderResults(page, page._lastList || list);
        return;
      }

      if (e.target.closest('[data-yb-all]')) {
        ybState.limit = (page._lastList || list).length;
        renderResults(page, page._lastList || list);
        return;
      }

      const photoBtn = e.target.closest('[data-yb-photo]');
      if (photoBtn) {
        const sorted = page.querySelector('#yb-results')._sorted || [];
        const idx = Number(photoBtn.dataset.ybPhoto);
        if (idx >= 0 && idx < sorted.length) {
          openPortraitLightbox(sorted, idx);
        }
        return;
      }

      const modalBtn = e.target.closest('[data-yb-modal]');
      if (modalBtn) {
        setState({
          modalId: Number(modalBtn.dataset.ybModal),
          gallery: modalBtn.dataset.gallery === '1',
        });
        return;
      }

      const noteBtn = e.target.closest('[data-yb-note]');
      if (noteBtn) {
        setState({ noteId: Number(noteBtn.dataset.ybNote) });
        return;
      }

      const card = e.target.closest('[data-yb-card]');
      if (card) {
        setState({ modalId: Number(card.dataset.ybCard), gallery: false });
      }
    });
  }

  const input = page.querySelector('#yb-search-input');
  const targetVal = query || getState().query || '';
  if (input && input.value !== targetVal && document.activeElement !== input) {
    input.value = targetVal;
  }

  page._lastList = list;
  renderResults(page, list);
}
