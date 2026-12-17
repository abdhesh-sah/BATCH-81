import { CONFIG } from '../config.js';
import {
  journeyPhotoId,
  loadJourneyPhotos,
  journeyPhotoStatus,
  onJourneyPhotosChange,
  removeJourneyPhoto,
  resolveMilestonePhoto,
  selectableJourneyPhotos,
  setJourneyPhoto,
} from '../lib/journeyPhotoStore.js';
import { ALBUMS, allPhotos, loadPhotos, onPhotosChange, photoStatus, uploadPhoto } from '../lib/photoStore.js';
import { REMOTE } from '../lib/supabase.js';
import { getState, setState } from '../state.js';
import { esc, $, $$ } from '../utils/dom.js';
import { ALLOWED_IMAGE_ACCEPT, formatBytes, MAX_RAW_BYTES, MAX_UPLOAD_BYTES, validateImageFile } from '../utils/imageCompress.js';
import { openLightbox } from '../utils/lightbox.js';
import { avatarImg, students } from '../utils/students.js';
import { showTooltip, scheduleHide, hideTooltip } from './tooltip.js';

const MILESTONES = [
  {
    id: '2081',
    year: '2081',
    yearLabel: 'First Year',
    title: 'The First Hello',
    titleSub: '2081 — Semester 1',
    tag: 'ORIENTATION & FRESHMAN WEEK',
    story:
      '“Do you know where the electronics lab is?” That was the question that started it all. We walked in lost, nervous, and carrying way too many bags — unsure we’d ever learn everyone’s name.',
    caption: 'First day on campus · Nov 2081',
    location: 'Block A · Room 204 first lecture',
    marginTop: 'We were so young!',
    marginBot: 'Orientation day',
    sticky: 'Remember when we got lost in Block C?',
    bw: false,
  },
  {
    id: '2082',
    year: '2082',
    yearLabel: 'Second Year',
    title: 'First Lab Viva & Welcomes',
    titleSub: '2082 — Semesters 3 & 4',
    tag: 'LAB VIVA & HOSTING JUNIORS',
    story:
      'It was our turn to roll out the welcome mat. We planned, rehearsed, and stayed up way too late — all so our juniors could have a night to remember. Turns out, hosting is harder than attending.',
    caption: 'Welcoming the new batch · 2082',
    location: 'Block B · Lab 102 & Auditorium',
    marginTop: 'First Lab Viva!',
    marginBot: 'Backbench prep',
    sticky: 'Who forgot the lab manual again?',
    bw: true,
  },
  {
    id: '2083',
    year: '2083',
    yearLabel: 'Third Year',
    title: 'Solder Smoke & Late Labs',
    titleSub: '2083 — Semesters 5 & 6',
    tag: 'HARDWARE, CODE & MIDNIGHT COFFEE',
    story:
      'Breadboards, oscilloscopes, and midnight debugging sessions before viva morning. Somewhere between tangled jumper wires and shared tea breaks, lab partners became lifelong friends.',
    caption: 'Late-night lab builds · 2083',
    location: 'Electronics Bench & Canteen',
    marginTop: '2 AM debugging',
    marginBot: 'Tea at canteen',
    sticky: 'Wait—it finally compiled!',
    bw: false,
  },
  {
    id: '2084',
    year: '2084',
    yearLabel: 'Fourth Year',
    title: 'Projects, Trips & Memories',
    titleSub: '2084 — Semesters 7 & 8',
    tag: 'CAPSTONE DEMOS & FIELD TRIPS',
    story:
      'From group project demos and hackathon sprints to spontaneous photos after final exams — every semester added another chapter we promised we would never let fade.',
    caption: 'Unforgettable semesters · 2084',
    location: 'Block C Studio & Project Hall',
    marginTop: 'Demo day sprint!',
    marginBot: 'Field trip memories',
    sticky: 'One more group photo before viva!',
    bw: false,
  },
  {
    id: '2085',
    year: '2085',
    yearLabel: 'Graduation',
    title: 'Ready for What’s Next',
    titleSub: '2085 — ACEM Batch 2081',
    tag: 'FOREVER BATCH 2081',
    story:
      `${students.length} stories, shared classrooms, and one unforgettable ACEM Batch 2081 across BCT, BEI, BCE, and BEL. Wherever our paths lead next, these memories stay with us.`,
    caption: 'Batch 2081 forever · 2085',
    location: 'BCT · BEI · BCE · BEL',
    marginTop: 'We made it!',
    marginBot: 'Class of ’81',
    sticky: 'Stay in touch, everyone!',
    bw: false,
  },
];

