import { CONFIG } from '../config.js';
import { notesForSubject, projectsForRoll } from '../lib/notesStore.js';
import { allPhotos, deletePhoto, photosForStudent } from '../lib/photoStore.js';
import { REMOTE } from '../lib/supabase.js';
import { getState, setState } from '../state.js';
import { esc, $ } from '../utils/dom.js';
import { closeLightbox, isLightboxOpen, openLightbox } from '../utils/lightbox.js';
import {
  avatarImg,
  avatarSrc,
  benchLabel,
  byId,
  datasheetId,
  defaultAvatarForRoll,
  DEFAULT_PROFILE_PLACEHOLDERS,
  deptName,
  matches,
  safeUrl,
  signalKhz,
  students,
} from '../utils/students.js';
import { notesFor } from './notes.js';

const DEPT_SHORT = {
  BCT: 'Computer',
  BEI: 'Electronics',
  BCE: 'Civil',
  BEL: 'Electrical',
};

const ROOM_BY_DEPT = {
  BCT: 'Room 204',
  BEI: 'Lab 102',
  BCE: 'Studio 301',
  BEL: 'Bay 108',
};

const CHIP_SVG = `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="8" y="8" width="16" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><rect x="12" y="12" width="8" height="8" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M12 3v5M20 3v5M12 24v5M20 24v5M3 12h5M3 20h5M24 12h5M24 20h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const CHECK_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="currentColor" opacity="0.18"/><path d="M5 8.2l2 2 4-4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const LINKEDIN_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="2.5" width="15" height="15" rx="3" fill="currentColor" opacity="0.14" stroke="currentColor" stroke-width="1.4"/><path d="M6.5 8.5v5M6.5 6v.5M9.5 13.5v-5m0 1.6c.5-1 1.4-1.6 2.3-1.6 1.2 0 1.7.8 1.7 2.2v2.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
const GITHUB_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.5a7.5 7.5 0 0 0-2.37 14.62c.38.07.52-.16.52-.36v-1.4c-2.1.46-2.55-.89-2.55-.89-.34-.88-.84-1.11-.84-1.11-.69-.47.05-.46.05-.46.76.05 1.16.78 1.16.78.68 1.16 1.78.83 2.21.63.07-.49.27-.83.49-1.02-1.68-.19-3.44-.84-3.44-3.73 0-.82.3-1.5.78-2.03-.08-.19-.34-.96.07-2 0 0 .64-.2 2.08.78a7.2 7.2 0 0 1 3.78 0c1.44-.98 2.08-.78 2.08-.78.41 1.04.15 1.81.07 2 .49.53.78 1.21.78 2.03 0 2.9-1.77 3.54-3.45 3.73.27.23.51.69.51 1.4v2.07c0 .2.14.44.52.36A7.5 7.5 0 0 0 10 2.5z" fill="currentColor"/></svg>`;
const MAIL_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="4.5" width="15" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3.5 6l6.5 4.8L16.5 6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
const ROOM_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 9.5L10 3.5l7 6V16.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 17.5v-5h4v5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`;
const ROCKET_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4c3.5 0 6 2.5 6 6-3.5 3.5-7 5-10 5l-5-5c0-3 1.5-6.5 9-6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M7 13l-3 7 7-3M14.5 9.5h.01" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`;
const USERS_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.5" r="3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3.5 18.5c0-2.7 2.4-4.5 5.5-4.5s5.5 1.8 5.5 4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="16.5" cy="9.5" r="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M16.5 14c2.2 0 4 1.3 4 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
const FOLDER_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2.5 5.5A1.5 1.5 0 0 1 4 4h4l1.6 2H16a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5v-9z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
const LINK_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 9.5l3-3M5 7.5L3.8 8.7a2.2 2.2 0 0 0 3.1 3.1L8.1 10.6M11 8.5l1.2-1.2a2.2 2.2 0 0 0-3.1-3.1L7.9 5.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;
const DRAFTING_CORNER_SVG = `<svg class="ds-blueprint-tr" viewBox="0 0 240 150" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1"><path d="M20 24h200M20 54h200M20 84h200M20 114h200M60 8v132M110 8v132M160 8v132M210 8v132" opacity="0.28"/><rect x="132" y="24" width="46" height="30" rx="2" opacity="0.65"/><path d="M106 39h26M178 39h28M155 54v26" opacity="0.65"/><circle cx="182" cy="104" r="20" stroke-dasharray="4 3" opacity="0.55"/><circle cx="182" cy="104" r="10" opacity="0.55"/></g></svg>`;

