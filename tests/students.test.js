import { afterEach, describe, expect, it } from 'vitest';
import { rollFromEmail } from '../src/lib/auth.js';
import { applyProfileOverrides, avatarSrc, byRoll, defaultAvatarForRoll } from '../src/utils/students.js';

const ROLL = 'ACE081BEI004';
const ROLL_WITHOUT_AVATAR = 'ACE081BEI001';

afterEach(() => applyProfileOverrides([]));

describe('rollFromEmail', () => {
  it('accepts a supported ACEM address and returns its roster roll', () => {
    expect(rollFromEmail('abdhesh.ace081bei004@acem.edu.np')).toBe(ROLL);
  });

  it('rejects unsupported domains, roll prefixes, and unknown rolls', () => {
    expect(rollFromEmail('abdhesh.ace081bei004@example.com')).toBeNull();
    expect(rollFromEmail('abdhesh.ace081xyz004@acem.edu.np')).toBeNull();
    expect(rollFromEmail('unknown.ace081bei999@acem.edu.np')).toBeNull();
  });
});

describe('applyProfileOverrides', () => {
  it('preserves saved empty fields and falls back to the static avatar', () => {
    const staticAvatar = byRoll(ROLL).avatar;

    applyProfileOverrides([{
      roll: ROLL,
      quote: '',
      project: '',
      specialization: '',
      linkedin: '',
      avatar_url: 'https://untrusted.example/avatar.jpg',
      resolved_avatar_url: 'https://untrusted.example/avatar.jpg',
    }]);

    const student = byRoll(ROLL);
    expect(student.quote).toBe('');
    expect(student.project).toBe('');
    expect(student.specialization).toBe('');
    expect(student.linkedin).toBe('');
    expect(student.avatar).toBe(staticAvatar);
    expect(avatarSrc(student)).toBe('defaults/flower-072.jpg');
  });
});

describe('defaultAvatarForRoll', () => {
  it('selects the same flower for a roll regardless of letter case', () => {
    expect(defaultAvatarForRoll(ROLL)).toBe('defaults/flower-072.jpg');
    expect(defaultAvatarForRoll(ROLL.toLowerCase())).toBe('defaults/flower-072.jpg');
  });

  it('uses the fallback for display without modifying the student record', () => {
    const student = { roll: ROLL_WITHOUT_AVATAR, name: 'Student', avatar: '', gallery: [] };
    expect(avatarSrc(student)).toBe('defaults/flower-077.jpg');
    expect(student.avatar).toBe('');
    expect(student.gallery).toEqual([]);
  });
});