const LAUREL_SVG = `<svg class="jt-laurel" viewBox="0 0 116 90" aria-hidden="true" fill="none"><path d="M28 74c-11-9-17-22-17-36 0-10 3-18 8-25M88 74c11-9 17-22 17-36 0-10-3-18-8-25" stroke="#b5945b" stroke-width="1.5" stroke-linecap="round"/><g fill="#c8ab73" opacity="0.88"><ellipse cx="14" cy="52" rx="6" ry="3" transform="rotate(-32 14 52)"/><ellipse cx="11" cy="39" rx="6" ry="3" transform="rotate(-12 11 39)"/><ellipse cx="14" cy="26" rx="6" ry="3" transform="rotate(14 14 26)"/><ellipse cx="21" cy="63" rx="6" ry="3" transform="rotate(-48 21 63)"/><ellipse cx="102" cy="52" rx="6" ry="3" transform="rotate(32 102 52)"/><ellipse cx="105" cy="39" rx="6" ry="3" transform="rotate(12 105 39)"/><ellipse cx="102" cy="26" rx="6" ry="3" transform="rotate(-14 102 26)"/><ellipse cx="95" cy="63" rx="6" ry="3" transform="rotate(48 95 63)"/></g></svg>`;

const VINE_LEAVES_SVG = `<svg class="jt-vine-leaves" viewBox="0 0 44 120" aria-hidden="true" fill="none"><path d="M22 30c-7-3-12-8-14-14 6 1 11 5 14 14zM22 65c7-3 12-8 14-14-6 1-11 5-14 14zM22 98c-7-3-12-8-14-14 6 1 11 5 14 14z" fill="#c6ab77" opacity="0.55" stroke="#a68852" stroke-width="0.9"/></svg>`;

const TICKET_DOODLE_SVG = `<svg class="jt-doodle-svg" viewBox="0 0 56 36" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="4" y="5" width="48" height="26" rx="3"/><path d="M16 5v26M23 13h22M23 19h16M23 24h10"/></svg>`;

const CURVED_ARROW_SVG = `<svg class="jt-arrow-svg" viewBox="0 0 46 28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6c14-4 26 2 36 14M33 21l8-1-2-8"/></svg>`;

const LOCATION_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4" width="14" height="12" rx="2"/><path d="M7 9h6M7 12h4"/></svg>`;

/** One Yearbook (used by Yearbook View and search matches). */
export const YearbookHTML = (s, dim) => `
  <button class="Yearbook${dim ? ' dim' : ''}" data-id="${s.id}" aria-label="Open ${esc(s.name)}">
    <span class="Yearbook-avatar">${avatarImg(s)}</span>
    <span class="Yearbook-name">${esc(s.name)}</span>
    <span class="Yearbook-tag ${s.dept === 'INFO' ? 'info' : 'BEI'}">[${esc(s.dept)}]</span>
  </button>`;

export function bindYearbooks(root) {
  root.addEventListener('click', (e) => {
    const d = e.target.closest('.Yearbook'); if (!d) return;
    hideTooltip();
    setState({ modalId: Number(d.dataset.id), gallery: false });
  });
  root.addEventListener('mouseover', (e) => {
    const d = e.target.closest('.Yearbook'); if (!d || d.contains(e.relatedTarget)) return;
    showTooltip(Number(d.dataset.id), d);
  });
  root.addEventListener('mouseout', (e) => {
    const d = e.target.closest('.Yearbook'); if (!d || d.contains(e.relatedTarget)) return;
    scheduleHide();
  });
}

const jtState = { args: null, bound: false };

