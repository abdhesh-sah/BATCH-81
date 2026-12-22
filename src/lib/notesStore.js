// Structured Notes Storage Architecture:
//   - Remote mode (Supabase public.notes): Private personal notes (RLS user_id = auth.uid()),
//     Batch-only shared notes (my_roll() IS NOT NULL), and Public study/memory notes.
//   - Local mode (IndexedDB 'notes' store): Full offline CRUD + Markdown export.
import { getState } from '../state.js';
import { byRoll } from '../utils/students.js';
import { idbDelete, idbGetAll, idbPut } from './idb.js';
import { getClient, REMOTE } from './supabase.js';

export const NOTE_FOLDERS = [
  { id: 'memories', label: 'Memories & Moments' },
  { id: 'academics', label: 'Study & Exam Notes' },
  { id: 'projects', label: 'Projects & Labs' },
  { id: 'personal', label: 'Personal Journal' },
];

const COLS = 'id,user_id,author_roll,subject_roll,title,body,folder,tags,tone,visibility,pinned,created_at,updated_at';
const PROJECT_PREFIX = '__ACEM_PROJECT_V1__:';
const isMissingTable = (e) => e?.code === 'PGRST205' || e?.code === '42P01' || /could not find the table|does not exist/i.test(e?.message || '');

let cache = [];
let status = REMOTE ? 'idle' : 'ready';
let error = '';
let loadSeq = 0;
const subs = new Set();
const emit = () => subs.forEach((fn) => fn());

export const isProjectNote = (note) =>
  Boolean(note && note.folder === 'projects' && String(note.body || '').startsWith(PROJECT_PREFIX));

export const onNotesChange = (fn) => (subs.add(fn), () => subs.delete(fn));
export const notesStatus = () => ({ status, error, remote: REMOTE });
export const allNotes = () => cache.filter((n) => !isProjectNote(n));
export const sharedNotes = () => cache.filter((n) => !isProjectNote(n) && n.visibility !== 'private');
export const notesForSubject = (roll) => {
  const key = String(roll || '').toUpperCase();
  return key ? cache.filter((n) => !isProjectNote(n) && (n.subjectRoll || '').toUpperCase() === key) : [];
};
export const sharedNotesForSubject = (roll) => {
  const key = String(roll || '').toUpperCase();
  return key ? cache.filter((n) => !isProjectNote(n) && n.visibility !== 'private' && (n.subjectRoll || '').toUpperCase() === key) : [];
};

export function parseProjectNote(note) {
  if (!isProjectNote(note)) return null;
  try {
    const raw = JSON.parse(String(note.body).slice(PROJECT_PREFIX.length));
    return {
      id: note.id,
      title: String(raw.title || note.title || '').trim(),
      kind: String(raw.kind || 'Major Project').trim(),
      context: String(raw.context || '').trim(),
      summary: String(raw.summary || '').trim(),
      tags: Array.isArray(raw.tags) ? raw.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8) : (note.tags || []),
      github: String(raw.github || '').trim(),
      demo: String(raw.demo || '').trim(),
      photoId: String(raw.photoId || '').trim(),
      photoUrl: String(raw.photoUrl || '').trim(),
      order: Number.isFinite(Number(raw.order)) ? Number(raw.order) : 0,
      mine: note.mine,
      createdAt: note.createdAt,
    };
  } catch {
    return null;
  }
}

export function projectsForRoll(roll) {
  const key = String(roll || '').toUpperCase();
  if (!key) return [];
  return cache
    .filter((n) => isProjectNote(n) && (n.subjectRoll || '').toUpperCase() === key)
    .map(parseProjectNote)
    .filter((p) => p && p.title)
    .sort((a, b) => (a.order - b.order) || String(a.createdAt).localeCompare(String(b.createdAt)));
}

