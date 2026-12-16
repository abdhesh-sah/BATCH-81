// "Leave a memoir, private personal note, or view/moderate shared notes" dialog.
import {
  createNote,
  deleteNote,
  notesForSubject,
  sharedNotes,
  sharedNotesForSubject,
  updateNote,
} from '../lib/notesStore.js';
import { REMOTE } from '../lib/supabase.js';
import { addPost, memoirsTo, wallPosts } from '../lib/wallStore.js';
import { getState, setState } from '../state.js';
import { $, esc } from '../utils/dom.js';
import { byId, byRoll } from '../utils/students.js';

/** Memoirs written to one classmate (used for the counts on cards and the datasheet). */
export const notesFor = (studentId) => { const s = byId(studentId); return s ? memoirsTo(s.roll) : []; };
export const totalNotes = () => wallPosts().filter((p) => p.toRoll).length;

const toneSwatches = () => [0, 1, 2, 3].map((i) =>
  `<label class="swatch tone-${i}" title="Colour ${i + 1}"><input type="radio" name="tone" value="${i}" ${i === 0 ? 'checked' : ''} /><span></span></label>`).join('');

let activeKind = 'memoir'; // 'memoir' | 'private' | 'shared'
let editingSharedId = null;
let sharedScope = 'subject'; // 'subject' | 'all'

