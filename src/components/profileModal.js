import { CONFIG } from '../config.js';
import { notesForSubject } from '../lib/notesStore.js';
import { deletePhoto, photosForStudent } from '../lib/photoStore.js';
import { REMOTE } from '../lib/supabase.js';
import { getState, setState } from '../state.js';
import { esc, $ } from '../utils/dom.js';
import { closeLightbox, isLightboxOpen, openLightbox } from '../utils/lightbox.js';
import { avatarImg, avatarSrc, benchLabel, byId, datasheetId, defaultAvatarForRoll, DEFAULT_PROFILE_PLACEHOLDERS, deptName, matches, signalKhz, students } from '../utils/students.js';
import { notesFor } from './notes.js';

const wave = (() => { let d = 'M0 20'; for (let x = 0; x <= 200; x += 4) d += ` L${x} ${20 - Math.sin(x / 7) * 12 * Math.sin(x / 40 + 0.4)}`; return d; })();
const ticks = Array.from({ length: 60 }, (_, i) => { const a = (i / 60) * Math.PI * 2, r1 = i % 5 ? 92 : 88; return `<line x1="${100 + Math.cos(a) * r1}" y1="${100 + Math.sin(a) * r1}" x2="${100 + Math.cos(a) * 96}" y2="${100 + Math.sin(a) * 96}"/>`; }).join('');

const visibleList = () => { const l = students.filter((s) => matches(s, getState().query)); return l.length ? l : students; };

export function renderModal() {
  const root = $('#modal-root');
  const st = getState();
  if (!st.modalId) { root.innerHTML = ''; document.body.classList.remove('modal-open'); return; }
  const s = byId(st.modalId); if (!s) return;
  const list = visibleList();
  const notes = notesFor(s.id).length;
  const privateNotesCount = notesForSubject(s.roll).length;
  const stuPhotos = photosForStudent(s);
  const isMe = st.user?.roll?.toUpperCase() === s.roll.toUpperCase();
  const canEditProfile = isMe || Boolean(st.user?.isAdmin);
  const canAdd = !REMOTE || Boolean(st.user);
  document.body.classList.add('modal-open');

  root.innerHTML = `
  <div class="backdrop" data-close>
    <article class="datasheet" role="dialog" aria-modal="true" aria-labelledby="ds-name">
      <header class="ds-head">
        <svg class="brand-chip" viewBox="0 0 32 32"><rect x="8" y="8" width="16" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3v5M20 3v5M12 24v5M20 24v5M3 12h5M3 20h5M24 12h5M24 20h5" stroke="currentColor" stroke-width="2"/></svg>
        <div><h2>STUDENT PROFILE // DATASHEET ID</h2><p>STATUS: CONNECTED // ACTIVE</p></div>
        <button class="close" data-close aria-label="Close">✕</button>
      </header>

      ${st.gallery ? galleryBody(s, stuPhotos, canAdd) : `
      <div class="ds-body">
        <div class="ds-photo">
          <svg viewBox="0 0 200 200" class="ring" aria-hidden="true"><circle cx="100" cy="100" r="84" class="ring-a"/><g class="ring-t">${ticks}</g><path d="M4 100h20M176 100h20" class="ring-pulse"/></svg>
          <button class="ds-avatar" data-act="avatar" aria-label="Preview profile photo of ${esc(s.name)}">${avatarImg(s)}</button>
          <span class="ds-id">ID: ${esc(datasheetId(s))}</span>
        </div>
        <div class="ds-info">
          <h3 id="ds-name">${esc(s.name.toUpperCase())}</h3>
          <p class="ds-roll">Roll No: ${esc(s.roll)} &nbsp;|&nbsp; ACEM Batch ${CONFIG.batch}</p>
          <div class="ic-chip"><small>DEPARTMENT / FOCUS:</small><strong>${esc((s.specialization || deptName(s.dept)).toUpperCase())}</strong></div>
          <div class="station"><svg viewBox="0 0 32 32"><rect x="8" y="8" width="16" height="16" rx="2" fill="currentColor"/><path d="M12 3v5M20 3v5M12 24v5M20 24v5M3 12h5M3 20h5M24 12h5M24 20h5" stroke="currentColor" stroke-width="2"/></svg>
            <span><small>MEM-CHIP / CLASSROOM STATION:</small><strong>${esc(benchLabel(s.bench).toUpperCase())}</strong></span></div>
        </div>
      </div>

      <blockquote class="ds-quote"><small>FAVORITE MEMORY &amp; QUOTE:</small><p>${s.quote ? `“${esc(s.quote)}”` : `ACEM Batch ${CONFIG.batch} · ${esc(deptName(s.dept))}`}</p></blockquote>

      <dl class="ds-meta">
        <div><dt>Final Project:</dt><dd>${esc(s.project || '—')}</dd></div>
        <div><dt>Lab Partner:</dt><dd>${esc(s.labPartner || '—')}</dd></div>
        <div><dt>Favorite Tool:</dt><dd>${esc(s.favoriteTool || '—')}</dd></div>
      </dl>

      <div class="ds-scope">
        <span class="scope-rail"></span>
        <svg viewBox="0 0 200 40" preserveAspectRatio="none"><path d="${wave}" /></svg>
        <span class="scope-rail"></span>
        <div class="scope-read"><span>CH1: ${signalKhz(s)} kHz</span><span>SIGNAL: MEMORY RETRIEVED</span></div>
      </div>`}

      <footer class="ds-foot">
        <button class="btn" data-nav="-1">← PREV</button>
        <button class="btn" data-act="note">✎ NOTES &amp; MEMOIR${(notes + privateNotesCount) ? ` (${notes + privateNotesCount})` : ''}</button>
        ${canEditProfile ? `<button class="btn" data-act="edit-me">✎ ${isMe ? 'EDIT PROFILE' : 'EDIT (ADMIN)'}</button>` : ''}
        <button class="btn" data-act="gallery">▣ ${st.gallery ? 'PROFILE' : `GALLERY (${stuPhotos.length})`}</button>
        <button class="btn primary" data-nav="1">NEXT →</button>
      </footer>
    </article>
  </div>`;

  const idx = list.findIndex((x) => x.id === s.id);
  root.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', (e) => { if (e.target === el) closeModal(); }));
  root.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => {
    const n = list[(idx + Number(b.dataset.nav) + list.length) % list.length];
    setState({ modalId: n.id });
  }));
  root.querySelector('[data-act="note"]').addEventListener('click', () => setState({ noteId: s.id }));
  root.querySelector('[data-act="edit-me"]')?.addEventListener('click', () => {
    closeModal();
    setState({ profileEditOpen: true, profileEditRoll: s.roll });
  });
  root.querySelector('[data-act="add-stu-photo"]')?.addEventListener('click', () => {
    if (!canAdd) { setState({ authOpen: true }); return; }
    closeModal();
    setState({ mode: 'class', view: 'vault', uploadOpen: true, uploadPreselect: { subjectRoll: s.roll } });
  });
  root.querySelector('[data-act="gallery"]').addEventListener('click', () => setState({ gallery: !st.gallery }));
  root.querySelector('[data-act="avatar"]')?.addEventListener('click', () => {
    openLightbox({
      items: [{
        src: avatarSrc(s),
        alt: `Profile photo of ${s.name}`,
        title: s.name,
        subtitle: `${s.roll} · Profile Photo`,
        fallbackName: s.name,
        fallbackSrc: defaultAvatarForRoll(s.roll),
      }],
    });
  });
  root.querySelectorAll('[data-gallery-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openLightbox({
        items: stuPhotos.map((p, i) => {
          const canDel = p.source !== 'static' && (p.mine || st.user?.isAdmin);
          return {
            photoRef: p,
            src: p.src,
            alt: `${p.title || 'Memory photo'} — ${s.name}`,
            title: p.title || s.name,
            subtitle: `${s.roll} · Gallery Photo ${i + 1} of ${stuPhotos.length}`,
            avatarHtml: avatarImg(s, 'vault-mini-avatar'),
            footerHtml: canDel ? '<button type="button" class="btn um-danger-btn" data-lb-action="delete">Delete</button>' : '',
          };
        }),
        index: Number(btn.dataset.galleryIdx),
        onAction: async (actBtn, item) => {
          if (actBtn.dataset.lbAction === 'delete' && item.photoRef) {
            if (!window.confirm('Delete this uploaded photo?')) return;
            try {
              await deletePhoto(item.photoRef);
              closeLightbox(true);
            } catch (ex) {
              window.alert(ex.message);
            }
          }
        },
      });
    });
  });
  root.querySelector('.close').focus();
}

