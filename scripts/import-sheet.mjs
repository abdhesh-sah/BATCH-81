import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STUDENTS_FILE = path.join(ROOT, 'src', 'data', 'students.json');
const BACKUP_FILE = `${STUDENTS_FILE}.bak`;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function parseArgs(args) {
  const options = { write: false, noPhotos: false, overwrite: false, input: null };
  for (const arg of args) {
    if (arg === '--write') options.write = true;
    else if (arg === '--no-photos') options.noPhotos = true;
    else if (arg === '--overwrite') options.overwrite = true;
    else if (arg.startsWith('-')) throw new Error(`Unknown option: ${arg}`);
    else if (options.input) throw new Error('Provide exactly one CSV file path or URL.');
    else options.input = arg;
  }
  if (!options.input) throw new Error('Usage: npm run import:sheet -- <csv-path-or-url> [--write] [--no-photos] [--overwrite]');
  return options;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field === '') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }

  if (quoted) throw new Error('CSV ends inside a quoted field.');
  row.push(field);
  if (row.some((cell) => cell.trim())) rows.push(row);
  if (rows.length < 2) throw new Error('CSV must contain a header and at least one data row.');
  return rows;
}

async function readCsv(source) {
  if (/^https?:\/\//i.test(source)) {
    const url = new URL(source);
    if (url.protocol !== 'https:') throw new Error('CSV URLs must use HTTPS.');
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not download CSV (HTTP ${response.status}).`);
    return response.text();
  }
  return fs.readFileSync(path.resolve(process.cwd(), source), 'utf8');
}

function normalizeRoll(value) {
  const compact = String(value || '').toUpperCase().replace(/[\s-]/g, '');
  const match = /^(?:ACE081|080)(BCT|BEI|BCE|BEL)(\d{3})$/.exec(compact);
  return match ? `ACE081${match[1]}${match[2]}` : null;
}

function isPermitted(value) {
  return ['yes', 'true', '1', 'on', 'y'].includes(String(value || '').trim().toLowerCase());
}

function readCell(row, indexes, key) {
  const index = indexes.get(key.toLowerCase());
  return index === undefined ? '' : String(row[index] || '').trim();
}

function driveFileId(value) {
  const text = String(value || '').trim();
  if (!text) return null;
  if (/^[A-Za-z0-9_-]{20,}$/.test(text)) return text;

  try {
    const url = new URL(text);
    if (!['drive.google.com', 'drive.usercontent.google.com'].includes(url.hostname.toLowerCase())) return null;
    const fromPath = /\/file\/d\/([A-Za-z0-9_-]{20,})/.exec(url.pathname)?.[1];
    const fromQuery = url.searchParams.get('id');
    const id = fromPath || fromQuery;
    return id && /^[A-Za-z0-9_-]{20,}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

function driveFileIds(value) {
  const text = String(value || '').trim();
  if (!text) return [];
  let values = [text];
  if (text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) values = parsed.map(String);
    } catch {
      // Treat malformed JSON as a normal cell value and report it as an unsupported link.
    }
  } else {
    const links = text.match(/https?:\/\/(?:drive\.google\.com|drive\.usercontent\.google\.com)\/[^\s,;]+/gi);
    if (links?.length) values = links;
    else values = text.split(/[,\r\n;]+/).map((part) => part.trim()).filter(Boolean);
  }
  return [...new Set(values.map(driveFileId).filter(Boolean))];
}

function detectImageExtension(bytes, contentType) {
  const normalizedType = String(contentType || '').split(';')[0].trim().toLowerCase();
  if (normalizedType === 'image/jpeg' && bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpg';
  if (normalizedType === 'image/png' && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (normalizedType === 'image/gif' && bytes.subarray(0, 3).toString() === 'GIF') return 'gif';
  if (normalizedType === 'image/webp' && bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') return 'webp';

  if (normalizedType === 'application/octet-stream') {
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpg';
    if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
    if (bytes.subarray(0, 3).toString() === 'GIF') return 'gif';
    if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') return 'webp';
  }
  throw new Error('Drive did not return a supported image; download this file manually.');
}

async function downloadDriveImage(id) {
  const url = new URL('https://drive.google.com/uc');
  url.searchParams.set('export', 'download');
  url.searchParams.set('id', id);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Drive download failed (HTTP ${response.status}).`);
  const declaredSize = Number(response.headers.get('content-length') || 0);
  if (declaredSize > MAX_IMAGE_BYTES) throw new Error('Drive image exceeds the 10 MB limit; download it manually.');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) throw new Error('Drive image is empty or exceeds the 10 MB limit.');
  const extension = detectImageExtension(bytes, response.headers.get('content-type'));
  return { bytes, extension };
}

