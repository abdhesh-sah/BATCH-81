import { afterEach, describe, expect, it, vi } from 'vitest';
import { configuredProjectHost, isAllowedBatchPhotoUrl } from '../src/lib/storageHelpers.js';

const ROLL = 'ACE081BEI004';
const VALID_PHOTO = `https://testproj.supabase.co/storage/v1/object/public/batch-photos/${ROLL}/avatars/pic.webp`;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('configuredProjectHost and isAllowedBatchPhotoUrl', () => {
  it('reads the Supabase host from VITE_SUPABASE_URL and accepts matching batch-photos URLs', () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://testproj.supabase.co');
    expect(configuredProjectHost()).toBe('testproj.supabase.co');
    expect(isAllowedBatchPhotoUrl(VALID_PHOTO, ROLL)).toBe(true);
    expect(isAllowedBatchPhotoUrl(VALID_PHOTO.replace('testproj', 'otherproj'), ROLL)).toBe(false);
  });

  it('rejects remote URLs when VITE_SUPABASE_URL is missing or invalid', () => {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    expect(configuredProjectHost()).toBeNull();
    expect(isAllowedBatchPhotoUrl(VALID_PHOTO, ROLL)).toBe(false);

    vi.stubEnv('VITE_SUPABASE_URL', 'not-a-valid-url');
    expect(configuredProjectHost()).toBeNull();
    expect(isAllowedBatchPhotoUrl(VALID_PHOTO, ROLL)).toBe(false);

    vi.stubEnv('VITE_SUPABASE_URL', 'http://testproj.supabase.co');
    expect(configuredProjectHost()).toBeNull();
    expect(isAllowedBatchPhotoUrl(VALID_PHOTO, ROLL)).toBe(false);
  });

  it('allows local data URIs only when allowLocalData is true', () => {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    const dataUrl = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    expect(isAllowedBatchPhotoUrl(dataUrl, ROLL, false)).toBe(false);
    expect(isAllowedBatchPhotoUrl(dataUrl, ROLL, true)).toBe(true);
  });
});
