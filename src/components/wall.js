import { CONFIG } from '../config.js';
import { deletePhoto, uploadPhoto } from '../lib/photoStore.js';
import { isReacted, onReactionsChange, reactionCount, toggleReaction } from '../lib/reactionsStore.js';
import { REMOTE } from '../lib/supabase.js';
import { addPost, loadWall, onWallChange, removePost, updatePost, wallPosts, wallStatus } from '../lib/wallStore.js';
import { getState, setState } from '../state.js';
import { $, esc } from '../utils/dom.js';
import { ALLOWED_IMAGE_ACCEPT, formatBytes, MAX_RAW_BYTES, MAX_UPLOAD_BYTES, validateImageFile } from '../utils/imageCompress.js';
import { openLightbox } from '../utils/lightbox.js';
import { avatarImg, byRoll, students } from '../utils/students.js';

const PAGE_SIZE = 60;
const ui = { composerOpen: false, editingId: null, limit: PAGE_SIZE, filter: 'all', layout: 'collage', args: null };
let bound = false;

const SEED_MEMORIES = [
  {
    id: 'seed-pokhara',
    kind: 'polaroid',
    category: 'photos',
    tags: ['photos'],
    image: 'images/abx1.jpg',
    caption: 'First Year Project (Patan!) 🏔',
    authorRoll: 'ACE081BCE004',
    authorLabel: 'Dikshant',
    likes: 42,
    comments: 8,
    at: '2026-11-18T10:30:00Z',
    tape: 'center',
  },
  {
    id: 'seed-bei-power',
    kind: 'sticky',
    category: 'banter',
    tags: ['sticky', 'banter'],
    tone: 3,
    body: 'Who remembers when the power went out during the BEI lab viva?! ⚡😅',
    authorRoll: 'ACE081BEL002',
    authorLabel: 'Raj Kumar',
    badges: ['❤️', '😄'],
    likes: 29,
    at: '2026-11-19T14:15:00Z',
  },
  {
    id: 'seed-room204',
    kind: 'polaroid',
    category: 'latenights',
    tags: ['photos', 'latenights'],
    image: 'images/abx2.jpeg',
    caption: 'Room 204: 3 AM before project submission! 💻🍕',
    authorRoll: 'ACE081BCT001',
    authorLabel: 'Aaditya',
    likes: 58,
    comments: 14,
    at: '2026-11-20T03:00:00Z',
    tape: 'center',
  },
  {
    id: 'seed-bct-crew',
    kind: 'sticky',
    category: 'latenights',
    tags: ['sticky', 'latenights'],
    tone: 1,
    body: 'Late-night code reviews & compiler errors we thought would never end. We survived!',
    authorRoll: null,
    authorLabel: 'BCT crew',
    badges: ['👍', '👍'],
    likes: 34,
    at: '2026-11-21T01:40:00Z',
  },
  {
    id: 'seed-canteen',
    kind: 'polaroid',
    category: 'banter',
    tags: ['photos', 'banter'],
    image: 'images/abx3.jpeg',
    caption: 'Canteen tea & endless samosa debates ☕',
    authorRoll: 'ACE081BCT005',
    authorLabel: 'Aaradhya',
    likes: 36,
    comments: 6,
    at: '2026-11-22T11:10:00Z',
    tape: 'clip',
  },
  {
    id: 'seed-aakriti-notes',
    kind: 'sticky',
    category: 'sticky',
    tags: ['sticky'],
    tone: 2,
    body: 'Thanks to everyone who shared notes before the exams. You are the real MVPs! 🙌🙏',
    authorRoll: 'ACE081BCT003',
    authorLabel: 'Aakriti',
    badges: ['🙏'],
    likes: 47,
    at: '2026-11-23T09:05:00Z',
  },
  {
    id: 'seed-doodle-301',
    kind: 'doodle',
    category: 'doodles',
    tags: ['doodles'],
    body: '“Engineering is 10% concepts and 90% hope”',
    authorLabel: 'Room 301 wisdom',
    likes: 51,
    at: '2026-11-24T16:20:00Z',
  },
  {
    id: 'seed-fest-ticket',
    kind: 'ticket',
    category: 'doodles',
    tags: ['doodles'],
    title: 'ACEM Batch 2081 Cultural Fest',
    subtitle: 'Backstage Crew',
    code: 'ACEM-81-FEST',
    likes: 27,
    at: '2026-11-25T18:00:00Z',
  },
  {
    id: 'seed-blockc-tea',
    kind: 'sticky',
    category: 'banter',
    tags: ['sticky', 'banter'],
    tone: 4,
    body: 'Miss the morning tea runs outside Block C. ☕ Batch 2081 forever!',
    authorRoll: 'ACE081BCE003',
    authorLabel: 'Bises',
    likes: 31,
    at: '2026-11-26T08:15:00Z',
  },
  {
    id: 'seed-farewell',
    kind: 'polaroid',
    category: 'photos',
    tags: ['photos'],
    image: 'images/abx4.jpg',
    caption: 'Batch 2081 Farewell 🎓',
    authorRoll: 'ACE081BEL001',
    authorLabel: 'Bishwendra',
    likes: 89,
    comments: 22,
    at: '2026-11-27T17:45:00Z',
    tape: 'center',
  },
  {
    id: 'seed-oscilloscope',
    kind: 'sticky',
    category: 'banter',
    tags: ['sticky', 'banter'],
    tone: 0,
    body: 'Spent 40 minutes debugging the circuit before realizing the power supply switch was off.',
    authorRoll: 'ACE081BEI001',
    authorLabel: 'Aaradhya',
    toRoll: 'ACE081BCT001',
    likes: 44,
    at: '2026-11-28T13:20:00Z',
  },
  {
    id: 'seed-viva-4am',
    kind: 'sticky',
    category: 'latenights',
    tags: ['sticky', 'latenights'],
    tone: 3,
    body: '“Just one more slide and we sleep” — famous last words at 3:45 AM before final defense.',
    authorRoll: 'ACE081BCT002',
    authorLabel: 'Aalok',
    likes: 38,
    at: '2026-11-29T03:45:00Z',
  },
  {
    id: 'seed-lab-sprint',
    kind: 'polaroid',
    category: 'latenights',
    tags: ['photos', 'latenights'],
    image: 'images/abx5.jpeg',
    caption: 'Demo day prep & endless coffee cups ☕⚡',
    authorRoll: 'ACE081BCT004',
    authorLabel: 'Aalok Sah',
    likes: 25,
    comments: 5,
    at: '2026-11-30T21:10:00Z',
    tape: 'center',
  },
  {
    id: 'seed-autocad-doodle',
    kind: 'doodle',
    category: 'doodles',
    tags: ['doodles', 'latenights'],
    body: '“Ctrl+S is not a habit, it is a survival instinct.”',
    authorLabel: 'Studio 301 proverb',
    likes: 41,
    at: '2026-12-01T22:00:00Z',
  },
];