function reportSkipped(skipped) {
  if (!skipped.length) return;
  console.log('\nSkipped rows:');
  for (const item of skipped) console.log(`  Row ${item.row}: ${item.reason}`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const csvRows = parseCsv(await readCsv(options.input));
  const headers = csvRows[0].map((header) => header.replace(/^\uFEFF/, '').trim());
  const indexes = new Map(headers.map((header, index) => [header.toLowerCase(), index]));
  for (const required of ['fullName', 'rollNumber', 'permission']) {
    if (!indexes.has(required.toLowerCase())) throw new Error(`CSV is missing the "${required}" column from the profile form.`);
  }

  const students = JSON.parse(fs.readFileSync(STUDENTS_FILE, 'utf8'));
  const studentsByRoll = new Map(students.map((student) => [student.roll.toUpperCase(), student]));
  const latestByRoll = new Map();
  const skipped = [];

  for (let index = 1; index < csvRows.length; index++) {
    const row = csvRows[index];
    const rowNumber = index + 1;
    const roll = normalizeRoll(readCell(row, indexes, 'rollNumber'));
    if (!roll) {
      skipped.push({ row: rowNumber, reason: 'invalid roll number' });
      continue;
    }
    const previous = latestByRoll.get(roll);
    if (previous) skipped.push({ row: previous.rowNumber, reason: `superseded by later submission for ${roll}` });
    latestByRoll.set(roll, { row, rowNumber });
  }

  const permitted = [];
  for (const [roll, submission] of latestByRoll) {
    const student = studentsByRoll.get(roll);
    if (!student) {
      skipped.push({ row: submission.rowNumber, reason: `unknown roll ${roll}` });
      continue;
    }
    if (!isPermitted(readCell(submission.row, indexes, 'permission'))) {
      skipped.push({ row: submission.rowNumber, reason: 'permission is not Yes' });
      continue;
    }
    const fullName = readCell(submission.row, indexes, 'fullName');
    if (!fullName) {
      skipped.push({ row: submission.rowNumber, reason: 'full name is empty' });
      continue;
    }
    permitted.push({ ...submission, roll, student, fullName });
  }

  if (options.write) {
    fs.copyFileSync(STUDENTS_FILE, BACKUP_FILE);
    console.log(`Backup written: ${path.relative(ROOT, BACKUP_FILE)}`);
  } else {
    console.log('Preview only. No files or photos will be written; pass --write to apply.');
  }

  const manualDownloads = [];
  let changedStudents = 0;
  let plannedPhotos = 0;
  const writeValue = (student, key, value) => {
    if (!value) return false;
    if (!options.overwrite && String(student[key] || '').trim()) return false;
    if (student[key] === value) return false;
    student[key] = value;
    return true;
  };

  for (const submission of permitted) {
    const { student, row, rowNumber, roll } = submission;
    let changed = false;
    changed = writeValue(student, 'name', submission.fullName) || changed;
    changed = writeValue(student, 'quote', readCell(row, indexes, 'quote')) || changed;
    changed = writeValue(student, 'labPartner', readCell(row, indexes, 'bestFriends')) || changed;

    if (!options.noPhotos) {
      const avatarCell = readCell(row, indexes, 'profilePhoto');
      const shouldImportAvatar = Boolean(avatarCell) && (options.overwrite || !student.avatar);
      if (shouldImportAvatar) {
        const ids = driveFileIds(avatarCell);
        if (!ids.length) {
          manualDownloads.push({ row: rowNumber, roll, photo: 'profile photo', reason: 'not a supported Google Drive link or file ID' });
        } else if (options.write) {
          try {
            const image = await downloadDriveImage(ids[0]);
            const filename = `${roll}.${image.extension}`;
            fs.mkdirSync(path.join(ROOT, 'public', 'images', 'students'), { recursive: true });
            fs.writeFileSync(path.join(ROOT, 'public', 'images', 'students', filename), image.bytes);
            changed = writeValue(student, 'avatar', `images/students/${filename}`) || changed;
          } catch (error) {
            manualDownloads.push({ row: rowNumber, roll, photo: 'profile photo', reason: error.message });
          }
        } else {
          plannedPhotos++;
        }
      }

      const memoryCell = readCell(row, indexes, 'memoryPhotos');
      const memoryIds = driveFileIds(memoryCell);
      const existingGallery = Array.isArray(student.gallery) ? student.gallery : [];
      for (const id of memoryIds) {
        const filenamePrefix = `${roll}-memory-${id}.`;
        if (existingGallery.some((photo) => path.posix.basename(photo).startsWith(filenamePrefix))) continue;
        if (options.write) {
          try {
            const image = await downloadDriveImage(id);
            const filename = `${filenamePrefix}${image.extension}`;
            fs.mkdirSync(path.join(ROOT, 'public', 'images', 'memories'), { recursive: true });
            fs.writeFileSync(path.join(ROOT, 'public', 'images', 'memories', filename), image.bytes);
            student.gallery = [...existingGallery, `images/memories/${filename}`];
            existingGallery.push(`images/memories/${filename}`);
            changed = true;
          } catch (error) {
            manualDownloads.push({ row: rowNumber, roll, photo: id, reason: error.message });
          }
        } else {
          plannedPhotos++;
        }
      }
    }

    if (changed) changedStudents++;
  }

  reportSkipped(skipped);
  if (manualDownloads.length) {
    console.log('\nPhotos to download manually:');
    for (const item of manualDownloads) console.log(`  Row ${item.row} (${item.roll}, ${item.photo}): ${item.reason}`);
  }
  console.log(`\n${options.write ? 'Updated' : 'Would update'} ${changedStudents} student record(s); ${plannedPhotos} photo download(s) ${options.write ? 'attempted' : 'planned'}.`);

  if (options.write && changedStudents) {
    fs.writeFileSync(STUDENTS_FILE, `${JSON.stringify(students, null, 2)}\n`);
    console.log(`Updated ${path.relative(ROOT, STUDENTS_FILE)}.`);
  }
  if (options.write && options.noPhotos) console.log('Photo imports were skipped by --no-photos.');
  if (options.overwrite) console.log('Existing non-empty profile fields may be replaced by submitted values.');
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
