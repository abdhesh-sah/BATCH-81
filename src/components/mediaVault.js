import {
  ALBUMS,
  allPhotos,
  deletePhoto,
  loadPhotos,
  onPhotosChange,
  photoStatus,
  TAG_LIST,
  updatePhoto,
  YEAR_META,
} from '../lib/photoStore.js';
import {
  bookmarkedIds,
  isReacted,
  onReactionsChange,
  reactionCount,
  toggleReaction,
} from '../lib/reactionsStore.js';
import { REMOTE } from '../lib/supabase.js';
import { getState, setState, subscribe } from '../state.js';
import { $, esc } from '../utils/dom.js';
import { closeLightbox, openLightbox } from '../utils/lightbox.js';
import { avatarImg, benchLabel, byRoll, DEPT_ORDER, students } from '../utils/students.js';
import { wallStoryCount } from './wall.js';

const GRID_PAGE_SIZE = 48;
const STUDENT_PAGE_SIZE = 24;
const TIMELINE_YEAR_PREVIEW = 8;

const FLOURISH_SVG = `<svg class="vault-flourish" viewBox="0 0 110 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"><path d="M108 12c-22 0-40-8-64-8-12 0-21 5-21 10.5 0 4.5 4.5 6.5 9 5.5 4.5-1 5.5-5.5 2-7.5-4.5-3-14.5-1-31 1.5"/></svg>`;

const FILM_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 8h4M3 12h18M3 16h4M17 8h4M17 16h4"/></svg>`;
const USERS_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;
const CAMERA_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`;
const COMMENT_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`;
const GRID_ICON = `<svg viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="2" width="5.5" height="5.5" rx="1"/><rect x="10.5" y="2" width="5.5" height="5.5" rx="1"/><rect x="2" y="10.5" width="5.5" height="5.5" rx="1"/><rect x="10.5" y="10.5" width="5.5" height="5.5" rx="1"/></svg>`;
const CAL_ICON = `<svg viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="2.5" y="3.5" width="13" height="12" rx="1.8"/><path d="M6 2v3M12 2v3M2.5 7.5h13"/></svg>`;
const SHUFFLE_ICON = `<svg viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5h3.5l3 4 3.5 4H16M13.5 10.5 16 13l-2.5 2.5M2 13h3.5l1.6-2.1M10.9 6.6 12 5h4M13.5 2.5 16 5l-2.5 2.5"/></svg>`;

const vaultState = {
  dept: 'all',
  tag: 'all',
  scope: 'all', // 'all' | 'uploads' | 'saved' | 'mine'
  albumId: null,
  tagsOpen: false,
  mode: 'grid', // 'grid' | 'students' | 'timeline' | 'albums'
  limit: GRID_PAGE_SIZE,
  studentLimit: STUDENT_PAGE_SIZE,
  expandedYears: new Set(),
  shuffledIds: null,
  args: null,
};

let cleanupBound = false;

function shuffleArray(items) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function orderedPhotos() {
  const catalog = allPhotos();
  if (!vaultState.shuffledIds) {
    // Live uploads first, then featured static campus photos interleaved near top
    const live = catalog.filter((p) => p.source !== 'static');
    const featured = catalog.filter((p) => p.source === 'static' && p.featured);
    const rest = catalog.filter((p) => p.source === 'static' && !p.featured);
    const merged = [...rest];
    featured.forEach((item, i) => {
      merged.splice(Math.min(i * 2, merged.length), 0, item);
    });
    return [...live, ...merged];
  }
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const live = catalog.filter((p) => p.source !== 'static' && !vaultState.shuffledIds.includes(p.id));
  const ordered = vaultState.shuffledIds.map((id) => byId.get(id)).filter(Boolean);
  return [...live, ...ordered];
}

function collectPhotos(list) {
  const allowed = new Set(list.map((s) => s.id));
  const savedSet = vaultState.scope === 'saved' ? bookmarkedIds('photo') : null;
  return orderedPhotos().filter((item) => {
    if (!allowed.has(item.student.id)) return false;
    if (vaultState.tag !== 'all' && item.tag !== vaultState.tag) return false;
    if (vaultState.albumId && item.album.id !== vaultState.albumId) return false;
    if (vaultState.scope === 'uploads' && item.source === 'static') return false;
    if (vaultState.scope === 'mine' && !item.mine) return false;
    if (savedSet && !savedSet.has(item.id)) return false;
    return true;
  });
}