const hashOf = (v) => [...String(v)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
const rotOf = (v) => (((hashOf(v) >> 3) % 7) - 3) * 0.6;
const sizeClass = (t) => (t.length > 150 ? 'is-long' : t.length < 52 ? 'is-short' : '');
const formatDate = (iso) => { try { return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); } catch { return ''; } };

export const wallStoryCount = () => {
  const seedComments = SEED_MEMORIES.reduce((sum, it) => sum + (it.comments || 0), 0);
  return SEED_MEMORIES.length + seedComments + wallPosts().length;
};

export function renderWall(root, list = students, query = '') {
  ui.args = [root, list, query];
  if (!bound) {
    bound = true;
    onWallChange(() => { if (document.body.dataset.view === 'wall' && ui.args) draw(...ui.args); });
    onReactionsChange(() => { if (document.body.dataset.view === 'wall' && ui.args) draw(...ui.args); });
  }
  loadWall();
  draw(root, list, query);
}

function livePostToItem(p) {
  const author = byRoll(p.authorRoll);
  const name = author?.name || p.authorName || 'Anonymous';
  if (p.photoUrl) {
    return {
      id: p.id,
      kind: 'polaroid',
      isLive: true,
      mine: p.mine,
      image: p.photoUrl,
      caption: p.body,
      toRoll: p.toRoll,
      authorRoll: p.authorRoll,
      authorLabel: name,
      visibility: p.visibility || 'batch',
      at: p.at,
      likes: 1,
      tape: 'center',
      tags: ['photos', ...(p.body.length > 110 ? ['latenights'] : ['banter'])],
    };
  }
  return {
    id: p.id,
    kind: 'sticky',
    isLive: true,
    mine: p.mine,
    tone: p.tone ?? 0,
    body: p.body,
    toRoll: p.toRoll,
    authorRoll: p.authorRoll,
    authorLabel: name,
    visibility: p.visibility || 'batch',
    at: p.at,
    likes: 1,
    tags: ['sticky', ...(p.body.length > 110 ? ['latenights'] : ['banter'])],
  };
}

