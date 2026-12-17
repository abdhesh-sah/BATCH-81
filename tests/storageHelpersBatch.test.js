import { beforeEach, describe, expect, it, vi } from 'vitest';

const createSignedUrls = vi.fn();

import { resolveSignedUrls } from '../src/lib/storageHelpers.js';

beforeEach(() => {
  vi.resetModules();
  createSignedUrls.mockReset();
});

describe('batched signed photo links', () => {
  it('signs 1,000 photos in no more than ten calls of at most 100 paths', async () => {
    createSignedUrls.mockImplementation(async (paths) => ({
      data: paths.map((path) => ({ path, signedUrl: `https://signed.test/${path}` })),
      error: null,
    }));
    const client = {
      storage: {
        from: () => ({ createSignedUrls }),
      },
    };
    const paths = Array.from({ length: 1000 }, (_, index) => `ACE081BEI001/photos/${index}.jpg`);

    const signed = await resolveSignedUrls(client, paths);

    expect(signed.size).toBe(1000);
    expect(createSignedUrls).toHaveBeenCalledTimes(10);
    expect(createSignedUrls.mock.calls.every(([batch]) => batch.length <= 100)).toBe(true);
    await resolveSignedUrls(client, paths);
    expect(createSignedUrls).toHaveBeenCalledTimes(10);
  });

  it('keeps successfully signed links when one path in a batch fails', async () => {
    createSignedUrls.mockImplementation(async (paths) => ({
      data: paths.map((path) => ({
        path,
        signedUrl: path.endsWith('/failed.jpg') ? null : `https://signed.test/${path}`,
        error: path.endsWith('/failed.jpg') ? { message: 'Not allowed' } : null,
      })),
      error: null,
    }));
    const client = {
      storage: {
        from: () => ({ createSignedUrls }),
      },
    };

    const signed = await resolveSignedUrls(client, [
      'ACE081BEI001/photos/good.jpg',
      'ACE081BEI001/photos/failed.jpg',
    ]);

    expect(signed.get('ACE081BEI001/photos/good.jpg')).toBe('https://signed.test/ACE081BEI001/photos/good.jpg');
    expect(signed.get('ACE081BEI001/photos/failed.jpg')).toBeNull();
  });
});
