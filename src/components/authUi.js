// Header sign-in button + signed-in student command menu.
import { signOut } from '../lib/auth.js';
import { REMOTE } from '../lib/supabase.js';
import { getState, setState } from '../state.js';
import { $, esc } from '../utils/dom.js';
import { avatarImg } from '../utils/students.js';

export function initAuthUi() {
  const btn = $('#auth-btn');
  const menu = $('#user-menu');
  if (!btn) return;

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (getState().user) menu.hidden = !menu.hidden;
    else setState({ authOpen: true, authError: '' });
  });

  document.addEventListener('click', (e) => {
    if (!menu.hidden && !menu.contains(e.target)) menu.hidden = true;
  });

  menu.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-um]');
    if (!b) return;
    menu.hidden = true;
    const act = b.dataset.um;
    const st = getState();
    if (act === 'signout') await signOut();
    else if (act === 'profile' && st.user?.student) setState({ modalId: st.user.student.id, gallery: false });
    else if (act === 'edit-profile') setState({ profileEditOpen: true, profileEditRoll: null });
    else if (act === 'upload') setState({ mode: 'class', view: 'vault', uploadOpen: true, uploadPreselect: null });
    else if (act === 'account') setState({ accountOpen: true });
  });
}

export function renderAuthUi(s) {
  const btn = $('#auth-btn');
  const menu = $('#user-menu');
  if (!btn) return;
  const u = s.user;
  if (!u) {
    btn.innerHTML = REMOTE ? 'Sign in' : 'Select Profile';
    btn.classList.remove('is-user');
    menu.hidden = true;
    return;
  }
  const first = (u.student?.name || u.email).split(/[ .@]/)[0].toUpperCase();
  const shortRoll = u.roll ? `${u.roll.slice(6, 9)}-${u.roll.slice(9)}` : '';
  const pillLabel = shortRoll ? `${first} • ${shortRoll}` : first;
  btn.classList.add('is-user');
  btn.innerHTML = `${u.student ? `<span class="auth-avatar-wrap">${avatarImg(u.student, 'auth-avatar')}<span class="auth-online-dot" aria-hidden="true"></span></span>` : ''}<span>${esc(pillLabel)}</span><svg class="auth-caret" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  menu.innerHTML = `
    <div class="um-head">
      <b>${esc(u.student?.name || 'Signed in')}</b>
      <small>${esc(u.roll)}${u.isAdmin ? ' · admin' : ''} · ${REMOTE ? 'Cloud Sync' : 'Local Mode'}</small>
    </div>
    <button type="button" data-um="edit-profile">✎ Edit My Datasheet</button>
    <button type="button" data-um="profile">▣ View My Datasheet</button>
    <button type="button" data-um="upload">📷 Upload Photo to Vault</button>
    <button type="button" data-um="account">⚙ Account &amp; Security</button>
    <div class="um-sep" aria-hidden="true"></div>
    <button type="button" class="um-danger" data-um="signout">Sign out</button>`;
}
