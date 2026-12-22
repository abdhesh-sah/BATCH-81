import data from '../data/students.json';
import { CONFIG } from '../config.js';
import { isAllowedBatchPhotoUrl } from '../lib/storageHelpers.js';
import { esc } from './dom.js';

export const students = data.filter((s) => String(s.name || '').trim());
export const DEPT_ORDER = ['BCT', 'BEI', 'BCE', 'BEL'];
const DEFAULT_FLOWER_IMAGES = Object.freeze(
  Array.from({ length: 100 }, (_, i) => `defaults/flower-${String(i + 1).padStart(3, '0')}.jpg`)
);
export const DEFAULT_PROFILE_PLACEHOLDERS = Object.freeze(DEFAULT_FLOWER_IMAGES.slice(0, 3));
export const benchLabel = (n) => CONFIG.benches.find((b) => b.id === n)?.label ?? `Bench #${String(n).padStart(2, '0')}`;
export const deptName = (dept) => CONFIG.departments?.[dept]?.name ?? dept;
export const byId = (id) => students.find((s) => s.id === id);

/** Build department filter pills HTML for any student list. */
export function deptFilterPills(list, activeDept = 'all', attr = 'data-dept') {
  const counts = new Map();
  for (const s of list) counts.set(s.dept, (counts.get(s.dept) || 0) + 1);
  const depts = [...counts.keys()].sort((a, b) => {
    const ia = DEPT_ORDER.indexOf(a), ib = DEPT_ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
  return `<button class="vault-pill ${activeDept === 'all' ? 'active' : ''}" ${esc(attr)}="all">All (${list.length})</button>` +
    depts.map((d) => `<button class="vault-pill ${activeDept === d ? 'active' : ''}" ${esc(attr)}="${esc(d)}">${esc(d)} (${counts.get(d)})</button>`).join('');
}

/** Datasheet ID shown on the profile ring, e.g. 2081-BEI-004 */
export const datasheetId = (s) => `${CONFIG.batch}-${s.dept === 'INFO' ? 'INF' : s.dept}-${s.roll.slice(-3)}`;

/** Deterministic fake "frequency" so every student's scope reading is stable. */
export const signalKhz = (s) => (18 + ((s.id * 37) % 600) / 100).toFixed(2);

export function initials(name) {
  return name.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase();
}

/** SVG data-URI used when a photo file is missing. */
export function fallbackAvatar(name) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="#DDEEE8"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#0F6E64" font-family="monospace" font-size="56" font-weight="700">${initials(name)}</text></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

export function defaultAvatarForRoll(roll) {
  let hash = 2166136261;
  for (const char of String(roll || '').trim().toUpperCase()) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return DEFAULT_FLOWER_IMAGES[(hash >>> 0) % DEFAULT_FLOWER_IMAGES.length];
}

export function avatarFallbackSrc(student) {
  const roll = String(student?.roll || '').toUpperCase();
  const staticAvatar = BASE_SNAPSHOT.get(roll)?.avatar;
  return staticAvatar || (roll ? defaultAvatarForRoll(roll) : fallbackAvatar(student?.name || ''));
}

export function avatarSrc(student) {
  return student?.avatar || avatarFallbackSrc(student);
}

/** <img> markup with built-in fallback (no inline JS globals needed). */
export function avatarImg(s, cls = '') {
  const name = esc(s.name);
  return `<img class="${esc(cls)}" src="${esc(avatarSrc(s))}" alt="${name}" data-fallback="${name}" data-fallback-src="${esc(defaultAvatarForRoll(s.roll))}" loading="lazy" />`;
}

/** Call once: replaces broken avatars with their deterministic flower, then initials. */
export function installAvatarFallback() {
  document.addEventListener('error', (e) => {
    const el = e.target;
    if (el.tagName !== 'IMG' || !el.dataset.fallback || el.dataset.failed === 'initials') return;
    if (el.dataset.failed === 'flower') {
      el.dataset.failed = 'initials';
      el.src = fallbackAvatar(el.dataset.fallback);
      return;
    }
    const flower = el.dataset.fallbackSrc;
    if (flower && el.getAttribute('src') !== flower) {
      el.dataset.failed = 'flower';
      el.src = flower;
    } else {
      el.dataset.failed = 'initials';
      el.src = fallbackAvatar(el.dataset.fallback);
    }
  }, true);
}

export function matches(s, q) {
  if (!q) return true;
  const hay = [s.name, s.roll, s.dept, deptName(s.dept), s.project, s.specialization, benchLabel(s.bench), s.favoriteTool].join(' ').toLowerCase();
  return hay.includes(q.toLowerCase());
}

/** Turns "linkedin.com/in/x" into a safe absolute https URL (or '' if it isn't http/https). */
export function safeUrl(raw = '') {
  const v = String(raw).trim();
  if (!v) return '';
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
  } catch { return ''; }
}

const _rollMap = new Map(students.map((s) => [s.roll.toUpperCase(), s]));
export const byRoll = (roll) => _rollMap.get(String(roll || '').toUpperCase());

const BASE_SNAPSHOT = new Map(
  students.map((s) => [
    s.roll.toUpperCase(),
    {
      bench: s.bench,
      specialization: s.specialization || '',
      project: s.project || '',
      projects: Array.isArray(s.projects) ? s.projects : [],
      labPartner: s.labPartner || '',
      favoriteTool: s.favoriteTool || '',
      quote: s.quote || '',
      linkedin: s.linkedin || '',
      avatar: s.avatar || '',
    },
  ])
);

/** Merge live student_profiles overrides onto the in-memory student records. */
export function applyProfileOverrides(overrides = []) {
  const byRollPatch = new Map(overrides.map((o) => [String(o.roll || '').toUpperCase(), o]));
  for (const s of students) {
    const key = s.roll.toUpperCase();
    const base = BASE_SNAPSHOT.get(key);
    const patch = byRollPatch.get(key);
    if (!base) continue;
    s.bench = patch?.bench ?? base.bench;
    s.specialization = patch?.specialization ?? base.specialization;
    s.project = patch?.project ?? base.project;
    s.projects = Array.isArray(patch?.projects) ? patch.projects : base.projects;
    s.labPartner = patch?.lab_partner ?? patch?.labPartner ?? base.labPartner;
    s.favoriteTool = patch?.favorite_tool ?? patch?.favoriteTool ?? base.favoriteTool;
    s.quote = patch?.quote ?? base.quote;
    s.linkedin = patch?.linkedin ?? base.linkedin;
    s.rawAvatarUrl = patch?.raw_avatar_url ?? patch?.avatar_url ?? patch?.avatarUrl ?? '';
    s.hasLiveProfile = Boolean(patch);
    const resolvedAvatarUrl = patch?.resolved_avatar_url;
    s.avatar = resolvedAvatarUrl && isAllowedBatchPhotoUrl(resolvedAvatarUrl, key, true) ? resolvedAvatarUrl : base.avatar;
  }
}
