import { CONFIG } from '../config.js';
import { setState } from '../state.js';
import { esc } from '../utils/dom.js';
import { closeLightbox, openLightbox } from '../utils/lightbox.js';
import { avatarImg, benchLabel, DEPT_ORDER, deptName, students } from '../utils/students.js';
import { notesFor } from './notes.js';
export { renderMedia } from './mediaVault.js';
export { renderWall } from './wall.js';
export { renderYearbook } from './yearbook.js';

const PAGE_SIZE = 120;
const ui = { classroom: null, filterDept: 'all', layout: 'collage', roomView: 'seating', bench: 'all', limit: PAGE_SIZE };
const empty = '<div class="empty"><b>No matching classmate</b><p>Try a name, roll number, department or bench.</p></div>';

const BENCH_ROWS = {
  1: 'Bench #01 (Window Row)',
  2: 'Bench #02 (Middle Row)',
  3: 'Bench #03 (Center Row)',
  4: 'Bench #04 (Backbench Row)',
};

const BENCH_SCRAPS = [
  { caption: 'Late night viva survive!', sticky: 'Who has the lab manual?' },
  { caption: 'Tea at canteen', sticky: 'Code first, football next!' },
  { caption: 'After lab sprint', sticky: 'Submit before midnight!' },
];

const CHALK_BUILDING_ICON = `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M24 6L8 15h32L24 6z"/><path d="M12 15v24M36 15v24M8 39h32"/><path d="M18 39v-8h12v8"/><path d="M16 20h4v4h-4zM28 20h4v4h-4zM16 27h4v4h-4zM28 27h4v4h-4z"/><path d="M6 22h6M36 22h6M6 39V22M42 39V22"/></svg>`;