export function renderNote() {
  const root = $('#note-root') ?? Object.assign(document.body.appendChild(document.createElement('div')), { id: 'note-root' });
  const st = getState();
  if (!st.noteId) {
    root.innerHTML = '';
    activeKind = 'memoir';
    editingSharedId = null;
    sharedScope = 'subject';
    return;
  }
  if (REMOTE && !st.user) {
    queueMicrotask(() => setState({ noteId: null, authOpen: true, authError: '' }));
    root.innerHTML = '';
    return;
  }
  const stu = byId(st.noteId);
  if (!stu) { root.innerHTML = ''; return; }
  const nameOf = (p) => byRoll(p.authorRoll)?.name || p.authorName || 'Anonymous';
  const isAdmin = Boolean(st.user?.isAdmin);

  const draw = () => {
    const isPrivate = activeKind === 'private';
    const isShared = activeKind === 'shared';
    const recent = memoirsTo(stu.roll).slice(0, 3);
    // Never show other users' private notes even in-memory.
    const myPrivate = notesForSubject(stu.roll).filter((n) => n.visibility === 'private' && n.mine);
    const subjectShared = sharedNotesForSubject(stu.roll);
    const allSharedList = sharedNotes();
    const visibleShared = sharedScope === 'all' ? allSharedList : subjectShared;
    const editingNote = editingSharedId ? visibleShared.find((n) => n.id === editingSharedId) || allSharedList.find((n) => n.id === editingSharedId) : null;

    root.innerHTML = `
      <div class="backdrop note-backdrop" data-close>
        <div class="note-card" role="dialog" aria-modal="true" aria-label="Notes for ${esc(stu.name)}">
          <div class="note-mode-tabs" role="tablist">
            <button type="button" role="tab" aria-selected="${activeKind === 'memoir'}" class="note-mode-tab ${activeKind === 'memoir' ? 'active' : ''}" data-note-kind="memoir">📌 Wall Memoir</button>
            <button type="button" role="tab" aria-selected="${isPrivate}" class="note-mode-tab ${isPrivate ? 'active' : ''}" data-note-kind="private">🔒 Private (${myPrivate.length})</button>
            <button type="button" role="tab" aria-selected="${isShared}" class="note-mode-tab ${isShared ? 'active' : ''}" data-note-kind="shared">📝 Shared (${subjectShared.length})</button>
          </div>

          ${isShared ? `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <h3>${sharedScope === 'all' ? 'All Shared Notes' : `Shared notes about ${esc(stu.name)}`}</h3>
              ${allSharedList.length > subjectShared.length || sharedScope === 'all'
                ? `<button type="button" class="btn" data-toggle-shared-scope style="padding:5px 10px;font-size:12px;">${sharedScope === 'all' ? `Only ${esc(stu.name.split(' ')[0])}` : `Show All (${allSharedList.length})`}</button>`
                : ''}
            </div>

            ${editingNote ? `
              <form id="shared-note-edit-form" style="display:grid;gap:8px;padding:10px;border:1px solid var(--line);border-radius:10px;background:#f8fafc;">
                <input name="title" placeholder="Note title (optional)" maxlength="120" value="${esc(editingNote.title || '')}" />
                <select name="visibility" class="note-vis-select" aria-label="Shared note visibility">
                  <option value="public" ${editingNote.visibility === 'public' ? 'selected' : ''}>🌐 Public</option>
                  <option value="batch" ${editingNote.visibility === 'batch' ? 'selected' : ''}>🎓 Batch 2081 Only</option>
                </select>
                <textarea name="body" required rows="4" maxlength="4000">${esc(editingNote.body)}</textarea>
                <p class="form-error" id="note-err" role="alert"></p>
                <div class="note-actions">
                  <button type="button" class="btn" data-cancel-shared-edit>Cancel</button>
                  <button type="submit" class="btn primary">Save Note</button>
                </div>
              </form>
            ` : ''}

            ${visibleShared.length ? `
              <ul class="note-list" style="max-height:280px;overflow:auto;">
                ${visibleShared.map((n) => {
                  const canManage = n.mine || isAdmin;
                  const authorName = n.authorRoll ? (byRoll(n.authorRoll)?.name || n.authorRoll) : 'Classmate';
                  const subjName = n.subjectRoll ? (byRoll(n.subjectRoll)?.name || n.subjectRoll) : '';
                  return `
                    <li class="note-priv-item">
                      <div style="min-width:0;flex:1;">
                        ${n.title ? `<b>${esc(n.title)}:</b> ` : ''}${esc(n.body)}
                        <small>${n.visibility === 'batch' ? '🎓 Batch' : '🌐 Public'} · by ${esc(authorName)}${subjName ? ` · about ${esc(subjName)}` : ''}</small>
                      </div>
                      ${canManage ? `
                        <div style="display:flex;gap:4px;flex:none;">
                          <button type="button" class="note-priv-del" data-edit-shared="${esc(n.id)}" title="Edit shared note" aria-label="Edit shared note">✎</button>
                          <button type="button" class="note-priv-del" data-del-shared="${esc(n.id)}" title="Delete shared note" aria-label="Delete shared note">✕</button>
                        </div>` : ''}
                    </li>`;
                }).join('')}
              </ul>
            ` : `<p class="note-hint">No shared notes ${sharedScope === 'all' ? 'yet' : `about ${esc(stu.name)} yet`}.</p>`}

            ${!editingNote ? '<p class="form-error" id="note-err" role="alert"></p>' : ''}
            <div class="note-actions"><button type="button" class="btn" data-close>Close</button></div>
            <p class="note-hint">Viewing public &amp; batch shared notes. Only authors and admins can edit or delete shared notes.</p>
          ` : `
            <form id="note-compose-form" style="display:grid;gap:10px;">
              <h3>${isPrivate ? `Private note about ${esc(stu.name)}` : `Leave a memoir for ${esc(stu.name)}`}</h3>
              ${REMOTE
                ? `<p class="posting-as">${isPrivate ? 'Saved privately for' : 'Posting as'} <b>${esc(st.user.student?.name || st.user.email)}</b></p>`
                : `<input name="from" placeholder="Your name (optional)" maxlength="40" />`}

              ${isPrivate ? `<input name="title" placeholder="Note title (optional)" maxlength="120" />` : `
                <select name="visibility" class="note-vis-select" aria-label="Memoir visibility">
                  <option value="public">🌐 Public on The Wall</option>
                  <option value="batch">🎓 Batch 2081 Members Only</option>
                </select>`}

              <textarea name="text" required rows="4" maxlength="${isPrivate ? 4000 : 400}" placeholder="${isPrivate ? 'Private memory, lab/project reminder, or personal reflection (only you can read this)...' : 'A memory, a thank-you, an inside joke...'}"></textarea>
              <div class="tone-picker" role="radiogroup" aria-label="Note colour">${toneSwatches()}</div>
              <p class="form-error" id="note-err" role="alert"></p>
              <div class="note-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">${isPrivate ? 'Save Private Note' : 'Pin it'}</button></div>

              ${!isPrivate && recent.length ? `<ul class="note-list">${recent.map((p) => `<li>${esc(p.body)}<small>— ${esc(nameOf(p))}</small></li>`).join('')}</ul>` : ''}
              ${isPrivate && myPrivate.length ? `<ul class="note-list">${myPrivate.map((n) => `
                <li class="note-priv-item">
                  <div>${n.title ? `<b>${esc(n.title)}:</b> ` : ''}${esc(n.body)}</div>
                  <button type="button" class="note-priv-del" data-del-priv="${esc(n.id)}" aria-label="Delete private note">✕</button>
                </li>`).join('')}</ul>` : ''}

              <p class="note-hint">${isPrivate
                ? (REMOTE ? 'Stored privately in Supabase public.notes (protected by RLS).' : 'Saved privately in browser IndexedDB.')
                : (REMOTE ? 'Shared on The Wall & their datasheet.' : 'Saved in this browser only.')}</p>
            </form>
          `}
        </div>
      </div>`;

    const close = () => setState({ noteId: null });
    root.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', (e) => { if (e.target === el || el.tagName === 'BUTTON') close(); }));
    root.querySelectorAll('[data-note-kind]').forEach((btn) =>
      btn.addEventListener('click', () => { activeKind = btn.dataset.noteKind; editingSharedId = null; draw(); })
    );
    root.querySelector('[data-toggle-shared-scope]')?.addEventListener('click', () => {
      sharedScope = sharedScope === 'all' ? 'subject' : 'all';
      editingSharedId = null;
      draw();
    });
    root.querySelectorAll('[data-edit-shared]').forEach((btn) =>
      btn.addEventListener('click', () => {
        editingSharedId = btn.dataset.editShared;
        draw();
      })
    );
    root.querySelector('[data-cancel-shared-edit]')?.addEventListener('click', () => {
      editingSharedId = null;
      draw();
    });
    root.querySelectorAll('[data-del-shared]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        if (!window.confirm('Delete this shared note?')) return;
        try {
          await deleteNote(btn.dataset.delShared);
          if (editingSharedId === btn.dataset.delShared) editingSharedId = null;
          draw();
        } catch (err) {
          $('#note-err', root).textContent = err.message;
        }
      })
    );
    root.querySelectorAll('[data-del-priv]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        try { await deleteNote(btn.dataset.delPriv); draw(); } catch (err) { $('#note-err', root).textContent = err.message; }
      })
    );

    const sharedEditForm = root.querySelector('#shared-note-edit-form');
    sharedEditForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!editingNote) return;
      const f = new FormData(sharedEditForm);
      const btn = sharedEditForm.querySelector('.primary');
      btn.disabled = true;
      try {
        await updateNote(editingNote.id, {
          title: String(f.get('title') || ''),
          body: String(f.get('body') || ''),
          visibility: String(f.get('visibility') || editingNote.visibility),
        });
        editingSharedId = null;
        draw();
      } catch (err) {
        $('#note-err', root).textContent = err.message;
        btn.disabled = false;
      }
    });

    const form = root.querySelector('#note-compose-form');
    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const btn = form.querySelector('.primary');
      btn.disabled = true;
      try {
        if (isPrivate) {
          await createNote({
            title: String(f.get('title') || ''),
            body: String(f.get('text') || ''),
            tone: Number(f.get('tone')) || 0,
            folder: 'personal',
            visibility: 'private',
            subjectRoll: stu.roll,
          });
          draw();
        } else {
          await addPost({
            body: String(f.get('text')),
            tone: Number(f.get('tone')) || 0,
            toRoll: stu.roll,
            authorName: String(f.get('from') || ''),
            visibility: String(f.get('visibility') || 'public'),
          });
          close();
        }
      } catch (err) {
        $('#note-err', root).textContent = err.message;
        btn.disabled = false;
      }
    });
    (sharedEditForm?.querySelector('textarea') || form?.querySelector('textarea'))?.focus();
  };

  draw();
}
