// "Leave a memoir OR private personal note for a classmate" dialog.
import { createNote, deleteNote, notesForSubject } from '../lib/notesStore.js';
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

let activeKind = 'memoir'; // 'memoir' | 'private'

export function renderNote() {
  const root = $('#note-root') ?? Object.assign(document.body.appendChild(document.createElement('div')), { id: 'note-root' });
  const st = getState();
  if (!st.noteId) { root.innerHTML = ''; activeKind = 'memoir'; return; }
  if (REMOTE && !st.user) {
    queueMicrotask(() => setState({ noteId: null, authOpen: true, authError: '' }));
    root.innerHTML = '';
    return;
  }
  const stu = byId(st.noteId);
  if (!stu) { root.innerHTML = ''; return; }
  const nameOf = (p) => byRoll(p.authorRoll)?.name || p.authorName || 'Anonymous';

  const draw = () => {
    const isPrivate = activeKind === 'private';
    const recent = memoirsTo(stu.roll).slice(0, 3);
    const myPrivate = notesForSubject(stu.roll).filter((n) => n.visibility === 'private');

    root.innerHTML = `
      <div class="backdrop note-backdrop" data-close>
        <form class="note-card" role="dialog" aria-modal="true" aria-label="Write a note for ${esc(stu.name)}">
          <div class="note-mode-tabs" role="tablist">
            <button type="button" role="tab" aria-selected="${!isPrivate}" class="note-mode-tab ${!isPrivate ? 'active' : ''}" data-note-kind="memoir">📌 Wall Memoir</button>
            <button type="button" role="tab" aria-selected="${isPrivate}" class="note-mode-tab ${isPrivate ? 'active' : ''}" data-note-kind="private">🔒 Private Note (${myPrivate.length})</button>
          </div>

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
      </div>`;

    const close = () => setState({ noteId: null });
    root.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', (e) => { if (e.target === el) close(); }));
    root.querySelectorAll('[data-note-kind]').forEach((btn) =>
      btn.addEventListener('click', () => { activeKind = btn.dataset.noteKind; draw(); })
    );
    root.querySelectorAll('[data-del-priv]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        try { await deleteNote(btn.dataset.delPriv); draw(); } catch (err) { $('#note-err', root).textContent = err.message; }
      })
    );

    const form = root.querySelector('form');
    form.addEventListener('submit', async (e) => {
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
    form.querySelector('textarea').focus();
  };

  draw();
}