const wave = (() => { let d = 'M0 20'; for (let x = 0; x <= 200; x += 4) d += ` L${x} ${20 - Math.sin(x / 7) * 12 * Math.sin(x / 40 + 0.4)}`; return d; })();
const ticks = Array.from({ length: 60 }, (_, i) => {
  const a = (i / 60) * Math.PI * 2;
  const r1 = i % 5 === 0 ? 86 : 91;
  return `<line x1="${100 + Math.cos(a) * r1}" y1="${100 + Math.sin(a) * r1}" x2="${100 + Math.cos(a) * 96}" y2="${100 + Math.sin(a) * 96}"/>`;
}).join('');

const visibleList = () => { const l = students.filter((s) => matches(s, getState().query)); return l.length ? l : students; };
let activeProjModalId = null;
let activeProjIdx = null;

function resolveProjectPhotoSrc(proj) {
  if (proj.resolvedPhotoUrl) return proj.resolvedPhotoUrl;
  if (proj.photoId) {
    const match = allPhotos().find((p) => p.id === proj.photoId);
    if (match?.src) return match.src;
  }
  return proj.photoUrl || '';
}

function buildStudentProjects(s) {
  const fromProfile = Array.isArray(s.projects) && s.projects.length ? s.projects : null;
  const saved = fromProfile || projectsForRoll(s.roll);
  if (saved.length) {
    return saved.map((p) => ({ ...p, resolvedPhoto: resolveProjectPhotoSrc(p) }));
  }
  if (!String(s.project || '').trim()) return [];
  const toolTags = String(s.favoriteTool || '')
    .split(/[•,|/]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 4);
  return [{
    id: 'default-major',
    title: s.project,
    kind: 'Major Project',
    context: `${s.dept} · Batch ${CONFIG.batch}`,
    summary: s.specialization
      ? `${s.specialization} capstone & lab build.`
      : `Batch ${CONFIG.batch} ${deptName(s.dept)} project build.`,
    tags: toolTags,
    github: '',
    demo: '',
    resolvedPhoto: '',
  }];
}

function projectCardHtml(proj, idx) {
  const gh = safeUrl(proj.github);
  const demo = safeUrl(proj.demo);
  const photo = proj.resolvedPhoto || '';
  const hasFooter = gh || demo || photo;
  const badgeLabel = proj.kind || 'Lab Build';

  return `
    <article class="ds-proj-card is-clickable ${photo ? 'has-photo' : ''}" data-proj-open="${idx}" tabindex="0" role="button" aria-label="View details for ${esc(proj.title)}">
      <div class="ds-proj-head">
        <h4>${esc(proj.title)}</h4>
        <span class="ds-proj-badge">${esc(badgeLabel)}</span>
      </div>
      ${proj.summary ? `<p class="ds-proj-desc">${esc(proj.summary)}</p>` : ''}
      ${proj.tags?.length ? `
        <div class="ds-proj-tags">
          ${proj.tags.map((t) => `<span>[${esc(t)}]</span>`).join('')}
        </div>` : ''}
      ${hasFooter ? `
        <div class="ds-proj-links">
          ${LINK_SVG}
          <span>
            ${gh ? `<a href="${esc(gh)}" target="_blank" rel="noopener noreferrer">GitHub Repo</a>` : ''}
            ${gh && demo ? ' &bull; ' : ''}
            ${demo ? `<a href="${esc(demo)}" target="_blank" rel="noopener noreferrer">Demo Video</a>` : ''}
            ${(gh || demo) && photo ? ' &bull; ' : ''}
            ${photo ? `<button type="button" class="ds-proj-photo-btn" data-proj-photo="${idx}">Project Photo (1)</button>` : ''}
          </span>
        </div>` : ''}
      <span class="ds-proj-more">View details &rarr;</span>
      ${photo ? `
        <button type="button" class="ds-proj-polaroid" data-proj-photo="${idx}" aria-label="Preview photo for ${esc(proj.title)}">
          <img src="${esc(photo)}" alt="${esc(proj.title)}" loading="lazy" />
        </button>` : ''}
    </article>`;
}