export function renderJourney(root, list = students, query = '') {
  jtState.args = [root, list, query];
  if (!jtState.bound) {
    jtState.bound = true;
    const refresh = () => {
      if (getState().mode === 'class' && document.body.dataset.view === 'journey' && jtState.args) {
        renderJourney(...jtState.args);
      }
    };
    onPhotosChange(refresh);
    onJourneyPhotosChange(refresh);
  }
  const cleanQuery = query.trim();
  const user = getState().user;
  const isAdmin = REMOTE && Boolean(user?.isAdmin);
  const catalog = allPhotos();
  const resolvedPhotos = MILESTONES.map((m) => resolveMilestonePhoto(m, catalog, { remote: REMOTE, user }));
  const photoLoad = photoStatus();
  const journeyLoad = journeyPhotoStatus();
  const loadErrors = [
    photoLoad.status === 'error' ? photoLoad.error : '',
    journeyLoad.status === 'error' ? journeyLoad.error : '',
  ].filter(Boolean);

  const searchBanner = cleanQuery
    ? `<section class="jt-search-results">
        <div class="jt-search-head">
          <span>MATCHING CLASSMATES (${list.length})</span>
          <button type="button" class="jt-link-btn" data-jump-view="yearbook">Open in Yearbook →</button>
        </div>
        ${
          list.length
            ? `<div class="jt-search-grid">${list.slice(0, 8).map((s) => YearbookHTML(s, false)).join('')}</div>`
            : `<p class="jt-search-empty">No matching classmate for “${esc(cleanQuery)}”.</p>`
        }
      </section>`
    : '';

  root.innerHTML = `
    <div class="jt-wrap">
      <div class="jt-ambient" aria-hidden="true">
        <span class="jt-grid-patch tr"></span>
        <span class="jt-grid-patch bl"></span>
        <svg class="jt-compass-ring" viewBox="0 0 180 180">
          <circle cx="90" cy="90" r="68" fill="none" stroke="currentColor" stroke-width="1"/>
          <circle cx="90" cy="90" r="52" fill="none" stroke="currentColor" stroke-width="0.9" stroke-dasharray="4 4"/>
          <path d="M90 10v160M10 90h160" stroke="currentColor" stroke-width="0.8"/>
        </svg>
      </div>

      <header class="jt-hero">
        <h1 class="jt-title">The Journey: <span class="jt-title-years">2081–2085</span></h1>
        <p class="jt-subtitle">Four years of shared struggles, late-night code, lab explosions, field trips, and friendships that lasted beyond graduation.</p>
      </header>

      ${searchBanner}

      ${loadErrors.length
        ? `<div class="jt-load-error" role="alert">
            <p>${loadErrors.map((message) => esc(message)).join('<br />')}</p>
            <button type="button" class="btn" data-jt-retry>Retry</button>
          </div>`
        : ''}

      <div class="jt-timeline">
        <div class="jt-spine" aria-hidden="true"></div>
        ${MILESTONES.map((m, idx) => {
          const photoLeft = idx % 2 === 0;
          const groupAvatars = students.slice(idx * 4, idx * 4 + 4);
          const photo = resolvedPhotos[idx];
          const imgSrc = photo?.src || '';

          const polaroid = `
            <div class="jt-col jt-polaroid-col ${photoLeft ? 'is-left' : 'is-right'}">
              <div class="jt-margin-notes" aria-hidden="true">
                <span class="jt-hand-note top">${esc(m.marginTop)}</span>
                ${CURVED_ARROW_SVG}
                <span class="jt-hand-note bot">${esc(m.marginBot)}</span>
                ${TICKET_DOODLE_SVG}
              </div>

              <div class="jt-polaroid-stage">
                <button type="button" class="jt-polaroid ${photoLeft ? 'tilt-l' : 'tilt-r'}" ${imgSrc ? `data-jt-photo="${idx}" aria-label="Preview ${esc(m.caption)}"` : 'disabled aria-label="No photo yet"'}>
                  <span class="jt-tape-top" aria-hidden="true"></span>
                  <span class="jt-clip" aria-hidden="true"></span>
                  <span class="jt-washi-corner" aria-hidden="true"></span>
                  <span class="jt-photo-frame">
                    ${imgSrc
                      ? `<img class="${m.bw ? 'is-bw' : ''}" data-photo-id="${esc(photo.id)}" src="${esc(imgSrc)}" alt="${esc(m.caption)}" loading="lazy" />`
                      : '<span class="jt-photo-empty">No photo yet</span>'}
                  </span>
                  <span class="jt-caption">${esc(m.caption)}</span>
                </button>
                <div class="jt-mini-polaroid" aria-hidden="true">
                  ${imgSrc
                    ? `<img data-photo-id="${esc(photo.id)}" src="${esc(imgSrc)}" alt="" loading="lazy" />`
                    : '<span class="jt-mini-empty"></span>'}
                </div>
              </div>
              ${isAdmin ? `<button type="button" class="btn jt-change-photo-btn" data-jt-change="${esc(m.id)}">Change photo</button>` : ''}
            </div>`;

          const storyCard = `
            <div class="jt-col jt-story-col ${photoLeft ? 'is-right' : 'is-left'}">
              <article class="jt-story-card">
                <span class="jt-card-tape" aria-hidden="true"></span>
                <h3>${esc(m.title)} <span>(${esc(m.titleSub)})</span></h3>
                <span class="jt-tag">${esc(m.tag)}</span>
                <p class="jt-story-text">${esc(m.story)}</p>
                <div class="jt-card-foot">
                  <span class="jt-loc">${LOCATION_SVG}<span>${esc(m.location)}</span></span>
                  <button type="button" class="jt-avatars-btn" data-jump-view="roster" title="Visit classrooms">
                    <span class="jt-avatar-stack">
                      ${groupAvatars.map((s) => avatarImg(s, 'jt-mini-av')).join('')}
                    </span>
                    <span class="jt-more-txt">Visit classmates</span>
                  </button>
                </div>
              </article>
              <span class="jt-sticky" aria-hidden="true">
                <span class="jt-pin"></span>
                ${esc(m.sticky)}
              </span>
            </div>`;

          return `
            <article class="jt-item ${photoLeft ? 'photo-left' : 'photo-right'}">
              <div class="jt-year">
                ${LAUREL_SVG}
                <div class="jt-year-seal">
                  <b>${esc(m.year)}</b>
                  <small>${esc(m.yearLabel)}</small>
                </div>
              </div>
              <div class="jt-spine-ornaments" aria-hidden="true">
                <span class="jt-spine-dot"></span>
                ${VINE_LEAVES_SVG}
              </div>
              <div class="jt-row">
                ${photoLeft ? polaroid + storyCard : storyCard + polaroid}
              </div>
            </article>`;
        }).join('')}
      </div>

      <footer class="jt-footer">
        <span class="jt-badge">CONTINUE EXPLORING</span>
        <div class="jt-footer-actions">
          <button type="button" class="jt-cta primary" data-jump-view="yearbook">Explore Yearbook (${students.length})</button>
          <button type="button" class="jt-cta" data-jump-view="roster">Enter Classrooms</button>
          <button type="button" class="jt-cta" data-jump-view="vault">Open Batch Media Vault</button>
          <button type="button" class="jt-cta" data-jump-view="wall">Read The Wall</button>
        </div>
      </footer>
    </div>`;

  const wrap = root.querySelector('.jt-wrap');
  wrap.addEventListener('click', (e) => {
    if (e.target.closest('[data-jt-retry]')) {
      loadPhotos(true);
      loadJourneyPhotos(true);
      return;
    }

    const changeBtn = e.target.closest('[data-jt-change]');
    if (changeBtn) {
      const milestone = MILESTONES.find((m) => m.id === changeBtn.dataset.jtChange);
      if (milestone) openJourneyPhotoModal(milestone);
      return;
    }

    const photoBtn = e.target.closest('[data-jt-photo]');
    if (photoBtn) {
      const clickedIdx = Number(photoBtn.dataset.jtPhoto);
      const withPhotos = MILESTONES
        .map((m, i) => ({ m, photo: resolvedPhotos[i] }))
        .filter((entry) => entry.photo?.src);
      const lbIdx = withPhotos.findIndex((entry) => entry.m === MILESTONES[clickedIdx]);
      if (lbIdx >= 0) {
        openLightbox({
          items: withPhotos.map(({ m, photo }) => ({
            src: photo.src,
            alt: m.caption,
            title: `${m.year} — ${m.title}`,
            subtitle: m.caption,
          })),
          index: lbIdx,
        });
      }
      return;
    }

    const jumpBtn = e.target.closest('[data-jump-view]');
    if (jumpBtn) {
      setState({ view: jumpBtn.dataset.jumpView });
    }
  });
}

