// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  isProjectNote,
  parseProjectNote,
  serializeProjectBody,
} from '../src/lib/notesStore.js';

describe('Project note serialization', () => {
  it('serializes and parses structured project metadata cleanly', () => {
    const body = serializeProjectBody({
      title: 'Auto Billing System',
      kind: 'Major Project',
      context: 'BEI 6th Sem',
      summary: 'RFID & weight-sensor automated shopping cart.',
      tags: ['Arduino', 'ESP32', 'C++'],
      github: 'https://github.com/abdhesh/smart-bill',
      demo: 'https://youtu.be/demo123',
      photoId: 'photo-1',
      photoUrl: 'https://example.com/photo.jpg',
    }, 0);

    const note = {
      id: 'n1',
      folder: 'projects',
      title: 'Auto Billing System',
      body,
      tags: ['Arduino', 'ESP32', 'C++'],
      mine: true,
      createdAt: '2026-01-01T00:00:00Z',
    };

    expect(isProjectNote(note)).toBe(true);
    const parsed = parseProjectNote(note);
    expect(parsed).toMatchObject({
      id: 'n1',
      title: 'Auto Billing System',
      kind: 'Major Project',
      context: 'BEI 6th Sem',
      summary: 'RFID & weight-sensor automated shopping cart.',
      tags: ['Arduino', 'ESP32', 'C++'],
      github: 'https://github.com/abdhesh/smart-bill',
      demo: 'https://youtu.be/demo123',
      photoId: 'photo-1',
      photoUrl: 'https://example.com/photo.jpg',
      order: 0,
      mine: true,
    });
  });

  it('ignores non-project notes', () => {
    expect(isProjectNote({ folder: 'memories', body: 'Hello world' })).toBe(false);
    expect(isProjectNote({ folder: 'projects', body: 'Plain text note' })).toBe(false);
    expect(parseProjectNote({ folder: 'projects', body: 'Plain text note' })).toBeNull();
  });
});