function projectDetailBody(s, projects, projIdx) {
  const proj = projects[projIdx];
  if (!proj) return '';
  const gh = safeUrl(proj.github);
  const demo = safeUrl(proj.demo);
  const photo = proj.resolvedPhoto || '';
  const badge = [proj.kind || 'Project', proj.context].filter(Boolean).join(' · ');

  return `
    <div class="ds-proj-detail">
      <div class="ds-proj-detail-top">
        <button type="button" class="btn ds-btn" data-proj-back>← Back to Profile</button>
        ${projects.length > 1 ? `
          <div class="ds-proj-detail-nav">
            <button type="button" class="btn ds-btn" data-proj-step="-1">‹ Prev Build</button>
            <span>${projIdx + 1} / ${projects.length}</span>
            <button type="button" class="btn ds-btn" data-proj-step="1">Next Build ›</button>
          </div>` : ''}
      </div>

      <div class="ds-proj-detail-card">
        <div class="ds-proj-detail-main">
          <span class="ds-proj-badge">${esc(badge)}</span>
          <h3>${esc(proj.title)}</h3>
          <p class="ds-proj-detail-by">Built by <b>${esc(s.name)}</b> (${esc(s.roll)})</p>
          ${proj.summary
            ? `<p class="ds-proj-detail-desc">${esc(proj.summary)}</p>`
            : '<p class="ds-proj-detail-desc is-muted">No description provided yet.</p>'}
          ${proj.tags?.length ? `
            <div class="ds-proj-tags">
              ${proj.tags.map((t) => `<span>[${esc(t)}]</span>`).join('')}
            </div>` : ''}
          ${(gh || demo) ? `
            <div class="ds-proj-detail-actions">
              ${gh ? `<a class="btn ds-btn" href="${esc(gh)}" target="_blank" rel="noopener noreferrer">${GITHUB_SVG} <span>Open GitHub Repo</span></a>` : ''}
              ${demo ? `<a class="btn primary ds-btn-next" href="${esc(demo)}" target="_blank" rel="noopener noreferrer">▶ Watch Demo</a>` : ''}
            </div>` : ''}
        </div>
        ${photo ? `
          <button type="button" class="ds-proj-detail-photo" data-proj-photo="${projIdx}" aria-label="Zoom project photo for ${esc(proj.title)}">
            <img src="${esc(photo)}" alt="${esc(proj.title)}" />
            <span>Click to zoom</span>
          </button>` : ''}
      </div>
    </div>`;
}

