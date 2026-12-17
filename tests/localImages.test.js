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

  it('has 100 valid JPEG default flower files and existing fallback targets', () => {
    const defaultsDir = path.join(PUBLIC_DIR, 'defaults');
    const defaultFiles = fs.readdirSync(defaultsDir).sort();
    const expectedFiles = Array.from({ length: 100 }, (_, i) => `flower-${String(i + 1).padStart(3, '0')}.jpg`);
    expect(defaultFiles).toEqual(expectedFiles);

    for (const fileName of defaultFiles) {
      const buf = fs.readFileSync(path.join(defaultsDir, fileName));
      expect(buf.length).toBeGreaterThan(100);
      expect(buf[0]).toBe(0xff);
      expect(buf[1]).toBe(0xd8);
    }

    for (const src of DEFAULT_PROFILE_PLACEHOLDERS) {
      expect(fs.existsSync(path.join(PUBLIC_DIR, src))).toBe(true);
    }
    for (const s of students) {
      const flower = defaultAvatarForRoll(s.roll);
      expect(fs.existsSync(path.join(PUBLIC_DIR, flower))).toBe(true);
    }
  });
});