function galleryBody(s, stuPhotos, canAdd) {
  const imgs = stuPhotos.length
    ? stuPhotos.map((p, i) => `<button class="ds-gallery-item" data-gallery-idx="${i}" aria-label="Preview photo ${i + 1} of ${esc(s.name)}"><img src="${esc(p.src)}" alt="${esc(p.title || s.name)}" loading="lazy"/></button>`).join('')
    : DEFAULT_PROFILE_PLACEHOLDERS.map((src) => `<div class="ds-gallery-item ds-gallery-placeholder"><img src="${esc(src)}" alt="" loading="lazy"/><span>Placeholder</span></div>`).join('');
  return `<div class="ds-gallery">
    <div class="ds-gallery-head">
      <h3>${esc(s.name)} — Gallery (${stuPhotos.length})</h3>
      <button type="button" class="btn primary" data-act="add-stu-photo">${canAdd ? '+ Add Photo' : 'Sign in to Add Photo'}</button>
    </div>
    <div class="grid">${imgs}</div>
  </div>`;
}

export function closeModal() { closeLightbox(true); setState({ modalId: null, gallery: false }); }

export function initModalKeys() {
  document.addEventListener('keydown', (e) => {
    if (isLightboxOpen()) return;
    const st = getState();
    if (st.uploadOpen) { if (e.key === 'Escape') setState({ uploadOpen: false, uploadPreselect: null }); return; }
    if (st.profileEditOpen) { if (e.key === 'Escape') setState({ profileEditOpen: false, profileEditRoll: null }); return; }
    if (st.accountOpen) { if (e.key === 'Escape') setState({ accountOpen: false }); return; }
    if (st.noteId) { if (e.key === 'Escape') setState({ noteId: null }); return; }
    if (!st.modalId) return;
    if (e.key === 'Escape') closeModal();
    if (e.key === 'ArrowRight') $('[data-nav="1"]')?.click();
    if (e.key === 'ArrowLeft') $('[data-nav="-1"]')?.click();
  });
}