export function renderModal() {
  const root = $('#modal-root');
  const st = getState();
  if (!st.modalId) {
    activeProjModalId = null;
    activeProjIdx = null;
    root.innerHTML = '';
    document.body.classList.remove('modal-open');
    return;
  }
  if (activeProjModalId !== st.modalId || st.gallery) {
    activeProjModalId = st.modalId;
    activeProjIdx = null;
  }
  const s = byId(st.modalId); if (!s) return;

  const list = visibleList();
  const notes = notesFor(s.id).length;
  const privateNotesCount = notesForSubject(s.roll).length;
  const totalNotesCount = notes + privateNotesCount;
  const stuPhotos = photosForStudent(s);
  const isMe = st.user?.roll?.toUpperCase() === s.roll.toUpperCase();
  const canEditProfile = isMe || Boolean(st.user?.isAdmin);
  const canAdd = !REMOTE || Boolean(st.user);

  const projects = buildStudentProjects(s);
  const linkedinHref = safeUrl(s.linkedin);
  const firstGithub = projects.map((p) => safeUrl(p.github)).find(Boolean) || '';
  const deptLabel = deptName(s.dept);
  const deptShort = DEPT_SHORT[s.dept] || deptLabel;
  const roomShort = ROOM_BY_DEPT[s.dept] || 'Campus';
  const focusHeadline = s.specialization
    ? `${deptLabel.toUpperCase()} — ${s.specialization.toUpperCase()}`
    : deptLabel.toUpperCase();
  const finalProjectText = s.project || projects[0]?.title || '—';

  document.body.classList.add('modal-open');

  root.innerHTML = `
  <div class="backdrop" data-close>
    <article class="datasheet" role="dialog" aria-modal="true" aria-labelledby="ds-name">
      <span class="ds-rivet tl" aria-hidden="true"></span>
      <span class="ds-rivet tr" aria-hidden="true"></span>
      <span class="ds-rivet bl" aria-hidden="true"></span>
      <span class="ds-rivet br" aria-hidden="true"></span>
      ${DRAFTING_CORNER_SVG}

      <header class="ds-head">
        <span class="ds-head-chip">${CHIP_SVG}</span>
        <div class="ds-head-title">
          <h2>ACEM BATCH ${CONFIG.batch} // STUDENT PROFILE</h2>
          <span class="ds-status-pill">${CHECK_SVG} ACTIVE PROFILE &bull; VERIFIED</span>
        </div>
        <button type="button" class="close ds-close" data-close aria-label="Close">✕</button>
      </header>

      ${st.gallery ? galleryBody(s, stuPhotos, canAdd) : (activeProjIdx !== null && projects[activeProjIdx] ? projectDetailBody(s, projects, activeProjIdx) : `
      <div class="ds-body">
        <div class="ds-photo">
          <span class="ds-slip s1" aria-hidden="true"></span>
          <span class="ds-slip s2" aria-hidden="true"></span>
          <span class="ds-photo-tape t1" aria-hidden="true"></span>
          <span class="ds-photo-tape t2" aria-hidden="true"></span>
          <svg viewBox="0 0 200 200" class="ring" aria-hidden="true">
            <circle cx="100" cy="100" r="88" class="ring-a"/>
            <circle cx="100" cy="100" r="82" class="ring-b"/>
            <g class="ring-t">${ticks}</g>
            <polygon points="100,2 96,11 104,11" class="ring-needle"/>
            <polygon points="100,198 96,189 104,189" class="ring-needle"/>
            <polygon points="2,100 11,96 11,104" class="ring-needle"/>
            <polygon points="198,100 189,96 189,104" class="ring-needle"/>
          </svg>
          <button type="button" class="ds-avatar" data-act="avatar" aria-label="Preview profile photo of ${esc(s.name)}">${avatarImg(s)}</button>
          <span class="ds-id">ID: ${esc(datasheetId(s))}</span>
        </div>

        <div class="ds-info">
          <h3 id="ds-name">${esc(s.name.toUpperCase())}</h3>
          <p class="ds-roll">Roll No: ${esc(s.roll)} &bull; ACEM Batch ${CONFIG.batch} &bull; ${esc(s.dept)} (${esc(deptShort)})</p>

          <div class="ic-chip">
            <span class="ic-chip-icon">${CHIP_SVG}</span>
            <div class="ic-chip-copy">
              <small>DEPARTMENT / FOCUS:</small>
              <strong>${esc(focusHeadline)}</strong>
            </div>
          </div>

          <div class="ds-links-row">
            ${linkedinHref ? `<a class="ds-link-pill" href="${esc(linkedinHref)}" target="_blank" rel="noopener noreferrer">${LINKEDIN_SVG}<span>LinkedIn</span></a>` : ''}
            ${firstGithub ? `<a class="ds-link-pill" href="${esc(firstGithub)}" target="_blank" rel="noopener noreferrer">${GITHUB_SVG}<span>GitHub</span></a>` : ''}
            <button type="button" class="ds-link-pill" data-act="note">${MAIL_SVG}<span>Leave Note</span></button>
            <span class="ds-link-pill is-static">${ROOM_SVG}<span>${esc(roomShort)} &middot; ${esc(benchLabel(s.bench))}</span></span>
          </div>

          <blockquote class="ds-quote">
            <span class="ds-quote-tape" aria-hidden="true"></span>
            <small><span class="ds-quote-mark" aria-hidden="true">❝</span> FAVORITE MEMORY &amp; YEARBOOK QUOTE:</small>
            <p class="ds-quote-text">${s.quote ? `“${esc(s.quote)}”` : `“ACEM Batch ${CONFIG.batch} · ${esc(deptLabel)}”`}</p>
            <span class="ds-quote-attr">— ${esc(benchLabel(s.bench))}, Batch ${CONFIG.batch}</span>
          </blockquote>
        </div>
      </div>

      <dl class="ds-meta">
        <div class="ds-meta-item">
          <span class="ds-meta-icon">${ROCKET_SVG}</span>
          <div>
            <dt>Final Project:</dt>
            <dd>${esc(finalProjectText)}</dd>
          </div>
        </div>
        <div class="ds-meta-item">
          <span class="ds-meta-icon">${USERS_SVG}</span>
          <div>
            <dt>Lab Partner:</dt>
            <dd>${esc(s.labPartner || '—')}</dd>
          </div>
        </div>
        <div class="ds-meta-item">
          <span class="ds-meta-icon">${CHIP_SVG}</span>
          <div>
            <dt>Favorite Tool:</dt>
            <dd>${esc(s.favoriteTool || '—')}</dd>
          </div>
        </div>
      </dl>

      <section class="ds-projects" aria-label="Projects and lab builds">
        <div class="ds-sec-head">
          ${FOLDER_SVG}
          <h3>Projects &amp; Lab Builds</h3>
          <span class="ds-sec-rule" aria-hidden="true"></span>
          ${canEditProfile ? `<button type="button" class="ds-sec-edit" data-act="edit-me">+ Manage</button>` : ''}
        </div>
        ${projects.length
          ? `<div class="ds-proj-grid">${projects.map(projectCardHtml).join('')}</div>`
          : `<div class="ds-proj-empty">
               <span>No project builds added yet.</span>
               ${canEditProfile ? '<button type="button" class="ds-sec-edit" data-act="edit-me">+ Add Project</button>' : ''}
             </div>`}
      </section>

      <div class="ds-scope">
        <span class="scope-read">SIGNAL: MEMORY RETRIEVED // CH1: ${signalKhz(s)} kHz</span>
        <svg viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true"><path d="${wave}" /></svg>
      </div>`)}

      <footer class="ds-foot">
        <button type="button" class="btn ds-btn" data-nav="-1">← PREV</button>
        <button type="button" class="btn ds-btn" data-act="note">✎ NOTES &amp; MEMOIR${totalNotesCount ? ` (${totalNotesCount})` : ''}</button>
        ${canEditProfile ? `<button type="button" class="btn ds-btn" data-act="edit-me">✎ ${isMe ? 'EDIT PROFILE' : 'EDIT (ADMIN)'}</button>` : ''}
        <button type="button" class="btn ds-btn" data-act="gallery">▣ ${st.gallery ? 'PROFILE' : `GALLERY (${stuPhotos.length})`}</button>
        <button type="button" class="btn primary ds-btn-next" data-nav="1">NEXT →</button>
      </footer>
    </article>
  </div>`;

  const idx = list.findIndex((x) => x.id === s.id);
  root.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', (e) => { if (e.target === el) closeModal(); }));
  root.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => {
    const n = list[(idx + Number(b.dataset.nav) + list.length) % list.length];
    setState({ modalId: n.id });
  }));
  root.querySelectorAll('[data-act="note"]').forEach((b) => b.addEventListener('click', () => setState({ noteId: s.id })));
  root.querySelectorAll('[data-act="edit-me"]').forEach((b) => b.addEventListener('click', () => {
    closeModal();
    setState({ profileEditOpen: true, profileEditRoll: s.roll });
  }));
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

  const projPhotos = projects
    .map((p, i) => ({ proj: p, idx: i, src: p.resolvedPhoto }))
    .filter((x) => Boolean(x.src));
  root.querySelectorAll('[data-proj-photo]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetIdx = Number(btn.dataset.projPhoto);
      const startAt = Math.max(0, projPhotos.findIndex((x) => x.idx === targetIdx));
      if (!projPhotos.length) return;
      openLightbox({
        items: projPhotos.map((x) => ({
          src: x.src,
          alt: `${x.proj.title} — ${s.name}`,
          title: x.proj.title,
          subtitle: `${s.name} (${s.roll}) · ${x.proj.kind || 'Project'}`,
          avatarHtml: avatarImg(s, 'vault-mini-avatar'),
        })),
        index: startAt,
      });
    });
  });

  root.querySelectorAll('[data-proj-open]').forEach((card) => {
    const openProj = (e) => {
      if (e.target.closest('a, [data-proj-photo]')) return;
      activeProjIdx = Number(card.dataset.projOpen);
      renderModal();
    };
    card.addEventListener('click', openProj);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openProj(e);
      }
    });
  });
  root.querySelector('[data-proj-back]')?.addEventListener('click', () => {
    activeProjIdx = null;
    renderModal();
  });
  root.querySelectorAll('[data-proj-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!projects.length || activeProjIdx === null) return;
      activeProjIdx = (activeProjIdx + Number(btn.dataset.projStep) + projects.length) % projects.length;
      renderModal();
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
