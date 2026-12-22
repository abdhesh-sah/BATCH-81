import './styles/base.css';
import './styles/boot.css';
import './styles/classroom.css';
import './styles/wall.css';
import './styles/auth.css';
import './styles/modal.css';

import { CONFIG } from './config.js';
import { getState, setState, subscribe } from './state.js';
import { $ } from './utils/dom.js';
import { installAvatarFallback, matches, students } from './utils/students.js';
import { initHeader, renderHeader } from './components/header.js';
import { renderBoot, resetBoot } from './components/boot.js';
import { renderJourney, bindYearbooks } from './components/journeyMap.js';
import { renderYearbook, renderRoster, renderWall, renderMedia } from './components/views.js';
import { renderModal, initModalKeys } from './components/profileModal.js';
import { renderNote } from './components/notes.js';
import { renderAuth, initAuthModalKeys } from './components/authModal.js';
import { renderPhotoUploadModal } from './components/photoUploadModal.js';
import { renderProfileEditModal } from './components/profileEditModal.js';
import { renderAccountModal } from './components/accountModal.js';
import { initAuth } from './lib/auth.js';
import { loadJourneyPhotos } from './lib/journeyPhotoStore.js';
import { loadNotes, onNotesChange } from './lib/notesStore.js';
import { allPhotos, loadPhotos, onPhotosChange, refreshPhotoLink, refreshPhotoLinksIfExpired } from './lib/photoStore.js';
import { loadProfiles, onProfilesChange } from './lib/profileStore.js';
import { loadReactions } from './lib/reactionsStore.js';
import { loadWall } from './lib/wallStore.js';
import { initTooltip, hideTooltip } from './components/tooltip.js';
import { extractStoragePath } from './lib/storageHelpers.js';

installAvatarFallback();
const bootEl = $('#boot-view');
const classEl = $('#class-view');

const enterClass = (view = 'journey', query = '') => {
  setState({ mode: 'class', view, query });
};
const goBoot = () => { hideTooltip(); resetBoot(); setState({ mode: 'boot', modalId: null, noteId: null }); };

renderBoot(bootEl, { expected: CONFIG.expectedProfiles, onEnter: () => enterClass('journey'), onSearch: (q) => enterClass('journey', q.trim()) });
initHeader({ enterClass, goBoot });
initTooltip();
initModalKeys();
initAuthModalKeys();
bindYearbooks(classEl);

const VIEWS = { journey: renderJourney, yearbook: renderYearbook, roster: renderRoster, vault: renderMedia, wall: renderWall };
let last = {};

onProfilesChange(() => {
  const s = getState();
  if (s.mode === 'class') {
    const list = students.filter((x) => matches(x, s.query));
    VIEWS[s.view](classEl, list, s.query);
  }
  if (s.modalId) renderModal();
});
onNotesChange(() => {
  const s = getState();
  if (s.modalId) renderModal();
  if (s.noteId) renderNote();
});
onPhotosChange(() => {
  const s = getState();
  if (s.mode === 'class' && (s.view === 'roster' || s.view === 'yearbook')) {
    const list = students.filter((x) => matches(x, s.query));
    VIEWS[s.view](classEl, list, s.query);
  }
  if (s.modalId) renderModal();
});

function render(s) {
  renderHeader(s);
  bootEl.hidden = s.mode !== 'boot';
  classEl.hidden = s.mode !== 'class';

  if (s.mode === 'class') {
    const list = students.filter((x) => matches(x, s.query));
    const changed = ['mode', 'view', 'query', 'authReady'].some((k) => last[k] !== s[k]) || (last.user?.id ?? null) !== (s.user?.id ?? null);
    if (changed) { hideTooltip(); classEl.dataset.view = s.view; VIEWS[s.view](classEl, list, s.query); }
  }
  if (last.modalId !== s.modalId || last.gallery !== s.gallery || last.noteId !== s.noteId) { renderModal(); renderNote(); }
  if ((last.user?.id ?? null) !== (s.user?.id ?? null)) {
    loadProfiles(true);
    loadWall(true);
    loadPhotos(true);
    loadJourneyPhotos(true);
    loadNotes(true);
    loadReactions(true);
  }
  if (last.authOpen !== s.authOpen || (s.authOpen && last.authError !== s.authError)) renderAuth();
  if (last.uploadOpen !== s.uploadOpen) renderPhotoUploadModal();
  if (last.profileEditOpen !== s.profileEditOpen || last.profileEditRoll !== s.profileEditRoll) renderProfileEditModal();
  if (last.accountOpen !== s.accountOpen) renderAccountModal();
  if (s.user && s.authOpen) queueMicrotask(() => setState({ authOpen: false, authError: '' }));
  last = { ...s };
}

subscribe(render);
render(getState());

// Boot background data layers + restore session
loadProfiles();
loadWall();
loadPhotos();
loadJourneyPhotos();
loadNotes();
loadReactions();

const failedPhotoPaths = new Set();
const PHOTO_LINK_REFRESH_MS = 50 * 60 * 1000;
let lastPhotoLinkRefresh = Date.now();

function updateImagesForPath(storagePath, signedUrl) {
  for (const image of document.images) {
    if (extractStoragePath(image.currentSrc || image.src) === storagePath) image.src = signedUrl;
  }
}

document.addEventListener('error', (event) => {
  const image = event.target;
  if (image?.tagName !== 'IMG') return;
  const storagePath = extractStoragePath(image.currentSrc || image.src);
  if (!storagePath || failedPhotoPaths.has(storagePath)) return;
  failedPhotoPaths.add(storagePath);
  refreshPhotoLink(storagePath).then((signedUrl) => {
    if (signedUrl) updateImagesForPath(storagePath, signedUrl);
  }).catch((error) => {
    console.error('Could not refresh a failed photo link:', error);
  });
}, true);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || Date.now() - lastPhotoLinkRefresh < PHOTO_LINK_REFRESH_MS) return;
  lastPhotoLinkRefresh = Date.now();
  failedPhotoPaths.clear();
  const renderedPaths = new Set([...document.images]
    .map((image) => extractStoragePath(image.currentSrc || image.src))
    .filter(Boolean));
  const loadedPhotoPaths = new Set(allPhotos().map((photo) => photo.storagePath).filter(Boolean));
  refreshPhotoLinksIfExpired().then(() => Promise.all([...renderedPaths]
    .filter((storagePath) => !loadedPhotoPaths.has(storagePath))
    .map(async (storagePath) => {
      const signedUrl = await refreshPhotoLink(storagePath);
      if (signedUrl) updateImagesForPath(storagePath, signedUrl);
    }))).catch((error) => {
    console.error('Could not refresh expiring photo links:', error);
  });
});

initAuth().then(() => {
  let after = null;
  try { after = sessionStorage.getItem('hub-after-login'); sessionStorage.removeItem('hub-after-login'); } catch { /* ignore */ }
  if (after && getState().user) enterClass(after);
});