function reactionBtnHtml(item) {
  const liked = isReacted('wall', item.id, 'heart');
  const count = reactionCount('wall', item.id, item.likes || 0);
  return `<button type="button" class="wall-react-btn ${liked ? 'is-liked' : ''}" data-react-id="${esc(item.id)}" aria-pressed="${liked}" title="React to memory"><span aria-hidden="true">♥</span> ${count}</button>`;
}

function itemHtml(item, user) {
  const author = item.authorRoll ? byRoll(item.authorRoll) : null;
  const to = item.toRoll ? byRoll(item.toRoll) : null;
  const rot = rotOf(item.id);

  if (item.kind === 'polaroid') {
    const tapeHtml = item.tape === 'clip'
      ? '<span class="wall-pin" aria-hidden="true"></span><span class="wall-clip" aria-hidden="true"></span>'
      : '<span class="wall-tape" aria-hidden="true"></span>';
    const canDelete = item.isLive && (item.mine || user?.isAdmin);
    const canEdit = item.isLive && Boolean(user?.isAdmin);
    return `
      <article class="note wall-polaroid" style="--rot:${rot}deg" data-post-id="${esc(item.id)}">
        ${tapeHtml}
        ${canEdit ? `<button type="button" class="note-edit" data-edit-post="${esc(item.id)}" title="Edit post (admin)" aria-label="Edit this polaroid">✎</button>` : ''}
        ${canDelete ? `<button type="button" class="note-del" data-del-post="${esc(item.id)}" title="${item.mine ? 'Delete your polaroid' : 'Delete (admin)'}" aria-label="Delete this polaroid">✕</button>` : ''}
        <button type="button" class="wall-photo-btn" data-wall-photo="${esc(item.id)}" aria-label="Preview ${esc(item.caption)}">
          <img src="${esc(item.image)}" alt="${esc(item.caption)}" loading="lazy" />
        </button>
        <p class="wall-photo-cap">${item.visibility === 'batch' ? '🔒 ' : ''}${esc(item.caption)}</p>
        <footer class="wall-photo-meta">
          <span>Posted by ${author ? `<button type="button" class="wall-author-link" data-open-student="${author.id}">${esc(item.authorLabel)}</button>` : esc(item.authorLabel)}</span>
          <span class="wall-meta-right">
            ${reactionBtnHtml(item)}
            ${item.comments ? `<span class="wall-cmt">💬 ${item.comments}</span>` : ''}
          </span>
        </footer>
      </article>`;
  }

  if (item.kind === 'doodle') {
    return `
      <article class="note wall-doodle" style="--rot:${rot * 0.7}deg" data-post-id="${esc(item.id)}">
        <svg class="wall-pencil-svg" viewBox="0 0 64 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 18l38-12 6 6-38 12-9 2 3-8zM41 8l6 6M11 15l4 4"/></svg>
        <p class="wall-doodle-quote">${esc(item.body)}</p>
        <div class="wall-doodle-foot">
          <span>— ${esc(item.authorLabel)}</span>
          ${reactionBtnHtml(item)}
        </div>
      </article>`;
  }

  if (item.kind === 'ticket') {
    return `
      <article class="note wall-ticket" style="--rot:${rot}deg" data-post-id="${esc(item.id)}">
        <span class="pin" aria-hidden="true"></span>
        <div class="wall-ticket-inner">
          <div class="wall-ticket-copy">
            <strong>${esc(item.title)}</strong>
            <span>${esc(item.subtitle)}</span>
          </div>
          <div class="wall-barcode" aria-hidden="true"></div>
        </div>
        <div class="wall-ticket-foot">
          <small>${esc(item.code)}</small>
          ${reactionBtnHtml(item)}
        </div>
      </article>`;
  }

  const name = author?.name || item.authorLabel || 'Anonymous';
  const dept = author?.dept || 'Batch';
  const canDelete = item.isLive && (item.mine || user?.isAdmin);
  const canEdit = item.isLive && Boolean(user?.isAdmin);
  return `
    <article class="note note-post tone-${item.tone} ${to ? 'has-to' : ''}" style="--rot:${rot}deg" data-post-id="${esc(item.id)}">
      <span class="pin" aria-hidden="true"></span>
      ${canEdit ? `<button type="button" class="note-edit" data-edit-post="${esc(item.id)}" title="Edit memoir (admin)" aria-label="Edit this memoir">✎</button>` : ''}
      ${canDelete ? `<button type="button" class="note-del" data-del-post="${esc(item.id)}" title="${item.mine ? 'Delete your memoir' : 'Delete (admin)'}" aria-label="Delete this memoir">✕</button>` : ''}
      ${to ? `<button type="button" class="to-ribbon" data-open-student="${to.id}" title="Open ${esc(to.name)}’s datasheet">To ${esc(to.name.split(' ')[0])}</button>` : ''}
      <p class="note-text ${sizeClass(item.body)}">${item.visibility === 'batch' ? '🔒 ' : ''}${esc(item.body)}</p>
      <footer class="note-foot">
        ${author ? `<button type="button" class="note-avatar" data-open-student="${author.id}" aria-label="Open ${esc(author.name)}’s datasheet">${avatarImg(author)}</button>` : ''}
        <span class="note-sign">
          <b>— ${esc(item.authorLabel || name)}</b>
          <small>${esc(author ? `${author.roll} · ` : '')}${esc(formatDate(item.at))}</small>
        </span>
        <span class="wall-note-reacts">
          ${(item.badges || []).map((b) => `<span class="wall-emoji-badge" aria-hidden="true">${esc(b)}</span>`).join('')}
          ${reactionBtnHtml(item)}
          ${item.isLive ? `<span class="stamp">${esc(dept === 'Batch' ? CONFIG.batch : dept)}</span>` : ''}
        </span>
      </footer>
    </article>`;
}