const uid = () => `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function fromRow(r, myId) {
  return {
    id: r.id,
    authorRoll: r.author_roll || null,
    subjectRoll: r.subject_roll || null,
    title: r.title || '',
    body: r.body || '',
    folder: r.folder || 'memories',
    tags: Array.isArray(r.tags) ? r.tags : [],
    tone: r.tone ?? 0,
    visibility: r.visibility || 'private',
    pinned: Boolean(r.pinned),
    createdAt: r.created_at || r.createdAt || new Date().toISOString(),
    updatedAt: r.updated_at || r.updatedAt || r.created_at || new Date().toISOString(),
    mine: REMOTE ? r.user_id === myId : true,
  };
}

function sortNotes(list) {
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return String(b.updatedAt).localeCompare(String(a.updatedAt));
  });
}

function parseTags(raw) {
  if (Array.isArray(raw)) return raw.map((t) => String(t).trim()).filter(Boolean).slice(0, 8);
  return String(raw || '')
    .split(/[,\s#]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 8);
}

export async function loadNotes(force = false) {
  if (!REMOTE) {
    const rows = await idbGetAll('notes');
    cache = sortNotes(rows.map((r) => fromRow(r, null)));
    status = 'ready';
    emit();
    return;
  }
  if (!force && (status === 'loading' || status === 'ready')) return;
  const seq = ++loadSeq;
  status = 'loading';
  error = '';
  emit();
  try {
    const client = await getClient();
    const myId = getState().user?.id ?? null;
    let query = client.from('notes').select(COLS);
    if (myId) {
      query = query.or(`visibility.in.(public,batch),user_id.eq.${myId}`);
    } else {
      query = query.eq('visibility', 'public');
    }
    const { data, error: e } = await query
      .order('pinned', { ascending: false })
      .order('updated_at', { ascending: false })
      .limit(500);
    if (e) throw e;
    if (seq !== loadSeq) return;
    const safeRows = (data || []).filter((r) => r.visibility !== 'private' || (myId && r.user_id === myId));
    cache = sortNotes(safeRows.map((r) => fromRow(r, myId)));
    status = 'ready';
  } catch (e) {
    if (seq !== loadSeq) return;
    if (isMissingTable(e)) {
      cache = [];
      status = 'ready';
    } else {
      status = 'error';
      error = e?.message || 'Could not load notes.';
    }
  }
  emit();
}

export async function createNote({
  title = '',
  body,
  folder = 'memories',
  tags = [],
  tone = 0,
  visibility = 'private',
  subjectRoll = null,
  pinned = false,
}) {
  const cleanBody = String(body || '').trim();
  if (!cleanBody) throw new Error('Write a note first.');
  if (cleanBody.length > 4000) throw new Error('Keep notes under 4,000 characters.');

  const user = getState().user;
  if (REMOTE && !user) throw new Error('Please sign in to save notes.');

  const cleanTags = parseTags(tags);
  const subj = subjectRoll ? byRoll(subjectRoll)?.roll || null : null;
  const now = new Date().toISOString();

  if (!REMOTE) {
    const record = {
      id: uid(),
      author_roll: user?.roll || null,
      subject_roll: subj,
      title: String(title || '').trim().slice(0, 120),
      body: cleanBody,
      folder,
      tags: cleanTags,
      tone: Number(tone) || 0,
      visibility,
      pinned: Boolean(pinned),
      createdAt: now,
      updatedAt: now,
    };
    await idbPut('notes', record);
    const note = fromRow(record, null);
    cache = sortNotes([note, ...cache]);
    emit();
    return note;
  }

  const client = await getClient();
  const payload = {
    subject_roll: subj,
    title: String(title || '').trim().slice(0, 120),
    body: cleanBody,
    folder,
    tags: cleanTags,
    tone: Number(tone) || 0,
    visibility,
    pinned: Boolean(pinned),
  };
  const { data, error: e } = await client.from('notes').insert(payload).select(COLS).single();
  if (e) {
    if (isMissingTable(e)) throw new Error('Notes table is not set up yet. Run supabase/schema.sql in Supabase.');
    throw new Error(e.message || 'Could not create note.');
  }
  const note = fromRow(data, user.id);
  cache = sortNotes([note, ...cache]);
  emit();
  return note;
}

export async function updateNote(id, patch) {
  const existing = cache.find((n) => n.id === id);
  if (!existing) throw new Error('Note not found.');
  const now = new Date().toISOString();

  const next = {
    title: patch.title !== undefined ? String(patch.title).trim().slice(0, 120) : existing.title,
    body: patch.body !== undefined ? String(patch.body).trim() : existing.body,
    folder: patch.folder ?? existing.folder,
    tags: patch.tags !== undefined ? parseTags(patch.tags) : existing.tags,
    tone: patch.tone !== undefined ? Number(patch.tone) : existing.tone,
    visibility: patch.visibility ?? existing.visibility,
    subject_roll: patch.subjectRoll !== undefined ? (patch.subjectRoll ? byRoll(patch.subjectRoll)?.roll || null : null) : existing.subjectRoll,
    pinned: patch.pinned !== undefined ? Boolean(patch.pinned) : existing.pinned,
    updated_at: now,
  };
  if (!next.body) throw new Error('Note body cannot be empty.');
  if (next.body.length > 4000) throw new Error('Keep notes under 4,000 characters.');

  if (!REMOTE) {
    const record = {
      id: existing.id,
      author_roll: existing.authorRoll,
      subject_roll: next.subject_roll,
      title: next.title,
      body: next.body,
      folder: next.folder,
      tags: next.tags,
      tone: next.tone,
      visibility: next.visibility,
      pinned: next.pinned,
      createdAt: existing.createdAt,
      updatedAt: now,
    };
    await idbPut('notes', record);
    const updated = fromRow(record, null);
    cache = sortNotes(cache.map((n) => (n.id === id ? updated : n)));
    emit();
    return updated;
  }

  const client = await getClient();
  const { data, error: e } = await client.from('notes').update(next).eq('id', id).select(COLS);
  if (e) throw new Error(e.message || 'Could not update note.');
  if (!data || data.length === 0) throw new Error('Not allowed to update this note (0 rows affected).');
  const updated = fromRow(data[0], getState().user?.id ?? null);
  cache = sortNotes(cache.map((n) => (n.id === id ? updated : n)));
  emit();
  return updated;
}

export async function deleteNote(id) {
  if (!REMOTE) {
    await idbDelete('notes', id);
    cache = cache.filter((n) => n.id !== id);
    emit();
    return;
  }
  const client = await getClient();
  const { data, error: e } = await client.from('notes').delete().eq('id', id).select('id');
  if (e) throw new Error(e.message || 'Could not delete note.');
  if (!data || data.length === 0) throw new Error('Not allowed to delete this note (0 rows affected).');
  cache = cache.filter((n) => n.id !== id);
  emit();
}

export function serializeProjectBody(proj, order = 0) {
  const payload = {
    title: String(proj.title || '').trim().slice(0, 120),
    kind: String(proj.kind || 'Major Project').trim().slice(0, 40),
    context: String(proj.context || '').trim().slice(0, 60),
    summary: String(proj.summary || '').trim().slice(0, 500),
    tags: Array.isArray(proj.tags) ? proj.tags.map((t) => String(t).trim().slice(0, 32)).filter(Boolean).slice(0, 8) : [],
    github: String(proj.github || '').trim().slice(0, 240),
    demo: String(proj.demo || '').trim().slice(0, 240),
    photoId: String(proj.photoId || '').trim().slice(0, 120),
    photoUrl: String(proj.photoUrl || '').trim().slice(0, 500),
    order: Number(order) || 0,
  };
  return PROJECT_PREFIX + JSON.stringify(payload);
}

export async function saveProjectsForRoll(roll, projects = []) {
  const key = String(roll || '').trim().toUpperCase();
  if (!key) throw new Error('Roll number is required.');
  const user = getState().user;
  const isAdmin = Boolean(user?.isAdmin);
  const existing = projectsForRoll(key);
  const existingMap = new Map(existing.map((p) => [p.id, p]));
  const cleanNext = projects
    .map((p, i) => ({ ...p, title: String(p.title || '').trim().slice(0, 120), order: i }))
    .filter((p) => p.title);

  const keptIds = new Set();
  for (const proj of cleanNext) {
    const body = serializeProjectBody(proj, proj.order);
    const tags = Array.isArray(proj.tags) ? proj.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8) : [];
    const prev = proj.id ? existingMap.get(proj.id) : null;
    if (prev && (prev.mine || isAdmin)) {
      keptIds.add(prev.id);
      const prevBody = serializeProjectBody(prev, prev.order);
      if (prevBody !== body || prev.title !== proj.title) {
        await updateNote(prev.id, {
          title: proj.title,
          body,
          tags,
          folder: 'projects',
          visibility: 'public',
          subjectRoll: key,
        });
      }
    } else {
      const created = await createNote({
        title: proj.title,
        body,
        tags,
        folder: 'projects',
        visibility: 'public',
        subjectRoll: key,
      });
      if (created?.id) keptIds.add(created.id);
    }
  }

  for (const prev of existing) {
    if (!keptIds.has(prev.id) && (prev.mine || isAdmin)) {
      await deleteNote(prev.id);
    }
  }
}

export function exportNotesMarkdown(notes = allNotes()) {
  const lines = ['# ACEM Batch 2081 — Exported Notes', `_Exported ${new Date().toLocaleString()}_`, ''];
  for (const n of notes) {
    if (isProjectNote(n)) continue;
    const subj = n.subjectRoll ? byRoll(n.subjectRoll)?.name || n.subjectRoll : null;
    lines.push(`## ${n.title || 'Untitled Note'}`);
    lines.push(`- Folder: ${n.folder} · Visibility: ${n.visibility}${subj ? ` · About: ${subj}` : ''}`);
    if (n.tags.length) lines.push(`- Tags: ${n.tags.map((t) => `#${t}`).join(' ')}`);
    lines.push(`- Updated: ${new Date(n.updatedAt).toLocaleString()}`);
    lines.push('', n.body, '', '---', '');
  }
  return lines.join('\n');
}
