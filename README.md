# ACEM Batch 2081 // Memory Hub

Interactive class-memory website for ACEM Batch 2081 (BCT · BEI · BCE · BEL).
Flow: **breadboard boot screen → power button → The Journey**, plus Yearbook, Class Roster, Batch Media Vault and The Wall, and a student datasheet modal.

## Run
```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # outputs /dist (static: Vercel, Netlify, GitHub Pages)
```

## Structure
```
index.html                    page shell (header, views, tooltip, modal root)
public/
  favicon.svg
  batch_profile_form.html     profile collection form (served at /batch_profile_form.html)
  images/                     site photos (abx*.jpg, journey/vault images)
  images/students/            real portraits, named by roll: ACE081BEI004.jpeg
  flower/                     TEMPORARY placeholder photos — delete before deploying
src/
  main.js                     entry: wires state -> views
  config.js                   batch, departments, benches, expected class size
  state.js                    tiny observable store (mode, view, query, modals)
  data/students.json          student roster and profiles  <-- the main data file
  utils/                      audio, dom/esc helpers, student helpers, lightbox
  components/
    boot.js                   Arduino + breadboard intro, power-on sequence
    header.js                 top navigation + Ctrl/Cmd+K search
    The JourneyMap.js         The Journey timeline (+ search-result cards)
    yearbook.js  views.js     Yearbook and Class Roster
    mediaVault.js  wall.js    Batch Media Vault and The Wall
    profileModal.js notes.js  datasheet modal and yearbook signing
    tooltip.js                hover card on search-result cards
  styles/                     base.css, boot.css, classroom.css, modal.css
```

View ids used in code: `journey`, `yearbook`, `roster`, `vault`, `wall`.

## Before going live
1. Replace the flower placeholders (`students.json` avatars/galleries and `MILESTONES` in `The JourneyMap.js`) with real photos, then delete `public/flower/`.
2. Notes and Wall posts are saved only in each visitor's own browser (localStorage). Use a shared store (e.g. the Google Sheet already behind the form) if everyone should see them.
3. Keep portraits small (about 500 px wide, under 150 KB) so 166 cards stay fast.

## Collecting profiles
Share `/batch_profile_form.html`. It posts to a Google Apps Script web app (`SCRIPT_URL` inside the file) that stores answers in Sheets and photos in Drive. The form validates roll numbers (`ACE081BEI001` style) and has a spam trap, but the Apps Script itself should also reject bad or duplicate rolls.

### Importing answers into students.json
1. In the Google Sheet: **File → Download → Comma Separated Values (.csv)** (or *Publish to web → CSV* and use that URL).
2. Preview: `npm run import:sheet -- path/to/batch_profile_form.csv`
3. Apply: `npm run import:sheet -- path/to/batch_profile_form.csv --write`

Rows are matched to existing students by roll number. Rows without "Yes" permission, with a bad or unknown roll, or superseded by a later submission are skipped and listed. Photos are downloaded from Drive into `public/images/students/` and `public/images/memories/` (the Drive files must be shared as *Anyone with the link*; otherwise the script prints the ones to download by hand). A backup `students.json.bak` is written each time. Options: `--no-photos`, `--overwrite`.

Assigned roll numbers are fixed. Keep a roster entry when a student leaves, and leave its name empty rather than reusing or shifting that roll number. Entries with empty names are retained in `students.json` but hidden from active student views and sign-in.

## Login (optional)
Without setup the Wall is browser-only. To make it shared and members-only (ACEM Batch 2081 emails), follow [`docs/LOGIN-SETUP.md`](docs/LOGIN-SETUP.md). Database rules live in `supabase/schema.sql`; data layer in `src/lib/` (`wallStore.js`, `auth.js`).

The Wall holds **memoirs** (posts by classmates, optionally addressed to one person). A person's own **profile quote** comes from the profile form and appears only on their yearbook card/datasheet.

## Shortcuts
`Ctrl/Cmd+K` search · `Esc` close · `←` `→` previous/next student in the datasheet.
