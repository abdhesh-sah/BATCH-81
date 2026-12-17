import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE_PLACEHOLDERS, defaultAvatarForRoll, students } from '../src/utils/students.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC_DIR = path.join(ROOT, 'src');
const PUBLIC_DIR = path.join(ROOT, 'public');

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else results.push(full);
  }
  return results;
}

const IMAGE_PATH_RE = /(['"`(])(\/?(?:[A-Za-z0-9_.-]+\/)*[^'"`)\s?#${}]+\.(?:png|jpe?g|webp|gif|svg|avif))(?=[?#]|['"`)\s])/gi;

describe('src local image references', () => {
  it('does not reference any missing local image', () => {
    const missing = [];
    const files = walkFiles(SRC_DIR);

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const match of content.matchAll(IMAGE_PATH_RE)) {
        const raw = match[2];
        if (/^(?:https?:|data:|blob:|mailto:|#)/i.test(raw)) continue;
        if (raw.startsWith('image/')) continue;
        const clean = raw.replace(/^\/+/, '');
        const publicTarget = path.join(PUBLIC_DIR, clean);
        const relTarget = path.resolve(path.dirname(file), clean);
        if (!fs.existsSync(publicTarget) && !fs.existsSync(relTarget)) {
          missing.push(`${path.relative(ROOT, file)} -> ${raw}`);
        }
      }
      expect(content).not.toMatch(/['"`]images\//);
    }

    expect(missing).toEqual([]);
  });

  it('has existing default flower files for placeholders and student fallbacks', () => {
    for (const src of DEFAULT_PROFILE_PLACEHOLDERS) {
      expect(fs.existsSync(path.join(PUBLIC_DIR, src))).toBe(true);
    }
    for (const s of students) {
      const flower = defaultAvatarForRoll(s.roll);
      expect(fs.existsSync(path.join(PUBLIC_DIR, flower))).toBe(true);
    }
  });
});
