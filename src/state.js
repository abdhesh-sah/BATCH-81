// Tiny observable store — one source of truth for the whole app.
const state = {
  mode: 'boot',
  view: 'journey',   // 'journey' | 'yearbook' | 'roster' | 'vault' | 'wall'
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
  Object.assign(state, patch);
  listeners.forEach((fn) => fn(state));
}
