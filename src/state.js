// Tiny observable store — one source of truth for the whole app.
const VALID_VIEWS = new Set(['journey', 'yearbook', 'roster', 'vault', 'wall']);
const NAV_STORAGE_KEY = 'hub-nav';

function isOAuthHash(hash = '') {
  return /(?:access_token|refresh_token|provider_token|error)=/i.test(hash);
}

function readInitialNav() {
  if (typeof window === 'undefined') return { mode: 'boot', view: 'journey' };
  const hash = window.location?.hash || '';
  if (hash && !isOAuthHash(hash)) {
    const clean = hash.replace(/^#\/?/, '').toLowerCase();
    if (clean === 'boot') return { mode: 'boot', view: 'journey' };
    if (VALID_VIEWS.has(clean)) return { mode: 'class', view: clean };
  }
  try {
    const raw = window.sessionStorage?.getItem(NAV_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const view = VALID_VIEWS.has(parsed?.view) ? parsed.view : 'journey';
      const mode = parsed?.mode === 'class' ? 'class' : 'boot';
      return { mode, view };
    }
  } catch { /* ignore */ }
  return { mode: 'boot', view: 'journey' };
}

function persistNav(mode, view) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage?.setItem(NAV_STORAGE_KEY, JSON.stringify({ mode, view }));
  } catch { /* ignore */ }
  const hash = window.location?.hash || '';
  if (isOAuthHash(hash)) return;
  const targetHash = mode === 'class' && VALID_VIEWS.has(view) ? `#/${view}` : '#/boot';
  if (window.location?.hash !== targetHash) {
    try {
      window.history.replaceState(null, '', targetHash);
    } catch {
      window.location.hash = targetHash;
    }
  }
}

const initialNav = readInitialNav();

const state = {
  mode: initialNav.mode,
  view: initialNav.view,   // 'journey' | 'yearbook' | 'roster' | 'vault' | 'wall'
  query: '',
  sound: true,
  modalId: null,
  gallery: false,
  noteId: null,      // classmate a memoir is being written to
  user: null,        // signed-in student { id, email, roll, student, isAdmin, provider, isLocal }
  authReady: false,
  authOpen: false,
  authError: '',
  uploadOpen: false,
  uploadPreselect: null, // { albumId?, subjectRoll? }
  profileEditOpen: false,
  profileEditRoll: null,
  accountOpen: false,
};

const listeners = new Set();

export const getState = () => state;
export const subscribe = (fn) => (listeners.add(fn), () => listeners.delete(fn));
export function setState(patch) {
  const prevMode = state.mode;
  const prevView = state.view;
  Object.assign(state, patch);
  if (state.mode !== prevMode || state.view !== prevView) {
    persistNav(state.mode, state.view);
  }
  listeners.forEach((fn) => fn(state));
}

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    const hash = window.location?.hash || '';
    if (!hash || isOAuthHash(hash)) return;
    const clean = hash.replace(/^#\/?/, '').toLowerCase();
    if (clean === 'boot' && state.mode !== 'boot') {
      setState({ mode: 'boot' });
    } else if (VALID_VIEWS.has(clean) && (state.mode !== 'class' || state.view !== clean)) {
      setState({ mode: 'class', view: clean });
    }
  });
}
