# ACEM Batch 2081 // Memory Hub

Interactive class-memory website for ACEM Batch 2081 (BCT · BEI · BCE · BEL). It includes the Journey timeline, Yearbook, Class Roster, Batch Media Vault, Wall, and student datasheet modal.

## Run

```bash
npm install
npm run dev       # http://localhost:5173
npm test          # focused Vitest coverage
npm run build     # outputs dist/
```

Supabase is optional. Without Supabase URL/key values in `.env.local`, the app runs in local mode and stores user-generated content in this browser. In Supabase mode, sign-in is limited to rostered ACEM Batch 2081 accounts and shared content is subject to database row-level security (RLS). Local mode does not require a Turnstile key.

## Structure

```text
public/
  images/                       site photos and real student portraits
src/
  data/students.json            roster and static profiles
  components/journeyMap.js      Journey timeline and search-result cards
  lib/                          Supabase auth and data stores
  utils/                        student, DOM, audio, and lightbox helpers
  styles/                       application styles
scripts/import-sheet.mjs        preview/apply profile CSV imports
supabase/schema.sql              complete schema for a new database
supabase/migrations/             ordered changes for existing databases
supabase/tests/rls_access.sql    rollback-only private-note RLS check
tests/students.test.js           focused student/auth helper tests
```

## Photos and visibility

Static portraits are local files named by roll number. A missing avatar uses a flower image from `public/defaults/`, selected by a hash of the roll number for display only; if that image fails to load, the existing initials fallback is used. A profile with no real gallery photos shows three items labelled “Placeholder.” Defaults are not student or photo records and are excluded from Media Vault content, albums, counts, and search. External image hosts are not accepted for wall-post or profile avatars: remote photo URLs must point to this project's `batch-photos` storage bucket under the matching author's roll folder. The client and database both enforce this rule.

New wall posts and uploaded photos default to **Batch only**. Existing database rows are not changed by the privacy migration. Shared notes and posts remain subject to their selected visibility and the RLS policies; personal notes are private to their author.

To find existing wall/profile rows whose URLs do not meet the storage rule, run:

```sql
select 'wall_posts' as source, id::text as row_id, author_roll as roll, photo_url as url
from public.wall_posts
where not public.is_batch_photo_url(photo_url, author_roll)
union all
select 'student_profiles', roll, roll, avatar_url
from public.student_profiles
where not public.is_batch_photo_url(avatar_url, roll);
```

If the query returns rows, replace those URLs with matching batch-photo uploads or clear them. After it returns no rows, validate the deferred constraints:

```sql
alter table public.wall_posts validate constraint wall_photo_batch_url_chk;
alter table public.student_profiles validate constraint profile_avatar_batch_url_chk;
```

## Supabase setup

1. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Never put a Supabase secret/service-role key in the frontend.
2. For a new project, run `supabase/schema.sql` in the Supabase SQL Editor. For an existing database, apply unapplied files in `supabase/migrations/` in order. The migrations are designed to be re-run; migration `003_privacy_and_limits.sql` leaves existing visibility values intact.
3. Keep email confirmation enabled. Configure the private `batch-photos` storage bucket and policies through the schema.
4. The database enforces daily quotas of 50 notes and 200 reactions per user over the previous 24 hours. Usage is append-only, so deleting content does not reset a quota.
5. To verify private-note and `journey_photos` RLS, run `supabase/tests/rls_access.sql` after setup. It requires two valid ACEM accounts and rolls back its fixture and changes.
6. **Using a test Supabase project:** The client reads the allowed storage host from `VITE_SUPABASE_URL` in `.env.local`, while the database keeps the host in a single SQL function, `public.supabase_project_host()`. To point a test project at its own storage host, set `VITE_SUPABASE_URL` in `.env.local` and update that function in the test project's SQL Editor (or before running `supabase/schema.sql`):

```sql
create or replace function public.supabase_project_host()
returns text language sql immutable as $$
  select 'YOUR-TEST-PROJECT.supabase.co';
$$;
```

### Cloudflare Turnstile

Turnstile is optional locally and required only when enabled in Supabase:

1. In Cloudflare, open **Turnstile**, create a widget for the deployed hostname (and `localhost` if you want to test the remote auth flow locally), and copy its site key and secret key.
2. Deploy the site with the site key set as `VITE_TURNSTILE_SITE_KEY`. The site key is public; do not put the secret key in `.env.local` or frontend code.
3. After the deployment is live, open the Supabase project dashboard and go to **Authentication → Bot and Abuse Protection**. Enable CAPTCHA, select Turnstile, and enter the secret key.
4. Test email code, sign-up, password sign-in, and password reset. The app resets the challenge after each attempt.

## Profile CSV importer

The standalone `batch_profile_form.html` file is not present in this repository, so the repository does not currently serve a profile intake form. The importer can process a compatible CSV export from an external form or sheet. It requires the `fullName`, `rollNumber`, and `permission` columns; it also reads `profilePhoto`, `quote`, `bestFriends`, and `memoryPhotos` when present.

Preview first; it does not write files or download photos:

```bash
npm run import:sheet -- path/to/profiles.csv
```

Apply changes only with `--write`. This backs up `src/data/students.json` to `src/data/students.json.bak` first:

```bash
npm run import:sheet -- path/to/profiles.csv --write
```

Rows are matched to existing rolls. Invalid or unknown rolls, missing names, submissions without permission, and earlier duplicate submissions are reported and skipped. Existing profile values are preserved unless `--overwrite` is used. Google Drive photos can be downloaded during a write when shared for access; use `--no-photos` to skip them. Other options: `--overwrite`.

Assigned roll numbers are fixed. Keep a roster entry when a student leaves, and leave its name empty rather than reusing or shifting that roll number. Entries with empty names are hidden from active student views and sign-in.

## Related content

The Wall stores memoirs, optionally addressed to a classmate. A student's profile quote is separate and appears on their yearbook card/datasheet. In local mode, media and notes are stored in the browser; Supabase mode synchronizes supported content for signed-in batch members according to RLS and visibility.

## Shortcuts

`Ctrl/Cmd+K` search · `Esc` close · `←` `→` previous/next student in the datasheet.