function draw(root, list, query) {
  const st = getState();
  const { status, error } = wallStatus();
  const user = st.user;
  const canWrite = !REMOTE || Boolean(user);

  const liveItems = wallPosts().map(livePostToItem);
  const allItems = [...liveItems, ...SEED_MEMORIES];

  const q = query.trim().toLowerCase();
  const searched = q
    ? allItems.filter((it) =>
        [it.body, it.caption, it.title, it.subtitle, it.authorLabel, byRoll(it.authorRoll)?.name, byRoll(it.toRoll)?.name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      )
    : allItems;

  const filters = [
    { id: 'all', label: 'All Memories', matches: () => true },
    { id: 'sticky', label: 'Sticky Notes', matches: (it) => it.kind === 'sticky' },
    { id: 'photos', label: 'Polaroids & Photos', matches: (it) => it.kind === 'polaroid' },
    { id: 'doodles', label: 'Doodles & Quotes', matches: (it) => it.kind === 'doodle' || it.kind === 'ticket' },
    { id: 'banter', label: 'Lab Banter', matches: (it) => it.tags?.includes('banter') },
    { id: 'latenights', label: 'Late Nights', matches: (it) => it.tags?.includes('latenights') },
  ];

  const activeFilter = filters.find((f) => f.id === ui.filter) || filters[0];
  const filtered = searched.filter(activeFilter.matches);
  const shown = filtered.slice(0, ui.limit);

  const contributors = new Set(
    allItems.map((it) => it.authorRoll || String(it.authorLabel || 'Batch 2081').trim().toLowerCase())
  ).size;
  const totalReactions = allItems.reduce((sum, it) => sum + reactionCount('wall', it.id, it.likes || 0), 0);

  const composer = !ui.composerOpen || !canWrite ? '' : `
    <form class="wall-composer" id="wall-composer">
      ${REMOTE
        ? `<p class="posting-as">${user.student ? avatarImg(user.student, 'posting-avatar') : ''}Posting as <b>${esc(user.student?.name || user.email)}</b></p>`
        : `<div class="wall-composer-row"><input name="author" placeholder="Your name (optional)" maxlength="40" /></div>`}
      <textarea name="text" required rows="3" maxlength="400" placeholder="Share a memory, a favourite class moment, or a shoutout for Batch ${CONFIG.batch}..."></textarea>
      <div class="wall-composer-extras">
        <input class="wall-to" name="to" list="wall-to-list" placeholder="To a classmate (optional)" autocomplete="off" />
        <select name="visibility" class="wall-vis-select" aria-label="Post visibility">
          <option value="batch" selected>🔒 Batch 2081 Only</option>
          <option value="public">🌐 Public</option>
        </select>
        <label class="btn wall-photo-pick" title="JPG, PNG, WebP, GIF · max ${formatBytes(MAX_RAW_BYTES)} raw, max ${formatBytes(MAX_UPLOAD_BYTES)} uploaded">
          📷 Attach Polaroid
          <input type="file" name="photo" accept="${ALLOWED_IMAGE_ACCEPT}" hidden />
        </label>
      </div>
      <div id="wall-photo-preview" class="wall-photo-preview" hidden></div>
      <datalist id="wall-to-list">${students.map((s) => `<option value="${esc(s.name)} · ${esc(s.roll)}"></option>`).join('')}</datalist>
      <div class="wall-composer-foot">
        <div class="tone-picker" role="radiogroup" aria-label="Note colour">
          ${[0, 1, 2, 3].map((i) => `<label class="swatch tone-${i}" title="Colour ${i + 1}"><input type="radio" name="tone" value="${i}" ${i === 0 ? 'checked' : ''} /><span></span></label>`).join('')}
        </div>
        <small class="wall-count"><span id="wall-count">0</span>/400 · ${REMOTE ? 'synced to batch' : 'saved in this browser'}</small>
        <div class="wall-composer-btns"><button type="button" class="btn" data-toggle-composer>Cancel</button><button type="submit" class="btn primary">Pin to Wall</button></div>
      </div>
      <p class="form-error" id="wall-err" role="alert"></p>
    </form>`;

  const quickCardHtml = `
    <div class="note wall-quick-card" data-quick-compose role="button" tabindex="0" aria-label="Leave a memory on the wall">
      <span class="wall-quick-pin" aria-hidden="true">📌</span>
      <strong>Leave a memory...</strong>
      <div class="wall-quick-box">Type a sticky note or pin a Batch ${CONFIG.batch} polaroid</div>
    </div>`;

  const boardContent = shown.length
    ? shown.map((it) => itemHtml(it, user)).join('') + (ui.filter === 'all' && !q ? quickCardHtml : '')
    : `<div class="empty"><b>No memories match this filter</b><p>Try another category or clear the search.</p></div>`;

  const photoItems = allItems.filter((it) => it.kind === 'polaroid');

  root.innerHTML = `
  <div class="page wall-page">
    <header class="wall-hero">
      <h2 class="wall-title">The Wall</h2>
      <p class="wall-subtitle">A living canvas of shared moments, late-night laughs, sticky notes, and unforgotten<br class="wall-wide-break"> memories from Batch ${CONFIG.batch}. Pin your piece of the journey.</p>
    </header>
    <section class="wall-toolbar" aria-label="Wall controls">
      <div class="wall-toolbar-inner">
        <p class="wall-stats" aria-label="Wall totals">
          <span><b>${allItems.length}</b> Memories pinned</span>
          <i aria-hidden="true">·</i>
          <span><b>${contributors}</b> Contributors</span>
          <i aria-hidden="true">·</i>
          <span><b>${totalReactions.toLocaleString()}</b> Reactions</span>
          ${status === 'loading' ? '<i aria-hidden="true">·</i><span class="wall-syncing">Syncing live posts…</span>' : ''}
          ${status === 'error' && error ? `<i aria-hidden="true">·</i><button type="button" class="wall-retry-link" data-retry>Retry live sync</button>` : ''}
        </p>
        <div class="wall-control-row">
          <div class="wall-filters" role="group" aria-label="Filter memories">
            ${filters.map((f) => `<button type="button" class="wall-filter ${f.id === ui.filter ? 'active' : ''}" data-wall-filter="${f.id}" aria-pressed="${f.id === ui.filter}">${f.label}</button>`).join('')}
            <button type="button" class="wall-add-btn" data-toggle-composer>${canWrite ? (ui.composerOpen ? 'Close ✕' : 'Add Memory +') : 'Sign in to add +'}</button>
          </div>
          <div class="wall-layouts" role="group" aria-label="Memory layout">
            ${[['collage', 'Collage View'], ['grid', 'Grid View'], ['timeline', 'Timeline']].map(([id, label]) => `<button type="button" class="wall-layout ${id === ui.layout ? 'active' : ''}" data-wall-layout="${id}" aria-pressed="${id === ui.layout}">${label}</button>`).join('')}
          </div>
        </div>
      </div>
    </section>
    ${composer}
    <section class="wall-board" aria-label="Pinned memories">
      <div class="wall-grid is-${ui.layout}">${boardContent}</div>
      ${filtered.length > shown.length ? `<div class="wall-more"><button type="button" class="btn primary" data-wall-more>Show more memories <span>(${Math.min(PAGE_SIZE, filtered.length - shown.length)} of ${filtered.length - shown.length} left)</span></button></div>` : ''}
    </section>
  </div>`;

  const page = root.querySelector('.wall-page');
  const redraw = () => draw(...ui.args);

  const form = page.querySelector('#wall-composer');
  if (form) {
    const ta = form.querySelector('textarea');
    const counter = form.querySelector('#wall-count');
    const photoIn = form.querySelector('input[name="photo"]');
    const photoPreview = form.querySelector('#wall-photo-preview');
    let chosenFile = null;
    let previewObjectUrl = '';
    const clearWallPreview = () => {
      if (previewObjectUrl) { URL.revokeObjectURL(previewObjectUrl); previewObjectUrl = ''; }
      chosenFile = null;
      if (photoIn) photoIn.value = '';
      photoPreview.hidden = true;
      photoPreview.innerHTML = '';
    };

    photoIn?.addEventListener('change', () => {
      const err = form.querySelector('#wall-err');
      const file = photoIn.files?.[0] || null;
      if (!file) { clearWallPreview(); return; }
      try {
        validateImageFile(file);
      } catch (ex) {
        clearWallPreview();
        if (err) err.textContent = ex.message;
        return;
      }
      if (err) err.textContent = '';
      if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
      chosenFile = file;
      previewObjectUrl = URL.createObjectURL(chosenFile);
      photoPreview.hidden = false;
      photoPreview.innerHTML = `<img src="${esc(previewObjectUrl)}" alt="Attachment preview" /><span>${esc(chosenFile.name)} (${formatBytes(chosenFile.size)})</span><button type="button" class="btn" data-clear-wall-photo>Remove</button>`;
      photoPreview.querySelector('[data-clear-wall-photo]')?.addEventListener('click', clearWallPreview);
    });

    ta.addEventListener('input', () => { counter.textContent = ta.value.length; });
    ta.focus();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const err = form.querySelector('#wall-err');
      const btn = form.querySelector('.primary[type=submit]');
      err.textContent = '';
      let toRoll = null;
      const toRaw = String(fd.get('to') || '').trim();
      if (toRaw) {
        const m = toRaw.match(/ACE081[A-Z]{3}\d{3}/i);
        const s = m ? byRoll(m[0]) : students.find((x) => x.name.toLowerCase() === toRaw.toLowerCase());
        if (!s) { err.textContent = 'Pick a classmate from the list, or clear that box.'; return; }
        toRoll = s.roll;
      }
      const visibility = String(fd.get('visibility') || 'batch');
      const body = String(fd.get('text') || '');
      btn.disabled = true;
      try {
        let photoUrl = null;
        let uploadedPhoto = null;
        if (chosenFile) {
          uploadedPhoto = await uploadPhoto({
            file: chosenFile,
            title: body.trim().slice(0, 80) || 'Wall Polaroid',
            caption: body.trim().slice(0, 280),
            albumId: 'courtyard-hangout',
            subjectRoll: toRoll,
            visibility,
          });
          photoUrl = uploadedPhoto.url || uploadedPhoto.src;
        }
        try {
          await addPost({
            body,
            tone: Number(fd.get('tone')) || 0,
            toRoll,
            authorName: String(fd.get('author') || ''),
            photoUrl,
            visibility,
          });
        } catch (postErr) {
          if (uploadedPhoto) {
            try { await deletePhoto(uploadedPhoto); } catch { /* ignore */ }
          }
          throw postErr;
        }
        ui.composerOpen = false;
        redraw();
      } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
    });
  }

  page.addEventListener('click', async (e) => {
    const t = e.target;
    if (t.closest('[data-toggle-composer]') || t.closest('[data-quick-compose]')) {
      if (!canWrite) return setState({ authOpen: true });
      ui.composerOpen = !ui.composerOpen || Boolean(t.closest('[data-quick-compose]'));
      redraw();
      if (ui.composerOpen) page.querySelector('#wall-composer')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const reactBtn = t.closest('[data-react-id]');
    if (reactBtn) {
      try {
        await toggleReaction('wall', reactBtn.dataset.reactId, 'heart');
      } catch (ex) {
        window.alert(ex.message);
      }
      return redraw();
    }
    const photoBtn = t.closest('[data-wall-photo]');
    if (photoBtn) {
      const idx = photoItems.findIndex((p) => p.id === photoBtn.dataset.wallPhoto);
      if (idx >= 0) {
        openLightbox({
          items: photoItems.map((p) => ({
            src: p.image,
            alt: p.caption,
            title: p.caption,
            subtitle: `Posted by ${p.authorLabel} · ACEM Batch ${CONFIG.batch}`,
          })),
          index: idx,
        });
      }
      return;
    }
    if (t.closest('[data-retry]')) return loadWall(true);
    if (t.closest('[data-wall-more]')) { ui.limit += PAGE_SIZE; return redraw(); }
    const filter = t.closest('[data-wall-filter]');
    if (filter) { ui.filter = filter.dataset.wallFilter; ui.limit = PAGE_SIZE; return redraw(); }
    const layout = t.closest('[data-wall-layout]');
    if (layout) { ui.layout = layout.dataset.wallLayout; return redraw(); }
    const open = t.closest('[data-open-student]');
    if (open) { return setState({ modalId: Number(open.dataset.openStudent), gallery: false }); }
    const del = t.closest('[data-del-post]');
    if (del && window.confirm('Delete this memoir? This can’t be undone.')) {
      try { await removePost(del.dataset.delPost); } catch (ex) { window.alert(ex.message); }
      return;
    }
    const edit = t.closest('[data-edit-post]');
    if (edit) {
      openWallEditModal(edit.dataset.editPost);
    }
  });

  page.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-quick-compose]')) {
      e.preventDefault();
      e.target.click();
    }
  });
}