function openJourneyPhotoModal(milestone) {
  if (!REMOTE || !getState().user?.isAdmin) return;
  const host = $('#journey-photo-root') ?? Object.assign(document.body.appendChild(document.createElement('div')), { id: 'journey-photo-root' });
  const currentPhotoId = journeyPhotoId(milestone.id);
  const candidates = selectableJourneyPhotos(milestone.year, allPhotos());
  const defaultAlbum = ALBUMS.find((a) => a.year === milestone.year) || ALBUMS[0];
  let chosenFile = null;
  let busy = false;

  host.innerHTML = `
    <div class="backdrop auth-backdrop" data-jp-close>
      <div class="auth-card hub-modal-wide" role="dialog" aria-modal="true" aria-labelledby="jp-title">
        <button type="button" class="close" data-jp-close aria-label="Close">✕</button>
        <h3 id="jp-title">Journey Photo — ${esc(milestone.year)} (${esc(milestone.title)})</h3>
        <p class="auth-sub">Pick an existing Public photo from ${esc(milestone.year)}, or upload a new Public photo for this milestone.</p>

        <div class="jp-section">
          <strong class="jp-label">Existing Public Photos (${esc(milestone.year)})</strong>
          ${
            candidates.length
              ? `<div class="jp-picker-grid">
                  ${candidates.map((p) => `
                    <button type="button" class="jp-pick-item ${p.id === currentPhotoId ? 'is-selected' : ''}" data-jp-pick="${esc(p.id)}">
                      <img src="${esc(p.src)}" alt="${esc(p.title)}" loading="lazy" />
                      <span>${esc(p.title)}</span>
                      <small>${esc(p.ownerStudent?.name || p.ownerRoll)}</small>
                    </button>
                  `).join('')}
                </div>`
              : `<p class="jp-empty-note">No public photos from ${esc(milestone.year)} yet. Upload one below.</p>`
          }
        </div>

        <form id="jp-upload-form" class="jp-upload-form">
          <strong class="jp-label">Or Upload a New Public Photo (${esc(milestone.year)})</strong>
          <div class="pe-grid">
            <div>
              <label for="jp-file">Choose Image (max ${formatBytes(MAX_RAW_BYTES)} raw · ${formatBytes(MAX_UPLOAD_BYTES)} uploaded)</label>
              <input id="jp-file" type="file" accept="${ALLOWED_IMAGE_ACCEPT}" />
            </div>
            <div>
              <label for="jp-photo-title">Memory Title *</label>
              <input id="jp-photo-title" name="title" maxlength="120" required value="${esc(`${milestone.year} — ${milestone.title}`)}" />
            </div>
          </div>
          <p class="form-error" id="jp-err" role="alert"></p>
          <div class="hub-modal-actions">
            ${currentPhotoId ? '<button type="button" class="btn um-danger-btn" data-jp-remove>Remove photo</button>' : ''}
            <button type="button" class="btn" data-jp-close>Cancel</button>
            <button type="submit" class="btn primary">Upload &amp; Use Photo</button>
          </div>
        </form>
      </div>
    </div>`;

  const close = () => {
    document.removeEventListener('keydown', onKey);
    host.innerHTML = '';
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);

  const errEl = $('#jp-err', host);
  const setBusy = (nextBusy) => {
    busy = nextBusy;
    host.querySelectorAll('button').forEach((b) => { b.disabled = nextBusy; });
  };

  host.querySelectorAll('[data-jp-close]').forEach((el) =>
    el.addEventListener('click', (e) => { if (!busy && (e.target === el || el.tagName === 'BUTTON')) close(); })
  );

  host.querySelectorAll('[data-jp-pick]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      if (busy) return;
      errEl.textContent = '';
      setBusy(true);
      try {
        await setJourneyPhoto(milestone.id, btn.dataset.jpPick);
        close();
      } catch (ex) {
        setBusy(false);
        errEl.textContent = ex.message;
      }
    })
  );

  $('[data-jp-remove]', host)?.addEventListener('click', async () => {
    if (busy) return;
    errEl.textContent = '';
    setBusy(true);
    try {
      await removeJourneyPhoto(milestone.id);
      close();
    } catch (ex) {
      setBusy(false);
      errEl.textContent = ex.message;
    }
  });

  const fileInput = $('#jp-file', host);
  fileInput?.addEventListener('change', () => {
    const file = fileInput.files?.[0] || null;
    if (!file) { chosenFile = null; return; }
    try {
      validateImageFile(file);
      chosenFile = file;
      errEl.textContent = '';
    } catch (ex) {
      chosenFile = null;
      fileInput.value = '';
      errEl.textContent = ex.message;
    }
  });

  $('#jp-upload-form', host)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    errEl.textContent = '';
    if (!chosenFile) { errEl.textContent = 'Select an image file to upload.'; return; }
    const title = String(new FormData(e.currentTarget).get('title') || '').trim();
    if (!title) { errEl.textContent = 'Give this memory photo a short title.'; return; }

    setBusy(true);
    try {
      const uploaded = await uploadPhoto({
        file: chosenFile,
        title,
        caption: milestone.caption,
        albumId: defaultAlbum.id,
        tag: defaultAlbum.tag,
        year: milestone.year,
        visibility: 'public',
      });
      await setJourneyPhoto(milestone.id, uploaded.id);
      close();
    } catch (ex) {
      setBusy(false);
      errEl.textContent = ex.message;
    }
  });
}

/** Kept for compatibility with resize/font-load hooks in main.js. */
export function drawTraces(root) {
  const canvas = $('#journey-canvas', root);
  if (!canvas) return;
  $$('.journey-traces', canvas);
}
