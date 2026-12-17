// Modal for a signed-in student (or admin) to edit a live datasheet & custom avatar.
import { CONFIG } from '../config.js';
import {
  cleanupUnusedAvatar,
  deleteProfileOverride,
  saveProfile,
  uploadAvatarPhoto,
} from '../lib/profileStore.js';
import { REMOTE } from '../lib/supabase.js';
import { getState, setState } from '../state.js';
import { $, esc } from '../utils/dom.js';
import { ALLOWED_IMAGE_ACCEPT, formatBytes, MAX_RAW_BYTES, MAX_UPLOAD_BYTES, validateImageFile } from '../utils/imageCompress.js';
import { avatarFallbackSrc, avatarSrc, byRoll, defaultAvatarForRoll } from '../utils/students.js';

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

  const cleanupTempUploads = async (keepUrl = '') => {
    for (const u of tempUploadedUrls) {
      if (u && u !== keepUrl) {
        try { await cleanupUnusedAvatar(u, stu.roll); } catch { /* ignore */ }
      }
    }
  };

  const closeAndCleanup = async () => {
    await cleanupTempUploads('');
    setState({ profileEditOpen: false, profileEditRoll: null });
  };

  const draw = (err = '') => {
    root.innerHTML = `
      <div class="backdrop auth-backdrop" data-close>
        <form class="auth-card hub-modal-wide" id="profile-edit-form" role="dialog" aria-modal="true" aria-labelledby="pe-title">
          <button type="button" class="close" data-close aria-label="Close">✕</button>
          <h3 id="pe-title">${isMe ? 'Edit My Datasheet' : `Edit Datasheet (Admin) — ${esc(stu.name)}`}</h3>
          <p class="auth-sub">${isMe ? 'Signed in as' : 'Editing profile for'} <b>${esc(stu.name)}</b> (${esc(stu.roll)}) · ${REMOTE ? 'Updates live for the whole batch' : 'Saved locally in this browser'}</p>

          <div class="pe-avatar-row">
            <img id="pe-avatar-preview" class="pe-avatar-img" src="${esc(pendingPreviewUrl)}" alt="${esc(stu.name)}" data-fallback="${esc(stu.name)}" data-fallback-src="${esc(defaultAvatarForRoll(stu.roll))}" />
            <div>
              <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                <label class="btn" for="pe-avatar-file">Change Portrait Photo</label>
                ${pendingRawAvatarUrl ? '<button type="button" class="btn um-danger-btn" id="pe-avatar-remove">Remove Custom Portrait</button>' : ''}
              </div>
              <input id="pe-avatar-file" type="file" accept="${ALLOWED_IMAGE_ACCEPT}" hidden />
              <small class="pe-hint">JPG, PNG, WebP or GIF · max ${formatBytes(MAX_RAW_BYTES)} raw, auto-compressed under ${formatBytes(MAX_UPLOAD_BYTES)} (~640px).${!isMe ? ` Uploads to ${esc(stu.roll)}'s folder.` : ''}</small>
            </div>
          </div>

          <div class="pe-grid">
            <div>
              <label for="pe-bench">Classroom Bench</label>
              <select id="pe-bench" name="bench">
                ${CONFIG.benches.map((b) => `<option value="${b.id}" ${Number(stu.bench) === b.id ? 'selected' : ''}>${esc(b.label)} — ${esc(b.focus)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label for="pe-spec">Specialization / Focus</label>
              <input id="pe-spec" name="specialization" maxlength="120" value="${esc(stu.specialization || '')}" placeholder="e.g. Embedded Systems, Full-Stack" />
            </div>
            <div>
              <label for="pe-proj">Final / Favorite Project</label>
              <input id="pe-proj" name="project" maxlength="160" value="${esc(stu.project || '')}" placeholder="e.g. Autonomous Rover / Smart Grid" />
            </div>
            <div>
              <label for="pe-partner">Lab Partner</label>
              <input id="pe-partner" name="labPartner" maxlength="80" value="${esc(stu.labPartner || '')}" placeholder="Name of your lab partner" />
            </div>
            <div>
              <label for="pe-tool">Favorite Tool / Stack</label>
              <input id="pe-tool" name="favoriteTool" maxlength="80" value="${esc(stu.favoriteTool || '')}" placeholder="e.g. Oscilloscope, KiCad, VS Code" />
            </div>
            <div>
              <label for="pe-linkedin">LinkedIn or Portfolio URL</label>
              <input id="pe-linkedin" name="linkedin" maxlength="200" value="${esc(stu.linkedin || '')}" placeholder="https://linkedin.com/in/your-handle" />
            </div>
          </div>

          <label for="pe-quote">Yearbook Quote / Favorite Memory</label>
          <textarea id="pe-quote" name="quote" rows="3" maxlength="280" placeholder="A quote or memory to show on your yearbook card and datasheet...">${esc(stu.quote || '')}</textarea>

          <p class="form-error" id="pe-err" role="alert">${esc(err)}</p>
          <div class="hub-modal-actions">
            ${st.user.isAdmin && stu.hasLiveProfile ? '<button type="button" class="btn um-danger-btn" id="pe-delete-profile">Reset Live Profile (Admin)</button>' : ''}
            <button type="button" class="btn" data-close>Cancel</button>
            <button type="submit" class="btn primary" ${busy ? 'disabled' : ''}>${busy ? 'Saving…' : 'Save Datasheet'}</button>
          </div>
        </form>
      </div>`;

    root.querySelectorAll('[data-close]').forEach((el) =>
      el.addEventListener('click', (e) => {
        if (e.target === el || el.tagName === 'BUTTON') closeAndCleanup();
      })
    );

    $('#pe-avatar-remove', root)?.addEventListener('click', () => {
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

    $('#profile-edit-form', root)?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const fd = new FormData(e.currentTarget);
      busy = true;
      const btn = e.currentTarget.querySelector('.primary');
      if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
      try {
        await saveProfile({
          roll: stu.roll,
          bench: fd.get('bench'),
          specialization: fd.get('specialization'),
          project: fd.get('project'),
          labPartner: fd.get('labPartner'),
          favoriteTool: fd.get('favoriteTool'),
          quote: fd.get('quote'),
          linkedin: fd.get('linkedin'),
          avatarUrl: pendingRawAvatarUrl,
        });
        await cleanupTempUploads(pendingRawAvatarUrl);
        setState({ profileEditOpen: false, profileEditRoll: null });
      } catch (ex) {
        busy = false;
        draw(ex.message);
      }
    });
  };

  draw();
}
