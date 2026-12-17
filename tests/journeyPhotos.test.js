import { describe, expect, it } from 'vitest';
import { resolveMilestonePhoto, selectableJourneyPhotos } from '../src/lib/journeyPhotoStore.js';

const MILESTONE = { id: '2081', year: '2081', title: 'The First Hello' };

const PHOTOS = [
  { id: 'p-pub-2081', year: '2081', visibility: 'public', source: 'remote', src: 'https://example.com/1.jpg' },
  { id: 'p-batch-2081', year: '2081', visibility: 'batch', source: 'remote', src: 'https://example.com/2.jpg' },
  { id: 'p-pub-2082', year: '2082', visibility: 'public', source: 'remote', src: 'https://example.com/3.jpg' },
  { id: 'p-static-2081', year: '2081', visibility: 'public', source: 'static', src: 'defaults/flower-001.jpg' },
];

describe('journeyPhotoStore helpers', () => {
  it('returns null in local mode so milestones show placeholders', () => {
    const map = new Map([['2081', 'p-pub-2081']]);
    expect(resolveMilestonePhoto(MILESTONE, PHOTOS, { remote: false, user: null, map })).toBeNull();
  });

  it('resolves mapped public photos in remote mode', () => {
    const map = new Map([['2081', 'p-pub-2081']]);
    expect(resolveMilestonePhoto(MILESTONE, PHOTOS, { remote: true, user: null, map })?.id).toBe('p-pub-2081');
  });

  it('hides batch-only mapped photos from logged-out visitors', () => {
    const map = new Map([['2081', 'p-batch-2081']]);
    expect(resolveMilestonePhoto(MILESTONE, PHOTOS, { remote: true, user: null, map })).toBeNull();
    expect(resolveMilestonePhoto(MILESTONE, PHOTOS, { remote: true, user: { id: 'u1' }, map })?.id).toBe('p-batch-2081');
  });

  it('only offers public uploaded photos from the milestone year for selection', () => {
    const picks = selectableJourneyPhotos('2081', PHOTOS);
    expect(picks.map((p) => p.id)).toEqual(['p-pub-2081']);
  });
});