function openWallEditModal(postId) {
  const post = wallPosts().find((p) => p.id === postId);
  if (!post) return;
  const toStu = post.toRoll ? byRoll(post.toRoll) : null;
  const host = $('#wall-edit-root') ?? Object.assign(document.body.appendChild(document.createElement('div')), { id: 'wall-edit-root' });

  host.innerHTML = `
    <div class="backdrop auth-backdrop" data-we-close>
      <form class="auth-card" id="wall-edit-form" role="dialog" aria-modal="true" aria-labelledby="we-title">
        <button type="button" class="close" data-we-close aria-label="Close">✕</button>
        <h3 id="we-title">Edit Wall Post (Admin)</h3>
        <p class="auth-sub">Author: <b>${esc(byRoll(post.authorRoll)?.name || post.authorRoll || 'Unknown')}</b> (${esc(post.authorRoll || 'LOCAL')})</p>

        <label for="we-body">Message / Caption *</label>
        <textarea id="we-body" name="body" rows="3" maxlength="400" required>${esc(post.body)}</textarea>

        <label for="we-to">To Classmate (optional)</label>
        <input id="we-to" name="to" list="we-to-list" autocomplete="off" value="${toStu ? esc(`${toStu.name} · ${toStu.roll}`) : ''}" placeholder="Leave blank or pick a classmate..." />
        <datalist id="we-to-list">${students.map((s) => `<option value="${esc(s.name)} · ${esc(s.roll)}"></option>`).join('')}</datalist>

        <div class="pe-grid">
          <div>
            <label for="we-vis">Visibility</label>
            <select id="we-vis" name="visibility">
              <option value="public" ${post.visibility !== 'batch' ? 'selected' : ''}>🌐 Public</option>
              <option value="batch" ${post.visibility === 'batch' ? 'selected' : ''}>🔒 Batch 2081 Only</option>
            </select>
          </div>
          <div>
            <label for="we-tone">Sticky Tone</label>
            <select id="we-tone" name="tone">
              ${[0, 1, 2, 3].map((i) => `<option value="${i}" ${Number(post.tone) === i ? 'selected' : ''}>Colour ${i + 1}</option>`).join('')}
            </select>
          </div>
        </div>

        ${post.rawPhotoUrl ? `
          <label style="display:flex;align-items:center;gap:8px;margin-top:6px;">
            <input type="checkbox" name="removePhoto" style="width:auto;" />
            <span>Remove attached photo from this wall post</span>
          </label>` : ''}

        <p class="form-error" id="we-err" role="alert"></p>
        <div class="hub-modal-actions">
          <button type="button" class="btn" data-we-close>Cancel</button>
          <button type="submit" class="btn primary">Save Changes</button>
        </div>
      </form>
    </div>`;

  const close = () => { host.innerHTML = ''; };
  host.querySelectorAll('[data-we-close]').forEach((el) =>
    el.addEventListener('click', (e) => { if (e.target === el || el.tagName === 'BUTTON') close(); })
  );

  $('#wall-edit-form', host)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = $('#we-err', host);
    const btn = e.currentTarget.querySelector('.primary');
    const fd = new FormData(e.currentTarget);
    errEl.textContent = '';

    let toRoll = null;
    const toRaw = String(fd.get('to') || '').trim();
    if (toRaw) {
      const m = toRaw.match(/ACE081[A-Z]{3}\d{3}/i);
      const s = m ? byRoll(m[0]) : students.find((x) => x.name.toLowerCase() === toRaw.toLowerCase());
      if (!s) { errEl.textContent = 'Pick a classmate from the list, or clear that box.'; return; }
      toRoll = s.roll;
    }

    btn.disabled = true;
    try {
      const patch = {
        body: String(fd.get('body') || ''),
        toRoll,
        visibility: String(fd.get('visibility') || 'batch'),
        tone: Number(fd.get('tone')) || 0,
      };
      if (fd.get('removePhoto') === 'on') patch.photoUrl = null;
      await updatePost(post.id, patch);
      close();
    } catch (ex) {
      errEl.textContent = ex.message;
      btn.disabled = false;
    }
  });
}
