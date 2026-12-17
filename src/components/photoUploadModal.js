// Photo Upload Modal — drag & drop, client-side preview & compression, album/tag/visibility selection.
import { ALBUMS, TAG_LIST, uploadPhoto } from '../lib/photoStore.js';
import { REMOTE } from '../lib/supabase.js';
import { getState, setState } from '../state.js';
import { $, esc } from '../utils/dom.js';
import { ALLOWED_IMAGE_ACCEPT, formatBytes, MAX_RAW_BYTES, MAX_UPLOAD_BYTES, validateImageFile } from '../utils/imageCompress.js';
import { byRoll, students } from '../utils/students.js';

export function renderPhotoUploadModal() {
  const root = $('#upload-root') ?? Object.assign(document.body.appendChild(document.createElement('div')), { id: 'upload-root' });
  const st = getState();
  if (!st.uploadOpen) { root.innerHTML = ''; return; }
  if (REMOTE && !st.user) {
    queueMicrotask(() => setState({ uploadOpen: false, authOpen: true, authError: '' }));
    root.innerHTML = '';
    return;
  }

  const pre = st.uploadPreselect || {};
  const defaultAlbum = ALBUMS.find((a) => a.id === pre.albumId) || ALBUMS[1];
  const preStudent = pre.subjectRoll ? byRoll(pre.subjectRoll) : null;

  let chosenFile = null;
  let previewUrl = '';
  let busy = false;

  const cleanupUrl = () => { if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = ''; } };

  root.innerHTML = `
    <div class="backdrop auth-backdrop" data-close>
      <form class="auth-card hub-modal-wide" id="photo-upload-form" role="dialog" aria-modal="true" aria-labelledby="up-title">
        <button type="button" class="close" data-close aria-label="Close">✕</button>
        <h3 id="up-title">Upload Photo to Batch Vault</h3>
        <p class="auth-sub">${REMOTE ? 'Auto-compressed to WebP/JPEG and stored in Supabase Storage.' : 'Auto-compressed and stored locally in IndexedDB.'}</p>

        <div class="up-dropzone" id="up-drop">
          <input id="up-file" type="file" accept="${ALLOWED_IMAGE_ACCEPT}" hidden />
          <div id="up-preview-box" class="up-preview-empty">
            <strong>Click to choose a photo</strong>
            <span>or drag &amp; drop JPG, PNG, WebP, GIF (max ${formatBytes(MAX_RAW_BYTES)} raw · uploaded max ${formatBytes(MAX_UPLOAD_BYTES)})</span>
          </div>
        </div>

        <div class="pe-grid">
          <div>
            <label for="up-title-in">Memory Title *</label>
            <input id="up-title-in" name="title" maxlength="120" required placeholder="e.g. Microcontroller Lab Viva" />
          </div>
          <div>
            <label for="up-album">Album</label>
            <select id="up-album" name="albumId">
              ${ALBUMS.map((a) => `<option value="${esc(a.id)}" ${a.id === defaultAlbum.id ? 'selected' : ''}>${esc(a.year)} · ${esc(a.title)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="up-tag">Tag</label>
            <select id="up-tag" name="tag">
              ${TAG_LIST.filter((t) => t !== 'all').map((t) => `<option value="${esc(t)}" ${t === defaultAlbum.tag ? 'selected' : ''}>${esc(t)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="up-vis">Visibility</label>
            <select id="up-vis" name="visibility">
              <option value="batch" selected>🔒 Batch 2081 Only (signed-in students)</option>
              <option value="public">🌐 Public (anyone visiting hub)</option>
            </select>
          </div>
        </div>

        <label for="up-subject">Tag a Classmate's Gallery (optional)</label>
        <input id="up-subject" name="subject" list="up-stu-list" autocomplete="off" value="${preStudent ? esc(`${preStudent.name} · ${preStudent.roll}`) : ''}" placeholder="Start typing a classmate's name or roll..." />
        <datalist id="up-stu-list">${students.map((s) => `<option value="${esc(s.name)} · ${esc(s.roll)}"></option>`).join('')}</datalist>

        <label for="up-caption">Caption / Story (optional)</label>
        <textarea id="up-caption" name="caption" rows="2" maxlength="300" placeholder="Add a short story or context behind this moment..."></textarea>

        <p class="form-error" id="up-err" role="alert"></p>
        <div class="hub-modal-actions">
          <button type="button" class="btn" data-close>Cancel</button>
          <button type="submit" class="btn primary" ${busy ? 'disabled' : ''}>Upload Memory</button>
        </div>
      </form>
    </div>`;

  const close = () => { cleanupUrl(); setState({ uploadOpen: false, uploadPreselect: null }); };
  root.querySelectorAll('[data-close]').forEach((el) =>
    el.addEventListener('click', (e) => { if (e.target === el || el.tagName === 'BUTTON') close(); })
  );

  const drop = $('#up-drop', root);
  const fileInput = $('#up-file', root);
  const previewBox = $('#up-preview-box', root);
  const albumSelect = $('#up-album', root);
  const tagSelect = $('#up-tag', root);

  albumSelect?.addEventListener('change', () => {
    const alb = ALBUMS.find((a) => a.id === albumSelect.value);
    if (alb && tagSelect) tagSelect.value = alb.tag;
  });

  const handleFile = (file) => {
    if (!file) return;
    const errEl = $('#up-err', root);
    try {
      validateImageFile(file);
    } catch (ex) {
      chosenFile = null;
      if (fileInput) fileInput.value = '';
      cleanupUrl();
      previewBox.className = 'up-preview-empty';
      previewBox.innerHTML = `
        <strong>Click to choose a photo</strong>
        <span>or drag &amp; drop JPG, PNG, WebP, GIF (max ${formatBytes(MAX_RAW_BYTES)} raw · uploaded max ${formatBytes(MAX_UPLOAD_BYTES)})</span>`;
      if (errEl) errEl.textContent = ex.message;
      return;
    }
    if (errEl) errEl.textContent = '';
    chosenFile = file;
    cleanupUrl();
    previewUrl = URL.createObjectURL(file);
    previewBox.className = 'up-preview-filled';
    previewBox.innerHTML = `
      <img src="${esc(previewUrl)}" alt="Selected photo preview" />
      <div class="up-file-meta">
        <b>${esc(file.name)}</b>
        <small>Original: ${formatBytes(file.size)} · Click to replace</small>
      </div>`;
    const titleIn = $('#up-title-in', root);
    if (titleIn && !titleIn.value.trim()) {
      const alb = ALBUMS.find((a) => a.id === albumSelect.value);
      if (alb) titleIn.value = alb.title;
    }
  };

  drop?.addEventListener('click', () => fileInput?.click());
  drop?.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('is-drag'); });
  drop?.addEventListener('dragleave', () => drop.classList.remove('is-drag'));
  drop?.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('is-drag');
    if (e.dataTransfer?.files?.[0]) handleFile(e.dataTransfer.files[0]);
  });
  fileInput?.addEventListener('change', () => { if (fileInput.files?.[0]) handleFile(fileInput.files[0]); });

  $('#photo-upload-form', root)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const errEl = $('#up-err', root);
    errEl.textContent = '';
    if (!chosenFile) { errEl.textContent = 'Please select an image first.'; return; }

    const fd = new FormData(e.currentTarget);
    let subjectRoll = null;
    const rawSubj = String(fd.get('subject') || '').trim();
    if (rawSubj) {
      const m = rawSubj.match(/ACE081[A-Z]{3}\d{3}/i);
      const stu = m ? byRoll(m[0]) : students.find((x) => x.name.toLowerCase() === rawSubj.toLowerCase());
      if (!stu) { errEl.textContent = 'Pick a classmate from the dropdown list, or clear the tag field.'; return; }
      subjectRoll = stu.roll;
    }

    const album = ALBUMS.find((a) => a.id === fd.get('albumId')) || ALBUMS[1];
    const btn = e.currentTarget.querySelector('.primary');
    busy = true; btn.disabled = true; btn.textContent = 'Compressing & Uploading…';
    try {
      await uploadPhoto({
        file: chosenFile,
        title: fd.get('title'),
        caption: fd.get('caption'),
        albumId: album.id,
        tag: String(fd.get('tag') || album.tag),
        year: album.year,
        subjectRoll,
        visibility: String(fd.get('visibility') || 'batch'),
      });
      close();
    } catch (ex) {
      busy = false;
      btn.disabled = false;
      btn.textContent = 'Upload Memory';
      errEl.textContent = ex.message;
    }
  });
}
