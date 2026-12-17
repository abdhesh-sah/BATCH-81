// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  remote: false,
  state: { mode: 'class', view: 'journey', user: null },
  photoStatus: { status: 'ready', error: '' },
  journeyStatus: { status: 'ready', error: '' },
  loadPhotos: vi.fn(),
  loadJourneyPhotos: vi.fn(),
  setState: vi.fn(),
}));

vi.mock('../src/lib/photoStore.js', () => ({
  ALBUMS: [],
  allPhotos: () => [],
  deletePhoto: vi.fn(),
  loadPhotos: mocks.loadPhotos,
  onPhotosChange: vi.fn(() => () => {}),
  photoStatus: () => mocks.photoStatus,
  TAG_LIST: ['all'],
  updatePhoto: vi.fn(),
  uploadPhoto: vi.fn(),
  YEAR_META: {},
}));

vi.mock('../src/lib/journeyPhotoStore.js', () => ({
  journeyPhotoId: () => null,
  loadJourneyPhotos: mocks.loadJourneyPhotos,
  onJourneyPhotosChange: vi.fn(() => () => {}),
  journeyPhotoStatus: () => mocks.journeyStatus,
  removeJourneyPhoto: vi.fn(),
  resolveMilestonePhoto: () => null,
  selectableJourneyPhotos: () => [],
  setJourneyPhoto: vi.fn(),
}));

vi.mock('../src/lib/supabase.js', () => ({ REMOTE: mocks.remote }));
vi.mock('../src/state.js', () => ({
  getState: () => mocks.state,
  setState: mocks.setState,
  subscribe: vi.fn(() => () => {}),
}));
vi.mock('../src/utils/students.js', () => ({
  avatarImg: () => '<img />',
  benchLabel: () => '',
  byRoll: () => null,
  DEPT_ORDER: [],
  students: [{ id: 1, name: 'Student One', roll: 'ACE081BEI001', dept: 'BEI', gallery: [] }],
}));
vi.mock('../src/utils/dom.js', () => ({
  $: () => null,
  $$: () => [],
  esc: (value) => String(value ?? ''),
}));
vi.mock('../src/utils/imageCompress.js', () => ({
  ALLOWED_IMAGE_ACCEPT: 'image/*',
  formatBytes: () => '1 MB',
  MAX_RAW_BYTES: 1,
  MAX_UPLOAD_BYTES: 1,
  validateImageFile: vi.fn(),
}));
vi.mock('../src/utils/lightbox.js', () => ({ closeLightbox: vi.fn(), openLightbox: vi.fn() }));
vi.mock('../src/components/tooltip.js', () => ({
  hideTooltip: vi.fn(),
  scheduleHide: vi.fn(),
  showTooltip: vi.fn(),
}));
vi.mock('../src/components/wall.js', () => ({ wallStoryCount: () => 0 }));
vi.mock('../src/lib/reactionsStore.js', () => ({
  bookmarkedIds: () => new Set(),
  isReacted: () => false,
  onReactionsChange: vi.fn(() => () => {}),
  reactionCount: () => 0,
  toggleReaction: vi.fn(),
}));

beforeEach(() => {
  document.body.innerHTML = '';
  vi.resetModules();
  vi.clearAllMocks();
  mocks.remote = false;
  mocks.state = { mode: 'class', view: 'journey', user: null };
  mocks.photoStatus = { status: 'ready', error: '' };
  mocks.journeyStatus = { status: 'ready', error: '' };
});

describe('Journey page request lifecycle', () => {
  it('does not request data while rendering in local mode', async () => {
    const { renderJourney } = await import('../src/components/journeyMap.js');
    const root = document.createElement('main');
    document.body.append(root);

    renderJourney(root);
    renderJourney(root);

    expect(mocks.loadPhotos).not.toHaveBeenCalled();
    expect(mocks.loadJourneyPhotos).not.toHaveBeenCalled();
    expect(root.textContent).toContain('The Journey:');
    expect(root.textContent).toContain('1 stories, shared classrooms');
    expect(root.textContent).toContain('Visit classmates');
    expect(root.textContent).not.toContain('+8 classmates');
  });

  it('shows a retry after load failures and only requests again when clicked', async () => {
    mocks.remote = true;
    mocks.photoStatus = { status: 'error', error: 'Photo request failed.' };
    mocks.journeyStatus = { status: 'error', error: 'Journey request failed.' };
    const { renderJourney } = await import('../src/components/journeyMap.js');
    const root = document.createElement('main');
    document.body.append(root);

    renderJourney(root);
    expect(root.textContent).toContain('Retry');
    expect(root.textContent).toContain('Photo request failed.');
    expect(root.textContent).toContain('Journey request failed.');
    expect(mocks.loadPhotos).not.toHaveBeenCalled();
    expect(mocks.loadJourneyPhotos).not.toHaveBeenCalled();

    root.querySelector('[data-jt-retry]').click();
    renderJourney(root);

    expect(mocks.loadPhotos).toHaveBeenCalledTimes(1);
    expect(mocks.loadJourneyPhotos).toHaveBeenCalledTimes(1);
  });
});

describe('Media Vault page request lifecycle', () => {
  it('does not request data while rendering or changing layout in local mode', async () => {
    mocks.state.view = 'vault';
    const { renderMedia } = await import('../src/components/mediaVault.js');
    const root = document.createElement('main');
    document.body.append(root);

    renderMedia(root);
    root.querySelector('[data-vault-mode="albums"]').click();

    expect(mocks.loadPhotos).not.toHaveBeenCalled();
    expect(root.textContent).toContain('Batch Media Vault');
  });

  it('shows a retry after a failed load and only requests again when clicked', async () => {
    mocks.remote = true;
    mocks.state.view = 'vault';
    mocks.photoStatus = { status: 'error', error: 'Photo request failed.' };
    const { renderMedia } = await import('../src/components/mediaVault.js');
    const root = document.createElement('main');
    document.body.append(root);

    renderMedia(root);
    expect(root.textContent).toContain('Photo request failed.');
    expect(root.textContent).toContain('Retry');
    expect(mocks.loadPhotos).not.toHaveBeenCalled();

    root.querySelector('[data-vault-retry]').click();
    renderMedia(root);

    expect(mocks.loadPhotos).toHaveBeenCalledTimes(1);
  });
});
