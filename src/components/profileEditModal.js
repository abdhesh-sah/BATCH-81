// Modal for a signed-in student (or admin) to edit a live datasheet, custom avatar, and project builds.
import { CONFIG } from '../config.js';
import { projectsForRoll } from '../lib/notesStore.js';
import { photosForStudent } from '../lib/photoStore.js';
import {
  cleanupUnusedProfileFile,
  deleteProfileOverride,
  saveProfile,
  uploadAvatarPhoto,
  uploadProjectPhoto,
} from '../lib/profileStore.js';
import { REMOTE } from '../lib/supabase.js';
import { getState, setState } from '../state.js';
import { $, esc } from '../utils/dom.js';
import { ALLOWED_IMAGE_ACCEPT, formatBytes, MAX_RAW_BYTES, validateImageFile } from '../utils/imageCompress.js';
import { avatarFallbackSrc, avatarSrc, byRoll, defaultAvatarForRoll, deptName } from '../utils/students.js';

const DEPT_SHORT = {
  BCT: 'COMPUTER',
  BEI: 'ELECTRONICS',
  BCE: 'CIVIL',
  BEL: 'ELECTRICAL',
};

const BENCH_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8h14M5 8v6M15 8v6M4 11h12M6 5h8v3H6z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CHIP_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="5" y="5" width="10" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 2v3M12 2v3M8 15v3M12 15v3M2 8h3M2 12h3M15 8h3M15 12h3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
const USERS_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="7.5" cy="7" r="2.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3 15.5c0-2.2 2-3.8 4.5-3.8s4.5 1.6 4.5 3.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="13.5" cy="8" r="1.8" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M13.5 11.8c1.8 0 3.3 1.1 3.5 3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;
const LINK_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8.2 11.8l3.6-3.6M6.5 9.5L5 11a2.6 2.6 0 0 0 3.7 3.7l1.5-1.5M13.5 10.5L15 9a2.6 2.6 0 0 0-3.7-3.7L9.8 6.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
const TOOL_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.7 3.8a3.8 3.8 0 0 0-4.9 4.9L3.6 12.9a1.4 1.4 0 0 0 2 2l4.2-4.2a3.8 3.8 0 0 0 4.9-4.9l-2.1 2.1-1.9-1.9 2-2.2z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
const ROCKET_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M11.8 3.2c2.9 0 5 2.1 5 5-2.9 2.9-5.8 4.2-8.3 4.2L4.3 8.2c0-2.5 1.3-5 7.5-5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M5.8 10.8L3.5 16.5l5.7-2.3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
const FOLDER_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2.5 5.5A1.5 1.5 0 0 1 4 4h4l1.6 2H16a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5v-9z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
const CAM_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="5.5" width="15" height="10.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M6.5 5.5L8 3.5h4l1.5 2" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="10" cy="10.8" r="2.6" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`;
const TRASH_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5.5h12M7.5 5.5V4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.5M6 5.5l.8 10a1.2 1.2 0 0 0 1.2 1.1h4a1.2 1.2 0 0 0 1.2-1.1l.8-10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
const GITHUB_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5a6.5 6.5 0 0 0-2.05 12.67c.32.06.44-.14.44-.31v-1.2c-1.82.4-2.2-.77-2.2-.77-.3-.76-.73-.96-.73-.96-.6-.41.04-.4.04-.4.66.05 1.01.68 1.01.68.59 1 1.54.71 1.92.55.06-.43.23-.71.42-.88-1.45-.16-2.98-.72-2.98-3.23 0-.71.26-1.3.68-1.76-.07-.17-.3-.83.06-1.73 0 0 .55-.18 1.8.67a6.2 6.2 0 0 1 3.28 0c1.25-.85 1.8-.67 1.8-.67.36.9.13 1.56.06 1.73.42.46.68 1.05.68 1.76 0 2.52-1.53 3.07-2.99 3.23.24.2.45.6.45 1.21v1.8c0 .17.12.37.44.31A6.5 6.5 0 0 0 8 1.5z" fill="currentColor"/></svg>`;
const YT_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="3.5" width="13" height="9" rx="2.5" fill="currentColor"/><path d="M6.6 5.8l3.8 2.2-3.8 2.2z" fill="#fff"/></svg>`;
const CHECK_CIRCLE_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M6.8 10.2l2.2 2.2 4.3-4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const RESET_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 8.5A6 6 0 1 1 6 14.5M4.5 4.5v4h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function seedProjects(stu) {
  if (Array.isArray(stu.projects) && stu.projects.length) {
    return stu.projects.map((p) => ({ ...p }));
  }
  const saved = projectsForRoll(stu.roll);
  if (saved.length) return saved.map((p) => ({ ...p }));
  if (!String(stu.project || '').trim()) return [];
  const toolTags = String(stu.favoriteTool || '')
    .split(/[•,|/]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 4);
  return [{
    id: null,
    title: stu.project,
    kind: 'Major Project',
    context: `${stu.dept} · Batch ${CONFIG.batch}`,
    summary: stu.specialization ? `${stu.specialization} capstone & lab build.` : '',
    tags: toolTags,
    github: '',
    demo: '',
    photoId: '',
    photoUrl: '',
  }];
}

function cleanLinkLabel(url) {
  return String(url || '').replace(/^https?:\/\/(www\.)?/i, '').slice(0, 32);
}

export function renderProfileEditModal() {
  const root = $('#profile-edit-root') ?? Object.assign(document.body.appendChild(document.createElement('div')), { id: 'profile-edit-root' });
  const st = getState();
  if (!st.profileEditOpen) { root.innerHTML = ''; return; }
  if (!st.user) {
    queueMicrotask(() => setState({ profileEditOpen: false, profileEditRoll: null, authOpen: true }));
    root.innerHTML = '';
    return;
  }

  const targetRoll = String(st.profileEditRoll || st.user.roll || '').trim().toUpperCase();
  const isMe = targetRoll === st.user.roll?.toUpperCase();
  if (!isMe && !st.user.isAdmin) {
    queueMicrotask(() => setState({ profileEditOpen: false, profileEditRoll: null }));
    root.innerHTML = '';
    return;
  }

  const stu = byRoll(targetRoll) || st.user.student;
  if (!stu) { root.innerHTML = ''; return; }

  let pendingRawAvatarUrl = stu.rawAvatarUrl || '';
  let pendingPreviewUrl = avatarSrc(stu);
  const tempUploadedUrls = [];
  let busy = false;

  let formState = {
    bench: String(stu.bench || 1),
    specialization: stu.specialization || '',
    project: stu.project || '',
    labPartner: stu.labPartner || '',
    favoriteTool: stu.favoriteTool || '',
    linkedin: stu.linkedin || '',
    quote: stu.quote || '',
  };

  let projects = seedProjects(stu);
  let editingProjIdx = null; // null | number
  let projDraft = null;
  let projBusy = false;

  const stuPhotos = photosForStudent(stu);
  const resolvePhotoThumb = (p) => {
    if (p.resolvedPhotoUrl) return p.resolvedPhotoUrl;
    if (p.photoId) {
      const m = stuPhotos.find((x) => x.id === p.photoId);
      if (m?.src) return m.src;
    }
    return p.photoUrl || '';
  };

  const syncDraftFromDom = () => {
    const form = $('#profile-edit-form', root);
    if (!form) return;
    formState = {
      bench: form.querySelector('[name="bench"]')?.value ?? formState.bench,
      specialization: form.querySelector('[name="specialization"]')?.value ?? formState.specialization,
      project: form.querySelector('[name="project"]')?.value ?? formState.project,
      labPartner: form.querySelector('[name="labPartner"]')?.value ?? formState.labPartner,
      favoriteTool: form.querySelector('[name="favoriteTool"]')?.value ?? formState.favoriteTool,
      linkedin: form.querySelector('[name="linkedin"]')?.value ?? formState.linkedin,
      quote: form.querySelector('[name="quote"]')?.value ?? formState.quote,
    };
  };

  const cleanupTempUploads = async (keepUrls = new Set()) => {
    const keep = keepUrls instanceof Set ? keepUrls : new Set(keepUrls ? [keepUrls] : []);
    for (const u of tempUploadedUrls) {
      if (u && !keep.has(u)) {
        try { await cleanupUnusedProfileFile(u, stu.roll); } catch { /* ignore */ }
      }
    }
  };

  const closeAndCleanup = async () => {
    await cleanupTempUploads(new Set());
    setState({ profileEditOpen: false, profileEditRoll: null });
  };

  const draw = (err = '') => {
    const deptShort = DEPT_SHORT[stu.dept] || deptName(stu.dept).toUpperCase();
    const quoteLen = (formState.quote || '').length;

    root.innerHTML = `
      <div class="backdrop auth-backdrop" data-close>
        <form class="auth-card hub-modal-wide pe-card" id="profile-edit-form" role="dialog" aria-modal="true" aria-labelledby="pe-title">
          <span class="ds-rivet tl" aria-hidden="true"></span>
          <span class="ds-rivet tr" aria-hidden="true"></span>
          <span class="ds-rivet bl" aria-hidden="true"></span>
          <span class="ds-rivet br" aria-hidden="true"></span>
          <button type="button" class="close ds-close pe-close" data-close aria-label="Close">✕</button>

          <div class="pe-header">
            <h3 id="pe-title">${isMe ? 'Edit My Datasheet' : `Edit Datasheet (Admin) — ${esc(stu.name)}`}</h3>
            <span class="pe-stamp">BATCH ${CONFIG.batch} &bull; ${esc(stu.dept)} // ${esc(deptShort)}</span>
          </div>
          <p class="auth-sub pe-sub">
            ${isMe ? 'Signed in as' : 'Editing profile for'} <b>${esc(stu.name)}</b> (${esc(stu.roll)}) &bull;
            ${REMOTE ? 'Profile is live for classmates to view' : 'Saved locally in this browser'}
            <span class="pe-live-dot" aria-hidden="true"></span>
          </p>

          <div class="pe-avatar-row">
            <span class="pe-tape-tl" aria-hidden="true"></span>
            <span class="pe-tape-br" aria-hidden="true"></span>
            <span class="pe-paperclip" aria-hidden="true"></span>
            <img id="pe-avatar-preview" class="pe-avatar-img" src="${esc(pendingPreviewUrl)}" alt="${esc(stu.name)}" data-fallback="${esc(stu.name)}" data-fallback-src="${esc(defaultAvatarForRoll(stu.roll))}" />
            <div class="pe-avatar-meta">
              <div class="pe-avatar-btns">
                <label class="btn pe-upload-btn" for="pe-avatar-file">${CAM_SVG}<span>Change Portrait Photo</span></label>
                ${pendingRawAvatarUrl ? `<button type="button" class="pe-remove-btn" id="pe-avatar-remove">${TRASH_SVG}<span>Remove Custom Portrait</span></button>` : ''}
              </div>
              <input id="pe-avatar-file" type="file" accept="${ALLOWED_IMAGE_ACCEPT}" hidden />
              <small class="pe-hint">JPG, PNG, WebP &middot; Max ${formatBytes(MAX_RAW_BYTES)} &middot; Auto-optimized for yearbook view${!isMe ? ` (${esc(stu.roll)})` : ''}</small>
            </div>
          </div>

          <div class="pe-grid">
            <div class="pe-field">
              <label for="pe-bench">${BENCH_SVG}<span>Classroom Bench</span></label>
              <select id="pe-bench" name="bench">
                ${CONFIG.benches.map((b) => `<option value="${b.id}" ${Number(formState.bench) === b.id ? 'selected' : ''}>${esc(b.label)} — ${esc(b.focus)}</option>`).join('')}
              </select>
            </div>
            <div class="pe-field">
              <label for="pe-spec">${CHIP_SVG}<span>Specialization / Focus</span></label>
              <input id="pe-spec" name="specialization" maxlength="120" value="${esc(formState.specialization)}" placeholder="e.g. Embedded Systems, Robotics, IoT" />
            </div>
            <div class="pe-field">
              <label for="pe-partner">${USERS_SVG}<span>Lab Partner</span></label>
              <input id="pe-partner" name="labPartner" maxlength="80" value="${esc(formState.labPartner)}" placeholder="Name of your lab partner" />
            </div>
            <div class="pe-field">
              <label for="pe-linkedin">${LINK_SVG}<span>LinkedIn or Portfolio URL</span></label>
              <input id="pe-linkedin" name="linkedin" maxlength="200" value="${esc(formState.linkedin)}" placeholder="https://linkedin.com/in/your-handle" />
            </div>
            <div class="pe-field">
              <label for="pe-proj">${ROCKET_SVG}<span>Final / Favorite Project</span></label>
              <input id="pe-proj" name="project" maxlength="160" value="${esc(formState.project)}" placeholder="e.g. Auto billing system" />
            </div>
            <div class="pe-field">
              <label for="pe-tool">${TOOL_SVG}<span>Favorite Tool / Stack</span></label>
              <input id="pe-tool" name="favoriteTool" maxlength="80" value="${esc(formState.favoriteTool)}" placeholder="e.g. Oscilloscope · KiCad · VS Code" />
            </div>
          </div>

          <div class="pe-field pe-quote-field">
            <label for="pe-quote"><span class="pe-q-mark" aria-hidden="true">❝</span><span>Yearbook Quote / Favorite Memory</span></label>
            <div class="pe-quote-wrap">
              <textarea id="pe-quote" name="quote" rows="2" maxlength="280" placeholder="A quote or memory to show on your yearbook card and datasheet...">${esc(formState.quote)}</textarea>
              <span class="pe-char-count" id="pe-quote-count">${quoteLen} / 280</span>
            </div>
          </div>

          <section class="pe-projects" aria-label="My Projects">
            <div class="pe-proj-header">
              <div>
                <h4>${FOLDER_SVG}<span>My Projects</span></h4>
                <p class="pe-proj-sub">Showcase your lab builds, mini-projects, or major project. Visible on your profile card.</p>
              </div>
              <button type="button" class="pe-add-proj-btn" id="pe-add-proj">+ Add Another Project</button>
            </div>

            ${projDraft ? `
              <div class="pe-proj-editor" id="pe-proj-editor">
                <div class="pe-proj-ed-head">
                  <strong>${editingProjIdx === null ? 'Add Project Build' : 'Edit Project Build'}</strong>
                  <button type="button" class="pe-proj-ed-cancel" id="pe-proj-cancel">Cancel</button>
                </div>
                <div class="pe-grid">
                  <div class="pe-field">
                    <label for="pe-p-title">Project Title *</label>
                    <input id="pe-p-title" maxlength="120" value="${esc(projDraft.title)}" placeholder="e.g. Auto Billing System" />
                  </div>
                  <div class="pe-field">
                    <label for="pe-p-kind">Category</label>
                    <select id="pe-p-kind">
                      ${['Major Project', 'Lab Build', 'Mini Project', 'Hackathon'].map((k) => `<option value="${k}" ${projDraft.kind === k ? 'selected' : ''}>${k}</option>`).join('')}
                    </select>
                  </div>
                  <div class="pe-field">
                    <label for="pe-p-context">Course / Semester</label>
                    <input id="pe-p-context" maxlength="60" value="${esc(projDraft.context)}" placeholder="e.g. BEI 6th Sem" />
                  </div>
                  <div class="pe-field">
                    <label for="pe-p-tags">Tags (comma separated)</label>
                    <input id="pe-p-tags" maxlength="140" value="${esc((projDraft.tags || []).join(', '))}" placeholder="Arduino, ESP32, C++" />
                  </div>
                  <div class="pe-field">
                    <label for="pe-p-github">GitHub Repo URL</label>
                    <input id="pe-p-github" maxlength="240" value="${esc(projDraft.github)}" placeholder="https://github.com/..." />
                  </div>
                  <div class="pe-field">
                    <label for="pe-p-demo">Demo Video / Live URL</label>
                    <input id="pe-p-demo" maxlength="240" value="${esc(projDraft.demo)}" placeholder="https://youtu.be/..." />
                  </div>
                </div>
                <div class="pe-field" style="margin-top:8px;">
                  <label for="pe-p-summary">Short Description</label>
                  <input id="pe-p-summary" maxlength="240" value="${esc(projDraft.summary)}" placeholder="1-line summary of what you built..." />
                </div>
                <div class="pe-proj-photo-row">
                  <label class="btn" for="pe-p-photo-file">${CAM_SVG}<span>${projBusy ? 'Uploading…' : 'Attach Project Photo'}</span></label>
                  <input id="pe-p-photo-file" type="file" accept="${ALLOWED_IMAGE_ACCEPT}" hidden ${projBusy ? 'disabled' : ''} />
                  ${resolvePhotoThumb(projDraft)
                    ? `<img class="pe-proj-thumb-sm" src="${esc(resolvePhotoThumb(projDraft))}" alt="" />
                       <button type="button" class="pe-remove-btn" id="pe-p-photo-clear">Remove Photo</button>`
                    : '<small class="pe-hint" style="margin:0;">Optional snapshot of your circuit, prototype, or UI.</small>'}
                </div>
                <div class="pe-proj-ed-actions">
                  ${editingProjIdx !== null ? '<button type="button" class="btn um-danger-btn" id="pe-proj-delete">Delete Project</button>' : ''}
                  <button type="button" class="btn primary" id="pe-proj-apply" ${projBusy ? 'disabled' : ''}>Done</button>
                </div>
              </div>
            ` : ''}

            ${projects.length ? `
              <div class="pe-proj-grid">
                ${projects.map((p, idx) => {
                  const thumb = resolvePhotoThumb(p);
                  const badge = [p.kind || 'Project', p.context].filter(Boolean).join(' · ');
                  return `
                    <article class="pe-proj-card ${thumb ? 'has-thumb' : ''}">
                      <div class="pe-proj-card-main">
                        <span class="pe-proj-badge">${esc(badge)}</span>
                        <h5>${esc(p.title)}</h5>
                        <div class="pe-proj-tags">
                          ${(p.tags || []).slice(0, 4).map((t) => `<span>${esc(t)}</span>`).join('')}
                          <button type="button" class="pe-proj-add-tag" data-edit-proj="${idx}">+ Add Tag</button>
                        </div>
                        ${(p.github || p.demo) ? `
                          <div class="pe-proj-links">
                            ${p.github ? `<span>${GITHUB_SVG} ${esc(cleanLinkLabel(p.github))}</span>` : ''}
                            ${p.demo ? `<span>${YT_SVG} ${esc(cleanLinkLabel(p.demo))}</span>` : ''}
                          </div>` : ''}
                      </div>
                      ${thumb ? `
                        <div class="pe-proj-thumb">
                          <img src="${esc(thumb)}" alt="${esc(p.title)}" />
                          <span>Project Photo (1 attached)</span>
                        </div>` : ''}
                      <button type="button" class="pe-proj-edit-btn" data-edit-proj="${idx}" aria-label="Edit ${esc(p.title)}" title="Edit project">✎</button>
                    </article>`;
                }).join('')}
              </div>` : `
              <div class="pe-proj-empty">No projects added yet. Click “+ Add Another Project” to showcase your builds.</div>`}
          </section>

          <p class="form-error" id="pe-err" role="alert">${esc(err)}</p>
          <div class="hub-modal-actions pe-actions">
            ${st.user.isAdmin && stu.hasLiveProfile ? `<button type="button" class="btn pe-reset-btn" id="pe-delete-profile">${RESET_SVG}<span>Reset Live Profile (Admin)</span></button>` : ''}
            <button type="button" class="btn pe-cancel-btn" data-close>Cancel</button>
            <button type="submit" class="btn primary pe-save-btn" ${busy ? 'disabled' : ''}>${CHECK_CIRCLE_SVG}<span>${busy ? 'Saving…' : 'Save Datasheet'}</span></button>
          </div>
        </form>
      </div>`;

    root.querySelectorAll('[data-close]').forEach((el) =>
      el.addEventListener('click', (e) => {
        if (e.target === el || el.tagName === 'BUTTON') closeAndCleanup();
      })
    );

    const quoteInput = $('#pe-quote', root);
    const quoteCounter = $('#pe-quote-count', root);
    quoteInput?.addEventListener('input', () => {
      formState.quote = quoteInput.value;
      if (quoteCounter) quoteCounter.textContent = `${quoteInput.value.length} / 280`;
    });

    $('#pe-avatar-remove', root)?.addEventListener('click', () => {
      syncDraftFromDom();
      pendingRawAvatarUrl = '';
      pendingPreviewUrl = avatarFallbackSrc(stu);
      draw();
    });

    $('#pe-delete-profile', root)?.addEventListener('click', async () => {
      if (busy) return;
      if (!window.confirm(`Delete saved live profile overrides (and custom avatar if unused) for ${stu.name} (${stu.roll})?`)) return;
      busy = true;
      try {
        await cleanupTempUploads('');
        await deleteProfileOverride(stu.roll);
        setState({ profileEditOpen: false, profileEditRoll: null });
      } catch (ex) {
        busy = false;
        draw(ex.message);
      }
    });

    $('#pe-avatar-file', root)?.addEventListener('change', async (e) => {
      const input = e.target;
      const file = input.files?.[0];
      if (!file) return;
      syncDraftFromDom();
      const errEl = $('#pe-err', root);
      try {
        validateImageFile(file);
        errEl.textContent = 'Compressing & uploading portrait…';
        const uploaded = await uploadAvatarPhoto(file, stu.roll);
        tempUploadedUrls.push(uploaded.publicUrl);
        pendingRawAvatarUrl = uploaded.publicUrl;
        pendingPreviewUrl = uploaded.signedUrl;
        draw();
      } catch (ex) {
        input.value = '';
        errEl.textContent = ex.message;
      }
    });

    $('#pe-add-proj', root)?.addEventListener('click', () => {
      syncDraftFromDom();
      editingProjIdx = null;
      projDraft = {
        id: null,
        title: '',
        kind: projects.length ? 'Lab Build' : 'Major Project',
        context: `${stu.dept} · Batch ${CONFIG.batch}`,
        summary: '',
        tags: [],
        github: '',
        demo: '',
        photoId: '',
        photoUrl: '',
      };
      draw();
      $('#pe-p-title', root)?.focus();
    });

    root.querySelectorAll('[data-edit-proj]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncDraftFromDom();
        const idx = Number(btn.dataset.editProj);
        editingProjIdx = idx;
        projDraft = { ...projects[idx], tags: [...(projects[idx].tags || [])] };
        draw();
        $('#pe-p-title', root)?.focus();
      });
    });

    const syncProjEditorFields = () => {
      if (!projDraft) return;
      projDraft.title = $('#pe-p-title', root)?.value ?? projDraft.title;
      projDraft.kind = $('#pe-p-kind', root)?.value ?? projDraft.kind;
      projDraft.context = $('#pe-p-context', root)?.value ?? projDraft.context;
      projDraft.summary = $('#pe-p-summary', root)?.value ?? projDraft.summary;
      projDraft.github = $('#pe-p-github', root)?.value ?? projDraft.github;
      projDraft.demo = $('#pe-p-demo', root)?.value ?? projDraft.demo;
      const rawTags = $('#pe-p-tags', root)?.value ?? '';
      projDraft.tags = rawTags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 6);
    };

    $('#pe-proj-cancel', root)?.addEventListener('click', () => {
      syncDraftFromDom();
      editingProjIdx = null;
      projDraft = null;
      draw();
    });

    $('#pe-proj-delete', root)?.addEventListener('click', () => {
      syncDraftFromDom();
      if (editingProjIdx !== null) projects.splice(editingProjIdx, 1);
      editingProjIdx = null;
      projDraft = null;
      draw();
    });

    $('#pe-p-photo-clear', root)?.addEventListener('click', () => {
      syncDraftFromDom();
      syncProjEditorFields();
      projDraft.photoId = '';
      projDraft.photoUrl = '';
      projDraft.rawPhotoUrl = '';
      projDraft.resolvedPhotoUrl = '';
      draw();
    });

    $('#pe-p-photo-file', root)?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file || !projDraft) return;
      syncDraftFromDom();
      syncProjEditorFields();
      projBusy = true;
      draw();
      try {
        validateImageFile(file);
        const uploaded = await uploadProjectPhoto(file, stu.roll);
        if (uploaded.publicUrl) tempUploadedUrls.push(uploaded.publicUrl);
        projDraft.photoId = '';
        projDraft.photoUrl = uploaded.publicUrl;
        projDraft.rawPhotoUrl = uploaded.publicUrl;
        projDraft.resolvedPhotoUrl = uploaded.signedUrl;
        projBusy = false;
        draw();
      } catch (ex) {
        projBusy = false;
        draw(ex.message);
      }
    });

    $('#pe-proj-apply', root)?.addEventListener('click', () => {
      syncDraftFromDom();
      syncProjEditorFields();
      if (!projDraft.title.trim()) {
        $('#pe-err', root).textContent = 'Please enter a project title.';
        $('#pe-p-title', root)?.focus();
        return;
      }
      if (editingProjIdx === null) {
        projects.push({ ...projDraft });
      } else {
        projects[editingProjIdx] = { ...projDraft };
      }
      if (!formState.project.trim() && projects[0]?.title) {
        formState.project = projects[0].title;
      }
      editingProjIdx = null;
      projDraft = null;
      draw();
    });

    $('#profile-edit-form', root)?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      syncDraftFromDom();
      if (projDraft) {
        syncProjEditorFields();
        if (projDraft.title.trim()) {
          if (editingProjIdx === null) projects.push({ ...projDraft });
          else projects[editingProjIdx] = { ...projDraft };
        }
        editingProjIdx = null;
        projDraft = null;
      }

      const fd = new FormData(e.currentTarget);
      const finalProjectTitle = String(fd.get('project') || '').trim() || projects[0]?.title || '';
      busy = true;
      const btn = e.currentTarget.querySelector('.primary');
      if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
      try {
        await saveProfile({
          roll: stu.roll,
          bench: fd.get('bench'),
          specialization: fd.get('specialization'),
          project: finalProjectTitle,
          projects,
          labPartner: fd.get('labPartner'),
          favoriteTool: fd.get('favoriteTool'),
          quote: fd.get('quote'),
          linkedin: fd.get('linkedin'),
          avatarUrl: pendingRawAvatarUrl,
        });
        const keptUrls = new Set([
          pendingRawAvatarUrl,
          ...projects.map((p) => p.rawPhotoUrl || p.photoUrl).filter(Boolean),
        ]);
        await cleanupTempUploads(keptUrls);
        setState({ profileEditOpen: false, profileEditRoll: null });
      } catch (ex) {
        busy = false;
        draw(ex.message);
      }
    });
  };

  draw();
}
