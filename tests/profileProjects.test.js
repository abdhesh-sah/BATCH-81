// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { sanitizeProjects } from '../src/lib/profileStore.js';
import { applyProfileOverrides, byRoll } from '../src/utils/students.js';

const ROLL = 'ACE081BEI004';

describe('profileStore projects', () => {
  it('sanitizes project items and strips untrusted photo URLs', () => {
    const clean = sanitizeProjects([
      {
        title: 'Auto Billing System',
        kind: 'Major Project',
        context: 'BEI 6th Sem',
        summary: 'RFID & weight-sensor cart.',
        tags: ['Arduino', 'ESP32'],
        github: 'github.com/abdhesh/smart-bill',
        demo: 'https://youtu.be/demo1',
        photoUrl: 'https://evil.example/hack.jpg',
      },
      {
        title: '',
        kind: 'Lab Build',
      },
    ], ROLL);

    expect(clean).toHaveLength(1);
    expect(clean[0]).toMatchObject({
      title: 'Auto Billing System',
      kind: 'Major Project',
      context: 'BEI 6th Sem',
      summary: 'RFID & weight-sensor cart.',
      tags: ['Arduino', 'ESP32'],
      github: 'https://github.com/abdhesh/smart-bill',
      demo: 'https://youtu.be/demo1',
      photoUrl: '',
    });
  });

  it('merges projects onto student records via applyProfileOverrides', () => {
    const proj = [{ title: 'Rover', kind: 'Lab Build', tags: ['ROS2'], github: '', demo: '', photoUrl: '' }];
    applyProfileOverrides([{ roll: ROLL, projects: proj }]);
    expect(byRoll(ROLL).projects).toEqual(proj);
    applyProfileOverrides([]);
    expect(byRoll(ROLL).projects).toEqual([]);
  });
});
