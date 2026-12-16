// Account, Password Management, Storage Overview & Backup Export modal.
import { signOut, updatePassword } from '../lib/auth.js';
import { allNotes, exportNotesMarkdown } from '../lib/notesStore.js';
import { allPhotos } from '../lib/photoStore.js';
import { bookmarkedIds } from '../lib/reactionsStore.js';
import { REMOTE } from '../lib/supabase.js';
import { wallPosts } from '../lib/wallStore.js';
import { getState, setState } from '../state.js';
import { $, esc } from '../utils/dom.js';
import { avatarImg } from '../utils/students.js';

function downloadText(filename, text, mime = 'text/markdown;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function renderAccountModal() {
  const root = $('#account-root') ?? Object.assign(document.body.appendChild(document.createElement('div')), { id: 'account-root' });
  const st = getState();
  if (!st.accountOpen) { root.innerHTML = ''; return; }
  if (!st.user) {
    queueMicrotask(() => setState({ accountOpen: false, authOpen: true }));
    root.innerHTML = '';
    return;
  }

  const u = st.user;
  const myPhotos = allPhotos().filter((p) => p.mine);
  const myNotes = allNotes().filter((n) => n.mine);
  const myWall = wallPosts().filter((w) => w.mine);
  const savedPhotos = bookmarkedIds('photo').size;

  root.innerHTML = `
    <div class="backdrop auth-backdrop" data-close>
      <div class="auth-card hub-modal-wide" role="dialog" aria-modal="true" aria-labelledby="acc-title">
        <button type="button" class="close" data-close aria-label="Close">✕</button>
        <div class="acc-head">
          ${u.student ? avatarImg(u.student, 'acc-avatar') : ''}
          <div>
            <h3 id="acc-title">${esc(u.student?.name || 'Student Account')}</h3>
            <p class="auth-sub">${esc(u.roll)} · ${esc(u.email)}</p>
            <span class="acc-badge">${REMOTE ? `Cloud Synced (${esc(u.provider || 'email')})` : 'Local IndexedDB Mode'}</span>
          </div>
        </div>

        <div class="acc-stats">
          <div><b>${myPhotos.length}</b><span>Uploaded Photos</span></div>
          <div><b>${myNotes.length}</b><span>My Notes</span></div>
          <div><b>${myWall.length}</b><span>Wall Memoirs</span></div>
          <div><b>${savedPhotos}</b><span>Saved Photos</span></div>
        </div>

        ${REMOTE ? `
          <form id="acc-pass-form" class="acc-section">
            <h4>Set or Change Password</h4>
            <p class="auth-hint">Set a password so you can sign in instantly without waiting for an email OTP code.</p>
            <div class="acc-pass-row">
              <input id="acc-new-pass" type="password" minlength="6" placeholder="New password (min 6 chars)" required />
              <button type="submit" class="btn primary">Save Password</button>
            </div>
            <p class="auth-info" id="acc-pass-ok"></p>
            <p class="form-error" id="acc-pass-err" role="alert"></p>
          </form>
        ` : ''}

        <div class="acc-section">
          <h4>Data &amp; Backup</h4>
          <p class="auth-hint">Export your personal and batch notes as Markdown, or edit your live datasheet.</p>
          <div class="hub-modal-actions">
            <button type="button" class="btn" data-acc-export>⬇ Export Notes (.md)</button>
            <button type="button" class="btn" data-acc-edit>Edit My Datasheet</button>
            <button type="button" class="btn um-danger-btn" data-acc-signout>Sign out</button>
          </div>
        </div>
      </div>
    </div>`;

  root.querySelectorAll('[data-close]').forEach((el) =>
    el.addEventListener('click', (e) => {
      if (e.target === el || el.tagName === 'BUTTON') setState({ accountOpen: false });
    })
  );

  root.querySelector('#acc-pass-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const okEl = $('#acc-pass-ok', root);
    const errEl = $('#acc-pass-err', root);
    const btn = e.currentTarget.querySelector('.primary');
    okEl.textContent = ''; errEl.textContent = '';
    btn.disabled = true;
    try {
      await updatePassword($('#acc-new-pass', root).value);
      $('#acc-new-pass', root).value = '';
      okEl.textContent = 'Password updated! You can now sign in with your college email and password.';
    } catch (ex) {
      errEl.textContent = ex.message;
    }
    btn.disabled = false;
  });

  root.querySelector('[data-acc-export]')?.addEventListener('click', () => {
    const notes = myNotes.length ? myNotes : allNotes();
    downloadText(`acem-2081-notes-${u.roll.toLowerCase()}.md`, exportNotesMarkdown(notes));
  });

  root.querySelector('[data-acc-edit]')?.addEventListener('click', () => {
    setState({ accountOpen: false, profileEditOpen: true, profileEditRoll: null });
  });

  root.querySelector('[data-acc-signout]')?.addEventListener('click', async () => {
    await signOut();
  });
}