const CAMERA_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`;

const FAIRY_LIGHTS_SVG = `<svg class="cr-fairy-lights" viewBox="0 0 360 34" preserveAspectRatio="none" aria-hidden="true"><path d="M0 4 Q 60 22, 120 7 T 240 9 T 360 5" fill="none" stroke="#3c2f23" stroke-width="1.3"/><circle cx="28" cy="12" r="3.5" class="cr-bulb b1"/><circle cx="68" cy="17" r="3.5" class="cr-bulb b2"/><circle cx="108" cy="11" r="3.5" class="cr-bulb b1"/><circle cx="156" cy="8" r="3.5" class="cr-bulb b2"/><circle cx="204" cy="13" r="3.5" class="cr-bulb b1"/><circle cx="254" cy="11" r="3.5" class="cr-bulb b2"/><circle cx="302" cy="15" r="3.5" class="cr-bulb b1"/><circle cx="338" cy="9" r="3.5" class="cr-bulb b2"/></svg>`;

const CLASSROOMS = {
  BCT: {
    room: 'BLOCK A · ROOM 204',
    shortRoom: 'Room 204',
    accent: 'bct',
    tagline: 'Algorithms, systems, and late-night code reviews. Where 2081 began.',
    caption: 'Room 204: Late night coding sessions ☕',
    boardDoodle: 'Algorithms\ncode\ndebug() && coffee();',
    stickies: ['Viva prep!', 'Backbenchers only!', 'Late-night debugging 2 AM'],
    ornament: 'clip',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/></svg>',
  },
  BEI: {
    room: 'BLOCK B · LAB 102',
    shortRoom: 'Lab 102',
    accent: 'bei',
    tagline: 'Oscilloscopes, microcontrollers, and solder smoke. Where 2081 began.',
    caption: 'Lab 102: Remember the smell of solder smoke? ⚡',
    boardDoodle: 'V = I × R\n555 Timer · ADC\nf = 1 / 2πRC',
    stickies: ['Check the breadboard!', 'Oscilloscope lab', 'Who has the lab manual?'],
    ornament: 'note',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h3l2.5-6 4 12 3-8 2 2H21"/></svg>',
  },
  BCE: {
    room: 'BLOCK C · STUDIO 301',
    shortRoom: 'Studio 301',
    accent: 'bce',
    tagline: 'Blueprints, structures, and surveying mornings. Where 2081 began.',
    caption: 'Studio 301: Surveying in the morning sun 📐',
    boardDoodle: 'ΣFx = 0\nΣFy = 0\nΣM = 0',
    stickies: ['Theodolite at 7 AM', 'AutoCAD deadline!', 'Drafting studio'],
    ornament: 'tape',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18M6 20V9l6-5 6 5v11M10 20v-5h4v5"/></svg>',
  },
  BEL: {
    room: 'BLOCK D · BAY 108',
    shortRoom: 'Bay 108',
    accent: 'bel',
    tagline: 'High voltage labs, machines, and power grids. Where 2081 began.',
    caption: 'Bay 108: Sparks, coils, and friendship ⚡',
    boardDoodle: 'P = √3 · V · I · cosφ\n50 Hz Grid\n3-Phase Sync',
    stickies: ['Three-phase lab', 'Watch the breaker!', 'Transformer viva'],
    ornament: 'tape',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>',
  },
};

function deptPhotos(allInDept) {
  const pics = [];
  for (const s of allInDept) {
    for (const src of s.gallery || []) {
      if (!pics.includes(src)) pics.push(src);
      if (pics.length >= 6) return pics;
    }
  }
  return pics;
}

function studentHighlight(s) {
  const parts = [];
  if (s.labPartner) parts.push(`Lab Partner: ${s.labPartner}`);
  if (s.project) parts.push(s.project);
  if (s.quote) parts.push(`“${s.quote}”`);
  if (!parts.length && s.specialization) parts.push(s.specialization);
  if (!parts.length && s.favoriteTool) parts.push(`Tool: ${s.favoriteTool}`);
  if (parts.length) {
    const icon = s.project ? '🛠' : s.quote ? '📝' : '✨';
    return { icon, text: parts.join(' · ') };
  }
  return { icon: '✨', text: `${benchLabel(s.bench)} · Batch ${CONFIG.batch}` };
}

function studentCardHtml(s) {
  const notes = notesFor(s.id).length;
  const photos = (s.gallery || []).length;
  const hl = studentHighlight(s);
  const footText = notes
    ? `${notes} ${notes === 1 ? 'memory' : 'memories'} pinned`
    : `${photos} ${photos === 1 ? 'moment' : 'moments'} shared`;
  return `
    <article class="card cr-seat-card" data-id="${s.id}">
      <div class="cr-seat-top">
        ${avatarImg(s, 'card-avatar')}
        <div class="cr-seat-title">
          <div class="cr-seat-head">
            <h3>${esc(s.name)}</h3>
            <span class="cr-seat-roll">${esc(s.roll)}</span>
          </div>
          <p class="cr-seat-dept">${esc(s.dept)} · ${esc(deptName(s.dept))}</p>
        </div>
      </div>
      <p class="cr-seat-highlight"><span class="cr-hl-icon" aria-hidden="true">${hl.icon}</span><span>${esc(hl.text)}</span></p>
      <div class="card-actions">
        <button type="button" class="btn primary cr-btn-sheet" data-act="sheet">Open Datasheet</button>
        <button type="button" class="btn cr-btn-gallery" data-act="gallery">${CAMERA_ICON}<span>View Gallery</span></button>
      </div>
      <div class="cr-seat-foot">
        <span class="cr-foot-heart"><i aria-hidden="true">♥</i> ${esc(footText)}</span>
      </div>
    </article>`;
}

function classroomCardHtml(dept, allInDept, matchedCount, hasQuery, isCollage) {
  const meta = CLASSROOMS[dept] || { room: `ROOM · ${dept}`, accent: 'bct', tagline: deptName(dept), caption: deptName(dept), ornament: 'tape', icon: '' };
  const benches = new Set(allInDept.map((s) => s.bench)).size;
  const preview = allInDept.slice(0, 4);
  const extra = Math.max(0, allInDept.length - preview.length);
  const firstNames = allInDept.slice(0, 3).map((s) => s.name.split(' ')[0]).join(', ');
  const restNames = Math.max(0, allInDept.length - 3);
  const pics = deptPhotos(allInDept);
  const countLabel = hasQuery
    ? `${matchedCount} / ${allInDept.length} Students`
    : `${allInDept.length} Students · ${benches} ${benches === 1 ? 'Bench' : 'Benches'}`;

  const collageHtml = isCollage ? `
    <div class="cr-collage" aria-hidden="true">
      <div class="cr-polaroid-back">
        ${(pics[1] || pics[0]) ? `<img src="${esc(pics[1] || pics[0])}" alt="" loading="lazy" />` : '<span class="cr-photo-empty"></span>'}
      </div>
      <div class="cr-polaroid-front">
        ${meta.ornament === 'clip' ? '<span class="cr-paperclip"></span>' : '<span class="cr-tape"></span>'}
        <div class="cr-polaroid-img">${pics[0] ? `<img src="${esc(pics[0])}" alt="" loading="lazy" />` : '<span class="cr-photo-empty">No photo yet</span>'}</div>
        ${meta.ornament === 'note'
          ? `<span class="cr-sticky-note">${esc(meta.caption)}</span>`
          : `<span class="cr-polaroid-cap">${esc(meta.caption)}</span>`}
      </div>
    </div>` : '';

  return `
    <article class="cr-card cr-${esc(meta.accent)} ${isCollage ? 'is-collage' : 'is-grid'}" data-enter-room="${esc(dept)}" tabindex="0" role="button" aria-label="Enter ${esc(dept)} ${esc(deptName(dept))} classroom (${allInDept.length} students)">
      <div class="cr-card-body">
        <div class="cr-card-top">
          <span class="cr-room-code">${esc(meta.room)}</span>
          <span class="cr-count-pill">${esc(countLabel)}</span>
        </div>

        <div class="cr-head">
          <span class="cr-emblem">${meta.icon}</span>
          <div>
            ${dept === 'BCT' || dept === 'BEL'
              ? `<h3 class="cr-dept-name"><span class="cr-inline-code">${esc(dept)} ·</span> ${esc(deptName(dept))}</h3>`
              : `<span class="cr-dept-code">${esc(dept)}</span><h3 class="cr-dept-name">${esc(deptName(dept))}</h3>`}
          </div>
        </div>

        <p class="cr-tagline">${esc(meta.tagline)}</p>

        <div class="cr-classmates-block">
          <span class="cr-classmates-label">${allInDept.length} Classmates</span>
          <div class="cr-avatar-stack">
            ${preview.map((s) => avatarImg(s, 'cr-mini-avatar')).join('')}
            ${extra > 0 ? `<span class="cr-more-bubble">+${extra}</span>` : ''}
          </div>
          <span class="cr-preview-names">${esc(firstNames)}${restNames > 0 ? ` +${restNames} more` : ''}</span>
        </div>
      </div>

      <div class="cr-card-side">
        ${collageHtml}
        <span class="cr-enter-btn">Enter Classroom &amp; Relive Memories →</span>
      </div>
    </article>`;
}

export function renderRoster(root, list = students, query = '') {
  const cleanQuery = query.trim();

  if (!ui.classroom) {
    const isCollage = ui.layout === 'collage';
    const visibleDepts = ui.filterDept === 'all' ? DEPT_ORDER : DEPT_ORDER.filter((d) => d === ui.filterDept);
    const heroPics = deptPhotos(students);

    root.innerHTML = `
      <div class="page cr-page">
        <section class="cr-hero-stage">
          <div class="cr-corner-scrap cr-scrap-l" aria-hidden="true">
            ${heroPics[0] ? `<div class="cr-bg-polaroid p1"><img src="${esc(heroPics[0])}" alt="" /></div>` : ''}
            ${heroPics[1] ? `<div class="cr-bg-polaroid p2"><img src="${esc(heroPics[1])}" alt="" /></div>` : ''}
          </div>
          <div class="cr-corner-scrap cr-scrap-r" aria-hidden="true">
            <div class="cr-batch-tag">Batch ${CONFIG.batch}</div>
            ${heroPics[2] ? `<div class="cr-bg-polaroid p3"><img src="${esc(heroPics[2])}" alt="" /></div>` : ''}
            ${heroPics[3] ? `<div class="cr-bg-polaroid p4"><img src="${esc(heroPics[3])}" alt="" /></div>` : ''}
          </div>

          <header class="cr-hero">
            <h2 class="cr-hero-title">Classrooms</h2>
            <p class="cr-hero-sub">Revisiting the halls where memories were made. Step inside department classrooms, view the benches where we sat, and re-explore datasheets.</p>
          </header>
        </section>

        <div class="cr-controls-bar">
          <p class="cr-summary">${DEPT_ORDER.length} Classrooms · ${students.length} Students · ${CONFIG.benches.length} Benches · Countless Memories</p>
          <div class="cr-dept-pills" role="group" aria-label="Filter classrooms by department">
            <button type="button" class="cr-pill ${ui.filterDept === 'all' ? 'active' : ''}" data-cr-dept="all">All Departments</button>
            ${DEPT_ORDER.map((d) => `<button type="button" class="cr-pill ${ui.filterDept === d ? 'active' : ''}" data-cr-dept="${esc(d)}">${esc(d)}</button>`).join('')}
          </div>
          <div class="cr-view-toggle" role="group" aria-label="Classroom layout">
            <button type="button" class="cr-toggle-btn ${!isCollage ? 'active' : ''}" data-cr-layout="grid">⊞ Grid View</button>
            <button type="button" class="cr-toggle-btn ${isCollage ? 'active' : ''}" data-cr-layout="collage">◫ Memory Collage View</button>
          </div>
        </div>

        <div class="cr-grid ${isCollage ? 'is-collage' : 'is-grid'}">
          ${visibleDepts.map((dept) => {
            const allInDept = students.filter((s) => s.dept === dept);
            const matchedInDept = list.filter((s) => s.dept === dept).length;
            return classroomCardHtml(dept, allInDept, matchedInDept, Boolean(cleanQuery), isCollage);
          }).join('')}
        </div>

        ${cleanQuery ? `
          <section class="cr-search-wrap">
            <h3 class="cr-search-title">Matching Students (${list.length})</h3>
            ${list.length ? `<div class="roster">${list.slice(0, PAGE_SIZE).map(studentCardHtml).join('')}</div>` : empty}
          </section>` : ''}
      </div>`;

    const page = root.querySelector('.cr-page');
    const enterRoom = (el) => {
      const roomBtn = el.closest('[data-enter-room]');
      if (!roomBtn) return false;
      ui.classroom = roomBtn.dataset.enterRoom;
      ui.bench = 'all';
      ui.limit = PAGE_SIZE;
      renderRoster(root, list, query);
      return true;
    };

    page.addEventListener('click', (e) => {
      const deptPill = e.target.closest('[data-cr-dept]');
      if (deptPill) {
        ui.filterDept = deptPill.dataset.crDept;
        renderRoster(root, list, query);
        return;
      }
      const layoutBtn = e.target.closest('[data-cr-layout]');
      if (layoutBtn) {
        ui.layout = layoutBtn.dataset.crLayout;
        renderRoster(root, list, query);
        return;
      }
      if (enterRoom(e.target)) return;
      const c = e.target.closest('.card');
      if (c) {
        const b = e.target.closest('[data-act]');
        setState({ modalId: Number(c.dataset.id), gallery: b?.dataset.act === 'gallery' });
      }
    });
    page.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-enter-room]')) {
        e.preventDefault();
        enterRoom(e.target);
      }
    });
    return;
  }

  const dept = ui.classroom;
  const meta = CLASSROOMS[dept] || {
    room: `ROOM · ${dept}`,
    shortRoom: dept,
    accent: 'bct',
    tagline: deptName(dept),
    caption: deptName(dept),
    boardDoodle: 'ACEM Batch 2081',
    stickies: ['Batch 2081!', 'Lab partners', 'Memories'],
    icon: '',
  };
  const roomStudents = list.filter((s) => s.dept === dept);
  const benches = [...new Set(roomStudents.map((s) => s.bench))].sort((a, b) => a - b);
  if (ui.bench !== 'all' && !benches.includes(Number(ui.bench))) ui.bench = 'all';

  const filtered = ui.bench === 'all' ? roomStudents : roomStudents.filter((s) => s.bench === Number(ui.bench));
  const visible = filtered.slice(0, ui.limit);
  const remaining = filtered.length - visible.length;
  const roomPics = deptPhotos(roomStudents.length ? roomStudents : students.filter((s) => s.dept === dept));
  const projectCount = roomStudents.filter((s) => s.project).length;
  const totalPhotosCount = roomStudents.reduce((sum, s) => sum + (s.gallery || []).length, 0);

  // Group visible students by bench for Seating Map View
  const benchGroups = new Map();
  for (const s of visible) {
    if (!benchGroups.has(s.bench)) benchGroups.set(s.bench, []);
    benchGroups.get(s.bench).push(s);
  }
  const orderedBenchNums = [...benchGroups.keys()].sort((a, b) => a - b);

  // Build Gallery Collage View items for this classroom
  const roomCollagePhotos = [];
  for (const s of roomStudents) {
    for (const src of s.gallery || []) {
      roomCollagePhotos.push({ src, student: s });
    }
  }
  const visibleCollage = roomCollagePhotos.slice(0, ui.limit);
  const remainingCollage = roomCollagePhotos.length - visibleCollage.length;

  const allSingleSeat = orderedBenchNums.length > 1 && orderedBenchNums.every((b) => benchGroups.get(b).length === 1);

  const seatingHtml = filtered.length
    ? `<div class="cr-benches-stack ${allSingleSeat ? 'is-compact-grid' : ''}">
        ${orderedBenchNums.map((bNum, idx) => {
          const benchStudents = benchGroups.get(bNum);
          const benchTitle = BENCH_ROWS[bNum] || benchLabel(bNum);
          const hasLights = idx % 2 === 1;
          const isSingle = benchStudents.length === 1;
          const scrap = BENCH_SCRAPS[idx % BENCH_SCRAPS.length];
          const benchPhotoIdx = roomCollagePhotos.findIndex((p) => p.student.bench === bNum);
          const scrapPhoto = benchPhotoIdx >= 0 ? roomCollagePhotos[benchPhotoIdx].src : (roomPics.length ? roomPics[idx % roomPics.length] : null);
          const scrapHtml = !allSingleSeat && idx < orderedBenchNums.length - 1
            ? `<div class="cr-bench-scraps" aria-hidden="${benchPhotoIdx < 0 ? 'true' : 'false'}">
                ${benchPhotoIdx >= 0
                  ? `<button type="button" class="cr-scrap-polaroid" data-room-lb="${benchPhotoIdx}" title="Preview bench memory">`
                  : '<div class="cr-scrap-polaroid">'}
                  <span class="cr-tape"></span>
                  <div class="cr-scrap-img">${scrapPhoto ? `<img src="${esc(scrapPhoto)}" alt="" loading="lazy" />` : '<span class="cr-photo-empty">No photo yet</span>'}</div>
                  <span class="cr-scrap-cap">${esc(scrap.caption)}</span>
                ${benchPhotoIdx >= 0 ? '</button>' : '</div>'}
                <span class="cr-scrap-sticky">
                  <span class="cr-tape"></span>
                  ${esc(scrap.sticky)}
                </span>
              </div>`
            : '';

          return `
            <section class="cr-bench-desk ${isSingle ? 'is-single' : ''}">
              <header class="cr-wood-ledge ${hasLights ? 'has-lights' : ''}">
                ${hasLights ? FAIRY_LIGHTS_SVG : ''}
                <span class="cr-wood-title">${esc(benchTitle)}</span>
                <span class="cr-wood-meta">${benchStudents.length} ${benchStudents.length === 1 ? 'seat' : 'seats'}</span>
                <span class="cr-wood-clip" aria-hidden="true"></span>
              </header>
              <div class="cr-bench-body">
                <div class="cr-seat-grid">
                  ${benchStudents.map(studentCardHtml).join('')}
                </div>
              </div>
            </section>
            ${scrapHtml}`;
        }).join('')}
      </div>
      ${remaining > 0 ? `<div class="vault-more"><button type="button" class="btn primary" data-roster-more>Show More (${Math.min(PAGE_SIZE, remaining)} of ${remaining} left)</button><button type="button" class="btn" data-roster-all>Show All (${filtered.length})</button></div>` : ''}`
    : empty;

  const collageViewHtml = roomCollagePhotos.length
    ? `<div class="cr-room-gallery">
        ${visibleCollage.map((item, idx) => `
          <article class="cr-room-polaroid">
            <span class="cr-tape" aria-hidden="true"></span>
            <button type="button" class="cr-room-photo" data-room-lb="${idx}" aria-label="Preview photo from ${esc(item.student.name)}">
              <img src="${esc(item.src)}" alt="Memory from ${esc(item.student.name)}" loading="lazy" />
            </button>
            <button type="button" class="cr-room-photo-cap" data-open-student="${item.student.id}">
              <span>${esc(item.student.name)}</span>
              <small>${esc(item.student.roll)} · ${esc(benchLabel(item.student.bench))}</small>
            </button>
          </article>`).join('')}
      </div>
      ${remainingCollage > 0 ? `<div class="vault-more"><button type="button" class="btn primary" data-roster-more>Show More Photos (${Math.min(PAGE_SIZE, remainingCollage)} of ${remainingCollage} left)</button><button type="button" class="btn" data-roster-all>Show All (${roomCollagePhotos.length})</button></div>` : ''}`
    : `<div class="empty"><b>No classroom photos yet</b><p>Add photos to students in ${esc(dept)} to fill the collage.</p></div>`;

  root.innerHTML = `
    <div class="page cr-page cr-inside">
      <div class="cr-ambient-bg" aria-hidden="true">
        <svg class="cr-margin-sketch cr-sketch-bl" viewBox="0 0 180 120"><path d="M18 60h26l6-12 8 24 8-24 8 24 6-12h28M60 28v16M52 36h16M130 42l22 18-22 18V42zM118 52h12M118 68h12M152 60h20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="34" cy="96" r="10" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>
        <span class="cr-coffee-ring"></span>
        <span class="cr-margin-tape"></span>
      </div>

      <div class="cr-topbar">
        <button type="button" class="btn cr-back-btn" data-exit-room>← All Classrooms</button>
        <div class="cr-switchers" role="group" aria-label="Switch classroom">
          ${DEPT_ORDER.map((d) => `<button type="button" class="cr-pill ${d === dept ? 'active' : ''}" data-switch-room="${esc(d)}">${esc(d)}</button>`).join('')}
        </div>
      </div>

      <section class="cr-chalkboard">
        <div class="cr-chalk-left">
          <span class="cr-chalk-emblem">${CHALK_BUILDING_ICON}</span>
          <div>
            <h2>${esc(meta.room)} — ${esc(dept)} · ${esc(deptName(dept))}</h2>
            <p>${esc(meta.tagline)}</p>
          </div>
        </div>
        <div class="cr-chalk-right">
          <b>${filtered.length} ${filtered.length === 1 ? 'Student' : 'Students'}</b>
          <small>${benches.length} ${benches.length === 1 ? 'Bench' : 'Benches'} · ${projectCount ? `${projectCount} Project Repos` : `${totalPhotosCount} Photos`} · Batch ${CONFIG.batch}</small>
        </div>
      </section>

      <section class="cr-front-wall">
        <div class="cr-wall-left" aria-hidden="true">
          <div class="cr-sketch-card">
            <span class="cr-tape"></span>
            <svg viewBox="0 0 120 76"><path d="M12 38h20l14-20v40l-14-20M46 38h18M64 26h20v24H64zM84 38h24" fill="none" stroke="#5b6d82" stroke-width="1.8" stroke-linejoin="round"/><circle cx="24" cy="60" r="6" fill="none" stroke="#8a7a63" stroke-width="1.3"/><path d="M72 16v10M72 50v10" stroke="#8a7a63" stroke-width="1.3"/></svg>
          </div>
          <div class="cr-wall-polaroid">
            <span class="cr-tape"></span>
            <div class="cr-wall-polaroid-img">${roomPics[0] ? `<img src="${esc(roomPics[0])}" alt="" loading="lazy" />` : '<span class="cr-photo-empty">No photo yet</span>'}</div>
          </div>
          <div class="cr-wall-notesheet">
            <span class="cr-tape"></span>
            <span class="cr-ns-line"></span>
            <span class="cr-ns-line short"></span>
            <span class="cr-ns-line"></span>
            <span class="cr-ns-line mid"></span>
          </div>
        </div>

        <div class="cr-whiteboard">
          <span class="cr-wb-header">FRONT OF CLASSROOM — WHITEBOARD &amp; PROJECTOR SCREEN</span>
          <div class="cr-wb-surface">
            <pre class="cr-wb-doodle">${esc(meta.boardDoodle)}</pre>
            <div class="cr-wb-welcome">
              <strong>Welcome to ${esc(dept)}</strong>
              <span>${esc(meta.shortRoom)}!</span>
            </div>
            <svg class="cr-wb-diagram" viewBox="0 0 130 74" aria-hidden="true">
              <rect x="14" y="18" width="26" height="22" rx="3" fill="none" stroke="#64748b" stroke-width="1.8"/>
              <path d="M18 14v4M27 14v4M36 14v4M18 40v4M27 40v4M36 40v4" stroke="#64748b" stroke-width="1.4"/>
              <path d="M40 29h24l12-14h24M64 29l12 14h24" fill="none" stroke="#64748b" stroke-width="1.6"/>
              <circle cx="104" cy="15" r="3" fill="#3b82f6"/>
              <circle cx="104" cy="43" r="3" fill="#10b981"/>
              <polygon points="108,58 118,58 113,49" fill="none" stroke="#94a3b8" stroke-width="1.4"/>
            </svg>
          </div>
          <div class="cr-wb-tray" aria-hidden="true">
            <span class="cr-eraser"></span>
            <span class="cr-marker blue"></span>
            <span class="cr-marker red"></span>
          </div>
        </div>

        <div class="cr-wall-stickies" aria-hidden="true">
          ${(meta.stickies || []).map((txt, i) => `<span class="cr-wall-sticky s${i + 1}"><span class="cr-tape"></span>${esc(txt)}</span>`).join('')}
        </div>
      </section>

      <div class="cr-room-toolbar">
        <div class="cr-dept-pills" role="group" aria-label="Filter by bench">
          ${benches.length > 1 ? `<button type="button" class="cr-pill ${ui.bench === 'all' ? 'active' : ''}" data-room-bench="all">All Benches (${roomStudents.length})</button>` : ''}
          ${benches.map((b) => `<button type="button" class="cr-pill ${Number(ui.bench) === b ? 'active' : ''}" data-room-bench="${b}">${esc(BENCH_ROWS[b] || benchLabel(b))} (${roomStudents.filter((s) => s.bench === b).length})</button>`).join('')}
        </div>
        <div class="cr-view-toggle" role="group" aria-label="Classroom interior view">
          <button type="button" class="cr-toggle-btn ${ui.roomView === 'seating' ? 'active' : ''}" data-room-view="seating">⊞ Seating Map View</button>
          <button type="button" class="cr-toggle-btn ${ui.roomView === 'gallery' ? 'active' : ''}" data-room-view="gallery">🖼 Gallery Collage View</button>
        </div>
      </div>

      ${ui.roomView === 'seating' ? seatingHtml : collageViewHtml}
    </div>`;

  root.querySelector('.cr-page').addEventListener('click', (e) => {
    if (e.target.closest('[data-exit-room]')) {
      ui.classroom = null;
      ui.bench = 'all';
      ui.limit = PAGE_SIZE;
      renderRoster(root, list, query);
      return;
    }
    const switchBtn = e.target.closest('[data-switch-room]');
    if (switchBtn) {
      ui.classroom = switchBtn.dataset.switchRoom;
      ui.bench = 'all';
      ui.limit = PAGE_SIZE;
      renderRoster(root, list, query);
      return;
    }
    const viewBtn = e.target.closest('[data-room-view]');
    if (viewBtn) {
      ui.roomView = viewBtn.dataset.roomView;
      ui.limit = PAGE_SIZE;
      renderRoster(root, list, query);
      return;
    }
    const benchBtn = e.target.closest('[data-room-bench]');
    if (benchBtn) {
      ui.bench = benchBtn.dataset.roomBench;
      ui.limit = PAGE_SIZE;
      renderRoster(root, list, query);
      return;
    }
    if (e.target.closest('[data-roster-more]')) { ui.limit += PAGE_SIZE; renderRoster(root, list, query); return; }
    if (e.target.closest('[data-roster-all]')) {
      ui.limit = ui.roomView === 'gallery' ? roomCollagePhotos.length : filtered.length;
      renderRoster(root, list, query);
      return;
    }
    const lbBtn = e.target.closest('[data-room-lb]');
    if (lbBtn) {
      const idx = Number(lbBtn.dataset.roomLb);
      openLightbox({
        items: roomCollagePhotos.map((item) => ({
          src: item.src,
          alt: `Memory photo from ${item.student.name}`,
          title: item.student.name,
          subtitle: `${item.student.roll} · ${benchLabel(item.student.bench)}`,
          avatarHtml: avatarImg(item.student, 'vault-mini-avatar'),
          studentId: item.student.id,
          footerHtml: `
            <button type="button" class="btn" data-lb-action="datasheet">Open Datasheet</button>
            <button type="button" class="btn primary" data-lb-action="gallery">View ${esc(item.student.name.split(' ')[0])}'s Gallery</button>`,
        })),
        index: idx,
        onAction: (btn, item) => {
          closeLightbox(true);
          setState({ modalId: item.studentId, gallery: btn.dataset.lbAction === 'gallery' });
        },
      });
      return;
    }
    const openStu = e.target.closest('[data-open-student]');
    if (openStu) {
      setState({ modalId: Number(openStu.dataset.openStudent), gallery: false });
      return;
    }
    const c = e.target.closest('.card');
    if (c) {
      const b = e.target.closest('[data-act]');
      setState({ modalId: Number(c.dataset.id), gallery: b?.dataset.act === 'gallery' });
    }
  });
}