function deptPillsHtml(list, allPhotosCount) {
  const counts = new Map();
  for (const s of list) counts.set(s.dept, (counts.get(s.dept) || 0) + 1);
  const depts = [...counts.keys()].sort((a, b) => {
    const ia = DEPT_ORDER.indexOf(a);
    const ib = DEPT_ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
  return (
    `<button type="button" class="vault-pill ${vaultState.dept === 'all' ? 'active' : ''}" data-vault-dept="all">All Memories (${allPhotosCount.toLocaleString()})</button>` +
    depts
      .map(
        (d) =>
          `<button type="button" class="vault-pill ${vaultState.dept === d ? 'active' : ''}" data-vault-dept="${esc(d)}">${esc(d)} (${counts.get(d)})</button>`
      )
      .join('')
  );
}

function cardOrnamentHtml(idx) {
  const slot = idx % 8;
  if (slot === 0) return '<span class="vault-tape vault-tape-tl" aria-hidden="true"></span>';
  if (slot === 1) return '<span class="vault-tape vault-tape-br" aria-hidden="true"></span>';
  if (slot === 5) return '<span class="vault-clip vault-clip-tl" aria-hidden="true"></span>';
  if (slot === 6) return '<span class="vault-tape vault-tape-tc-dark" aria-hidden="true"></span>';
  if (slot === 7) return '<span class="vault-clip vault-clip-tr" aria-hidden="true"></span>';
  return '';
}

function photoCardHtml(p, idx, user) {
  const liked = isReacted('photo', p.id, 'heart');
  const saved = isReacted('photo', p.id, 'bookmark');
  const hearts = reactionCount('photo', p.id, 0);
  const canDelete = p.source !== 'static' && (p.mine || user?.isAdmin);
  const canEdit = canDelete;
  const poster = p.ownerStudent || p.student;

  return `
    <article class="vault-card ${p.source !== 'static' ? 'is-live-photo' : ''}">
      ${cardOrnamentHtml(idx)}
      <button type="button" class="vault-thumb" data-open-lb="${idx}" aria-label="Preview ${esc(p.title)} from ${esc(poster.name)}">
        <img src="${esc(p.src)}" alt="${esc(p.title)} — ${esc(poster.name)}" loading="lazy" decoding="async" />
        <span class="vault-tag">${esc(p.badge)}</span>
        ${p.visibility === 'batch' ? '<span class="vault-vis-chip" title="Visible to signed-in Batch 2081 students only">🔒 Batch</span>' : ''}
        <span class="vault-zoom-hint" aria-hidden="true">Preview</span>
      </button>
      <div class="vault-card-row">
        <button type="button" class="vault-meta" data-open-student="${poster.id}" data-gallery="1">
          <span class="vault-meta-text">
            <b>${esc(p.title)}</b>
            <small>Posted by ${esc(poster.name)} (${esc(poster.dept)})</small>
          </span>
        </button>
        <div class="vault-card-reacts">
          <button type="button" class="vault-mini-act ${liked ? 'is-on' : ''}" data-photo-heart="${esc(p.id)}" aria-label="Like photo" title="Like">♥${hearts ? ` ${hearts}` : ''}</button>
          <button type="button" class="vault-mini-act ${saved ? 'is-on' : ''}" data-photo-save="${esc(p.id)}" aria-label="Save photo" title="Save to bookmarks">★</button>
          ${canEdit ? `<button type="button" class="vault-mini-act" data-photo-edit="${esc(p.id)}" aria-label="Edit photo metadata" title="Edit photo">✎</button>` : ''}
          ${canDelete ? `<button type="button" class="vault-mini-act is-del" data-photo-del="${esc(p.id)}" aria-label="Delete uploaded photo" title="Delete photo">✕</button>` : ''}
        </div>
      </div>
    </article>`;
}

function buildLbFooter(item, user) {
  const liked = isReacted('photo', item.id, 'heart');
  const saved = isReacted('photo', item.id, 'bookmark');
  const hearts = reactionCount('photo', item.id, 0);
  const canDelete = item.source !== 'static' && (item.mine || user?.isAdmin);
  const canEdit = canDelete;
  return `
    <button type="button" class="btn ${liked ? 'primary' : ''}" data-lb-action="heart">♥ ${liked ? 'Liked' : 'Like'}${hearts ? ` (${hearts})` : ''}</button>
    <button type="button" class="btn ${saved ? 'primary' : ''}" data-lb-action="bookmark">${saved ? '★ Saved' : '☆ Save'}</button>
    <button type="button" class="btn" data-lb-action="datasheet">Datasheet</button>
    <button type="button" class="btn" data-lb-action="gallery">Gallery</button>
    ${canEdit ? `<button type="button" class="btn" data-lb-action="edit">Edit</button>` : ''}
    ${canDelete ? `<button type="button" class="btn um-danger-btn" data-lb-action="delete">Delete</button>` : ''}`;
}

function openVaultLightbox(items, idx) {
  const user = getState().user;
  const toLbItem = (item) => {
    const poster = item.ownerStudent || item.student;
    return {
      id: item.id,
      photoRef: item,
      src: item.src,
      alt: `${item.title} — ${poster.name}`,
      title: item.title,
      subtitle: `${item.caption ? `${item.caption} · ` : ''}Posted by ${poster.name} (${poster.dept}) · ${item.album.year}`,
      avatarHtml: avatarImg(poster, 'vault-mini-avatar'),
      studentId: poster.id,
      footerHtml: buildLbFooter(item, user),
    };
  };

  openLightbox({
    items: items.map(toLbItem),
    index: idx,
    onAction: async (btn, lbItem) => {
      const act = btn.dataset.lbAction;
      if (act === 'heart' || act === 'bookmark') {
        try {
          await toggleReaction('photo', lbItem.id, act);
        } catch (ex) {
          window.alert(ex.message);
          return;
        }
        lbItem.footerHtml = buildLbFooter(lbItem.photoRef, getState().user);
        btn.closest('.vault-lb-foot').innerHTML = lbItem.footerHtml;
        return;
      }
      if (act === 'edit') {
        closeLightbox(true);
        openPhotoEditModal(lbItem.photoRef);
        return;
      }
      if (act === 'delete') {
        if (!window.confirm('Delete this uploaded photo?')) return;
        try {
          await deletePhoto(lbItem.photoRef);
          closeLightbox(true);
        } catch (ex) {
          window.alert(ex.message);
        }
        return;
      }
      closeLightbox(true);
      setState({
        modalId: lbItem.studentId,
        gallery: act === 'gallery',
      });
    },
  });
}

export function renderMedia(root, list = students) {
  vaultState.args = [root, list];
  if (!cleanupBound) {
    cleanupBound = true;
    subscribe((st) => {
      if (st.mode !== 'class' || st.view !== 'vault') closeLightbox(true);
    });
    onPhotosChange(() => {
      if (document.body.dataset.view === 'vault' && vaultState.args) renderMedia(...vaultState.args);
    });
    onReactionsChange(() => {
      if (document.body.dataset.view === 'vault' && vaultState.args) renderMedia(...vaultState.args);
    });
  }
  const st = getState();
  const user = st.user;
  const canUpload = !REMOTE || Boolean(user);
  const { status: pStatus } = photoStatus();

  const deptsInList = new Set(list.map((s) => s.dept));
  if (vaultState.dept !== 'all' && !deptsInList.has(vaultState.dept)) {
    vaultState.dept = 'all';
  }
  const deptList = vaultState.dept === 'all' ? list : list.filter((s) => s.dept === vaultState.dept);

  const listIds = new Set(list.map((s) => s.id));
  const allMatchingPhotosCount = orderedPhotos().filter((it) => listIds.has(it.student.id)).length;
  const totalBatchPhotos = allPhotos().length;
  const filtered = collectPhotos(deptList);
  const lbIndexMap = new Map(filtered.map((item, idx) => [item, idx]));

  const activeAlbum = vaultState.albumId ? ALBUMS.find((a) => a.id === vaultState.albumId) : null;
  const storiesCount = wallStoryCount();
  const uploadedCount = allPhotos().filter((p) => p.source !== 'static').length;
  const savedCount = bookmarkedIds('photo').size;

  const tiles = [
    {
      key: 'grid',
      icon: FILM_ICON,
      value: filtered.length.toLocaleString(),
      label: 'Memories Captured',
      sub: uploadedCount ? `${uploadedCount} live uploads included` : 'In Labs, Camps, Fest & Trips',
      active: vaultState.mode === 'grid' || vaultState.mode === 'timeline',
      extraClass: 'has-polaroids',
    },
    {
      key: 'students',
      icon: USERS_ICON,
      value: `${deptList.length} / ${students.length}`,
      label: 'Classmates',
      sub: 'Every face remembered',
      active: vaultState.mode === 'students',
      extraClass: '',
    },
    {
      key: 'albums',
      icon: CAMERA_ICON,
      value: String(ALBUMS.length),
      label: 'Shared Albums',
      sub: 'From orientation to farewell',
      active: vaultState.mode === 'albums',
      extraClass: '',
    },
    {
      key: 'wall',
      icon: COMMENT_ICON,
      value: storiesCount.toLocaleString(),
      label: 'Stories & Comments',
      sub: 'Pinned on The Wall',
      active: false,
      extraClass: 'has-sticky',
    },
  ];

  const visiblePhotos = filtered.slice(0, vaultState.limit);
  const remaining = filtered.length - visiblePhotos.length;

  const gridHtml = filtered.length
    ? `
      <div class="vault-grid">
        ${visiblePhotos.map((p, idx) => photoCardHtml(p, idx, user)).join('')}
      </div>
      ${
        remaining > 0
          ? `<div class="vault-more">
              <button type="button" class="btn primary" data-load-more>Show More (${Math.min(GRID_PAGE_SIZE, remaining)} of ${remaining} left)</button>
              <button type="button" class="btn" data-show-all>Show All (${filtered.length.toLocaleString()})</button>
            </div>`
          : ''
      }`
    : `<div class="empty"><b>No matching photos</b><p>Try clearing your search, filter, or uploading the first memory here.</p></div>`;

  const studentsWithPics = deptList.filter((s) => (s.gallery || []).length > 0);
  const visibleStudents = studentsWithPics.slice(0, vaultState.studentLimit);
  const remainingStudents = studentsWithPics.length - visibleStudents.length;

  const byStudentHtml = studentsWithPics.length
    ? `<div class="vault-students">
        ${visibleStudents
          .map((s) => {
            const pics = allPhotos().filter((p) => p.student.id === s.id);
            const previewPics = pics.slice(0, 6);
            const extraPics = pics.length - previewPics.length;
            return `
              <section class="vault-student-card">
                <header class="vault-student-head">
                  <button type="button" class="vault-student-id" data-open-student="${s.id}" data-gallery="0">
                    ${avatarImg(s, 'vault-student-avatar')}
                    <div>
                      <h3>${esc(s.name)}</h3>
                      <p>${esc(s.roll)} · ${esc(benchLabel(s.bench))}</p>
                    </div>
                  </button>
                  <button type="button" class="btn" data-open-student="${s.id}" data-gallery="1">${pics.length} Photos</button>
                </header>
                <div class="vault-student-strip">
                  ${previewPics
                    .map((p, i) => {
                      const lbIdx = filtered.findIndex((x) => x.id === p.id);
                      const isMoreTile = extraPics > 0 && i === previewPics.length - 1;
                      const attrs = lbIdx >= 0
                        ? `data-open-lb="${lbIdx}"`
                        : `data-open-student-lb="${s.id}" data-student-pic-idx="${i}"`;
                      return `<button type="button" class="vault-strip-item" ${attrs} aria-label="Preview photo from ${esc(s.name)}">
                        <img src="${esc(p.src)}" alt="Photo of ${esc(s.name)}" loading="lazy" decoding="async" />
                        ${isMoreTile ? `<span class="vault-strip-more">+${extraPics} more</span>` : ''}
                      </button>`;
                    })
                    .join('')}
                </div>
              </section>`;
          })
          .join('')}
      </div>
      ${
        remainingStudents > 0
          ? `<div class="vault-more">
              <button type="button" class="btn primary" data-students-more>Show More (${Math.min(STUDENT_PAGE_SIZE, remainingStudents)} of ${remainingStudents} left)</button>
              <button type="button" class="btn" data-students-all>Show All (${studentsWithPics.length})</button>
            </div>`
          : ''
      }`
    : `<div class="empty"><b>No matching classmate</b><p>Try a name, roll number, department or bench.</p></div>`;

  const yearOrder = ['2081', '2082', '2083', '2084', '2085'];
  const timelineHtml = filtered.length
    ? `<div class="vault-timeline">
        ${yearOrder
          .map((yr) => {
            const yrItems = filtered.filter((p) => p.year === yr);
            if (!yrItems.length) return '';
            const expanded = vaultState.expandedYears.has(yr);
            const shownYr = expanded ? yrItems : yrItems.slice(0, TIMELINE_YEAR_PREVIEW);
            const leftYr = yrItems.length - shownYr.length;
            const meta = YEAR_META[yr];
            return `
              <section class="vault-year-group">
                <header class="vault-year-head">
                  <div>
                    <span class="vault-year-badge">${esc(yr)}</span>
                    <h3>${esc(meta.label)}</h3>
                    <p>${esc(meta.sub)}</p>
                  </div>
                  <span class="vault-year-count">${yrItems.length.toLocaleString()} photos</span>
                </header>
                <div class="vault-grid">
                  ${shownYr.map((p, i) => photoCardHtml(p, lbIndexMap.get(p) ?? i, user)).join('')}
                </div>
                ${
                  leftYr > 0
                    ? `<div class="vault-more"><button type="button" class="btn" data-expand-year="${yr}">Show all ${yrItems.length} memories from ${yr} (+${leftYr} more)</button></div>`
                    : ''
                }
              </section>`;
          })
          .join('')}
      </div>`
    : `<div class="empty"><b>No timeline memories</b><p>Try clearing your search or selecting another department.</p></div>`;

  const deptAllowed = new Set(deptList.map((s) => s.id));
  const albumPool = orderedPhotos().filter(
    (item) => deptAllowed.has(item.student.id) && (vaultState.tag === 'all' || item.tag === vaultState.tag)
  );
  const albumsHtml = `
    <div class="vault-albums-grid">
      ${ALBUMS.map((alb) => {
        const items = albumPool.filter((p) => p.album.id === alb.id);
        const contributors = new Set(items.map((p) => p.student.id)).size;
        const thumbs = items.slice(0, 3);
        return `
          <article class="vault-album-card ${items.length === 0 ? 'is-empty' : ''}">
            <button type="button" class="vault-album-btn" data-open-album="${esc(alb.id)}" ${items.length === 0 ? 'disabled' : ''}>
              <div class="vault-album-mosaic">
                ${
                  thumbs.length
                    ? thumbs.map((t, i) => `<img src="${esc(t.src)}" alt="" class="alb-img-${i}" loading="lazy" decoding="async" />`).join('')
                    : '<div class="vault-album-empty">No photo yet</div>'
                }
                <span class="vault-album-year">${esc(alb.year)} · ${esc(alb.tag)}</span>
              </div>
              <div class="vault-album-info">
                <h3>${esc(alb.title)}</h3>
                <p>${esc(alb.subtitle)}</p>
                <small>${items.length} ${items.length === 1 ? 'Photo' : 'Photos'} · ${contributors} ${contributors === 1 ? 'Classmate' : 'Classmates'}</small>
              </div>
            </button>
          </article>`;
      }).join('')}
    </div>`;

  const miniThumbs = orderedPhotos().slice(0, 2);

  root.innerHTML = `
    <div class="page vault-page">
      <div class="vault-ambient" aria-hidden="true">
        <div class="vault-margin-polaroid">
          <span class="vault-binder-clip"></span>
          <div class="vault-mp-frame">
            ${miniThumbs[0]?.src
              ? `<img src="${esc(miniThumbs[0].src)}" alt="" loading="lazy" />`
              : '<span class="vault-mp-empty">No photo yet</span>'}
          </div>
        </div>
        <aside class="vault-margin-sticky">
          <span class="vault-pushpin"></span>
          <strong>Memory Vault</strong>
          <span>2081–2085</span>
          <em>Relive the moments</em>
        </aside>
      </div>

      <header class="vault-hero">
        <div class="vault-title-row">
          ${FLOURISH_SVG}
          <h2 class="vault-title">Batch Media Vault</h2>
          <span class="vault-flourish-flip">${FLOURISH_SVG}</span>
        </div>
        <p class="vault-subtitle">${totalBatchPhotos.toLocaleString()} Photos · ${students.length} Students · ${ALBUMS.length} Albums · ${pStatus === 'loading' ? 'Syncing live uploads…' : 'Capturing 4 Years of Engineering Memories'}</p>
      </header>

      ${pStatus === 'error'
        ? `<div class="vault-load-error" role="alert">
            <p>${esc(photoStatus().error || 'Could not load uploaded photos.')}</p>
            <button type="button" class="btn" data-vault-retry>Retry</button>
          </div>`
        : ''}

      <div class="vault-tiles">
        ${tiles
          .map(
            (t) => `
          <button type="button" class="vault-tile ${t.active ? 'active' : ''} ${t.extraClass}" data-tile-action="${t.key}">
            <span class="vault-tile-ico">${t.icon}</span>
            <span class="vault-tile-body">
              <b>${t.value}</b>
              <strong>${t.label}</strong>
              <small>${t.sub}</small>
            </span>
            ${
              t.extraClass === 'has-polaroids' && miniThumbs.length
                ? `<span class="vault-tile-polaroids" aria-hidden="true">
                    ${miniThumbs[0] ? `<img src="${esc(miniThumbs[0].src)}" alt="" class="p-back" />` : ''}
                    ${miniThumbs[1] ? `<img src="${esc(miniThumbs[1].src)}" alt="" class="p-front" />` : ''}
                  </span>`
                : t.extraClass === 'has-sticky'
                  ? `<span class="vault-tile-sticky" aria-hidden="true"><i></i><i></i><i></i></span>`
                  : ''
            }
          </button>`
          )
          .join('')}
      </div>

      <div class="vault-controls">
        <div class="vault-pills" role="group" aria-label="Filter gallery by department">
          ${deptPillsHtml(list, allMatchingPhotosCount)}
          <button type="button" class="vault-pill ${vaultState.scope === 'uploads' ? 'active' : ''}" data-vault-scope="${vaultState.scope === 'uploads' ? 'all' : 'uploads'}">Live Uploads (${uploadedCount})</button>
          <button type="button" class="vault-pill ${vaultState.scope === 'saved' ? 'active' : ''}" data-vault-scope="${vaultState.scope === 'saved' ? 'all' : 'saved'}">★ Saved (${savedCount})</button>
          ${user ? `<button type="button" class="vault-pill ${vaultState.scope === 'mine' ? 'active' : ''}" data-vault-scope="${vaultState.scope === 'mine' ? 'all' : 'mine'}">My Uploads</button>` : ''}
          <button type="button" class="vault-pill vault-pill-tags ${vaultState.tagsOpen || vaultState.tag !== 'all' || vaultState.albumId ? 'is-open' : ''}" data-toggle-tags aria-expanded="${vaultState.tagsOpen}">
            Albums • Tags ${vaultState.tag !== 'all' ? `(${esc(vaultState.tag)})` : ''}
          </button>
        </div>

        <div class="vault-actions">
          <div class="vault-seg" role="group" aria-label="Gallery layout">
            <button type="button" class="vault-seg-btn ${vaultState.mode === 'grid' ? 'active' : ''}" data-vault-mode="grid">${GRID_ICON}<span>Photo Grid</span></button>
            <button type="button" class="vault-seg-btn ${vaultState.mode === 'students' ? 'active' : ''}" data-vault-mode="students">By Student</button>
            <button type="button" class="vault-seg-btn ${vaultState.mode === 'timeline' ? 'active' : ''}" data-vault-mode="timeline">${CAL_ICON}<span>Timeline View</span></button>
            <button type="button" class="vault-seg-btn ${vaultState.mode === 'albums' ? 'active' : ''}" data-vault-mode="albums">Albums</button>
          </div>
          <button type="button" class="vault-shuffle-btn" data-shuffle>${SHUFFLE_ICON}<span>Shuffle</span></button>
          <button type="button" class="btn primary vault-upload-cta" data-vault-upload>${canUpload ? '+ Upload Photo' : 'Sign in to Upload'}</button>
        </div>
      </div>

      ${
        vaultState.tagsOpen || vaultState.tag !== 'all' || activeAlbum
          ? `<div class="vault-tag-drawer">
              <div class="vault-cat-pills" role="group" aria-label="Filter by memory tag">
                ${TAG_LIST.map(
                  (t) =>
                    `<button type="button" class="vault-tag-pill ${vaultState.tag === t ? 'active' : ''}" data-vault-tag="${esc(t)}">${t === 'all' ? 'All Tags' : esc(t)}</button>`
                ).join('')}
              </div>
              ${
                activeAlbum
                  ? `<div class="vault-active-album">
                      <span>Album: <b>${esc(activeAlbum.title)}</b> (${esc(activeAlbum.year)})</span>
                      <button type="button" class="vault-clear-album" data-clear-album>✕ All Albums</button>
                    </div>`
                  : ''
              }
            </div>`
          : ''
      }

      ${
        vaultState.mode === 'grid'
          ? gridHtml
          : vaultState.mode === 'students'
            ? byStudentHtml
            : vaultState.mode === 'timeline'
              ? timelineHtml
              : albumsHtml
      }
    </div>`;

  const page = root.querySelector('.vault-page');

  page.addEventListener('click', async (e) => {
    if (e.target.closest('[data-vault-retry]')) {
      loadPhotos(true);
      return;
    }

    if (e.target.closest('[data-vault-upload]')) {
      if (!canUpload) { setState({ authOpen: true }); return; }
      setState({ uploadOpen: true, uploadPreselect: activeAlbum ? { albumId: activeAlbum.id } : null });
      return;
    }

    const heartBtn = e.target.closest('[data-photo-heart]');
    if (heartBtn) {
      try {
        await toggleReaction('photo', heartBtn.dataset.photoHeart, 'heart');
      } catch (ex) {
        window.alert(ex.message);
      }
      return;
    }

    const saveBtn = e.target.closest('[data-photo-save]');
    if (saveBtn) {
      try {
        await toggleReaction('photo', saveBtn.dataset.photoSave, 'bookmark');
      } catch (ex) {
        window.alert(ex.message);
      }
      return;
    }

    const editBtn = e.target.closest('[data-photo-edit]');
    if (editBtn) {
      const target = allPhotos().find((p) => p.id === editBtn.dataset.photoEdit);
      if (target) openPhotoEditModal(target);
      return;
    }

    const delBtn = e.target.closest('[data-photo-del]');
    if (delBtn) {
      const target = allPhotos().find((p) => p.id === delBtn.dataset.photoDel);
      if (target && window.confirm('Delete this uploaded photo?')) {
        try { await deletePhoto(target); } catch (ex) { window.alert(ex.message); }
      }
      return;
    }

    const scopeBtn = e.target.closest('[data-vault-scope]');
    if (scopeBtn) {
      vaultState.scope = scopeBtn.dataset.vaultScope;
      vaultState.limit = GRID_PAGE_SIZE;
      if (vaultState.mode === 'albums' || vaultState.mode === 'students') vaultState.mode = 'grid';
      renderMedia(root, list);
      return;
    }

    const tileBtn = e.target.closest('[data-tile-action]');
    if (tileBtn) {
      const act = tileBtn.dataset.tileAction;
      if (act === 'wall') { setState({ view: 'wall' }); return; }
      vaultState.mode = act;
      renderMedia(root, list);
      return;
    }

    const deptBtn = e.target.closest('[data-vault-dept]');
    if (deptBtn) {
      vaultState.dept = deptBtn.dataset.vaultDept;
      vaultState.limit = GRID_PAGE_SIZE;
      vaultState.studentLimit = STUDENT_PAGE_SIZE;
      renderMedia(root, list);
      return;
    }

    if (e.target.closest('[data-toggle-tags]')) {
      vaultState.tagsOpen = !vaultState.tagsOpen;
      renderMedia(root, list);
      return;
    }

    const tagBtn = e.target.closest('[data-vault-tag]');
    if (tagBtn) {
      vaultState.tag = tagBtn.dataset.vaultTag;
      vaultState.albumId = null;
      vaultState.limit = GRID_PAGE_SIZE;
      if (vaultState.mode === 'students') vaultState.mode = 'grid';
      renderMedia(root, list);
      return;
    }

    if (e.target.closest('[data-clear-album]')) {
      vaultState.albumId = null;
      renderMedia(root, list);
      return;
    }

    const albumBtn = e.target.closest('[data-open-album]');
    if (albumBtn) {
      vaultState.albumId = albumBtn.dataset.openAlbum;
      vaultState.tag = 'all';
      vaultState.mode = 'grid';
      vaultState.limit = GRID_PAGE_SIZE;
      renderMedia(root, list);
      return;
    }

    const modeBtn = e.target.closest('[data-vault-mode]');
    if (modeBtn) {
      vaultState.mode = modeBtn.dataset.vaultMode;
      if (vaultState.mode === 'albums') vaultState.albumId = null;
      renderMedia(root, list);
      return;
    }

    if (e.target.closest('[data-shuffle]')) {
      vaultState.shuffledIds = shuffleArray(orderedPhotos()).map((p) => p.id);
      if (vaultState.mode !== 'timeline') vaultState.mode = 'grid';
      vaultState.limit = GRID_PAGE_SIZE;
      renderMedia(root, list);
      return;
    }

    const yrBtn = e.target.closest('[data-expand-year]');
    if (yrBtn) { vaultState.expandedYears.add(yrBtn.dataset.expandYear); renderMedia(root, list); return; }

    if (e.target.closest('[data-load-more]')) { vaultState.limit += GRID_PAGE_SIZE; renderMedia(root, list); return; }
    if (e.target.closest('[data-show-all]')) { vaultState.limit = filtered.length; renderMedia(root, list); return; }
    if (e.target.closest('[data-students-more]')) { vaultState.studentLimit += STUDENT_PAGE_SIZE; renderMedia(root, list); return; }
    if (e.target.closest('[data-students-all]')) { vaultState.studentLimit = studentsWithPics.length; renderMedia(root, list); return; }

    const openLb = e.target.closest('[data-open-lb]');
    if (openLb) {
      const idx = Number(openLb.dataset.openLb);
      if (idx >= 0 && idx < filtered.length) openVaultLightbox(filtered, idx);
      return;
    }

    const openStuLb = e.target.closest('[data-open-student-lb]');
    if (openStuLb) {
      const stuId = Number(openStuLb.dataset.openStudentLb);
      const picIdx = Number(openStuLb.dataset.studentPicIdx) || 0;
      const stuItems = orderedPhotos().filter((x) => x.student.id === stuId);
      if (stuItems.length) openVaultLightbox(stuItems, Math.min(picIdx, stuItems.length - 1));
      return;
    }

    const openStudent = e.target.closest('[data-open-student]');
    if (openStudent) {
      setState({
        modalId: Number(openStudent.dataset.openStudent),
        gallery: openStudent.dataset.gallery === '1',
      });
    }
  });
}

function openPhotoEditModal(photo) {
  if (!photo || photo.source === 'static') return;
  const host = $('#photo-edit-root') ?? Object.assign(document.body.appendChild(document.createElement('div')), { id: 'photo-edit-root' });
  const subj = photo.subjectRoll ? byRoll(photo.subjectRoll) : null;

  host.innerHTML = `
    <div class="backdrop auth-backdrop" data-pe-close>
      <form class="auth-card hub-modal-wide" id="photo-edit-form" role="dialog" aria-modal="true" aria-labelledby="ph-edit-title">
        <button type="button" class="close" data-pe-close aria-label="Close">✕</button>
        <h3 id="ph-edit-title">Edit Shared Photo</h3>
        <p class="auth-sub">Owner: <b>${esc(photo.ownerStudent?.name || photo.ownerRoll)}</b> (${esc(photo.ownerRoll)})</p>

        <div class="pe-grid">
          <div>
            <label for="ph-title">Memory Title *</label>
            <input id="ph-title" name="title" maxlength="120" required value="${esc(photo.title)}" />
          </div>
          <div>
            <label for="ph-album">Album</label>
            <select id="ph-album" name="albumId">
              ${ALBUMS.map((a) => `<option value="${esc(a.id)}" ${a.id === photo.album.id ? 'selected' : ''}>${esc(a.year)} · ${esc(a.title)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="ph-tag">Tag</label>
            <select id="ph-tag" name="tag">
              ${TAG_LIST.filter((t) => t !== 'all').map((t) => `<option value="${esc(t)}" ${t === photo.tag ? 'selected' : ''}>${esc(t)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="ph-vis">Visibility</label>
            <select id="ph-vis" name="visibility">
              <option value="public" ${photo.visibility !== 'batch' ? 'selected' : ''}>🌐 Public</option>
              <option value="batch" ${photo.visibility === 'batch' ? 'selected' : ''}>🔒 Batch 2081 Only</option>
            </select>
          </div>
        </div>

        <label for="ph-subject">Tagged Classmate (optional)</label>
        <input id="ph-subject" name="subject" list="ph-stu-list" autocomplete="off" value="${subj ? esc(`${subj.name} · ${subj.roll}`) : ''}" placeholder="Leave blank or pick a classmate..." />
        <datalist id="ph-stu-list">${students.map((s) => `<option value="${esc(s.name)} · ${esc(s.roll)}"></option>`).join('')}</datalist>

        <label for="ph-caption">Caption / Story</label>
        <textarea id="ph-caption" name="caption" rows="2" maxlength="300">${esc(photo.caption || '')}</textarea>

        <p class="form-error" id="ph-err" role="alert"></p>
        <div class="hub-modal-actions">
          <button type="button" class="btn" data-pe-close>Cancel</button>
          <button type="submit" class="btn primary">Save Photo</button>
        </div>
      </form>
    </div>`;

  const close = () => { host.innerHTML = ''; };
  host.querySelectorAll('[data-pe-close]').forEach((el) =>
    el.addEventListener('click', (e) => { if (e.target === el || el.tagName === 'BUTTON') close(); })
  );

  $('#photo-edit-form', host)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = $('#ph-err', host);
    const btn = e.currentTarget.querySelector('.primary');
    const fd = new FormData(e.currentTarget);
    errEl.textContent = '';

    let subjectRoll = null;
    const rawSubj = String(fd.get('subject') || '').trim();
    if (rawSubj) {
      const m = rawSubj.match(/ACE081[A-Z]{3}\d{3}/i);
      const s = m ? byRoll(m[0]) : students.find((x) => x.name.toLowerCase() === rawSubj.toLowerCase());
      if (!s) { errEl.textContent = 'Pick a classmate from the list, or clear that box.'; return; }
      subjectRoll = s.roll;
    }

    const album = ALBUMS.find((a) => a.id === fd.get('albumId')) || ALBUMS[1];
    btn.disabled = true;
    try {
      await updatePhoto(photo.id, {
        title: String(fd.get('title') || ''),
        caption: String(fd.get('caption') || ''),
        albumId: album.id,
        tag: String(fd.get('tag') || album.tag),
        year: album.year,
        subjectRoll,
        visibility: String(fd.get('visibility') || 'public'),
      });
      close();
    } catch (ex) {
      errEl.textContent = ex.message;
      btn.disabled = false;
    }
  });
}
