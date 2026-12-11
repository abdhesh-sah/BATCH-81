-- =====================================================================
-- ACEM Batch 2081 Memory Hub — database + storage + security rules for Supabase
-- Paste this whole file into: Supabase Dashboard → SQL Editor → New query → Run
-- Safe to re-run (idempotent).
-- =====================================================================

-- 1) Who is this? Read the roll number out of a college e-mail address.
--    abdhesh.ace081bei004@acem.edu.np  ->  ACE081BEI004
--    Anything that is not an @acem.edu.np address with an ACE081 roll returns NULL.
create or replace function public.email_roll(e text)
returns text
language sql
immutable
as $$
  select upper((regexp_match(lower(coalesce(e, '')),
    '(?:^|[._-])(ace081(?:bct|bei|bce|bel)[0-9]{3})@acem\.edu\.np$'))[1]);
$$;

-- The roll of whoever is making the current request (NULL if not an ACEM student).
create or replace function public.my_roll()
returns text
language sql
stable
as $$
  select public.email_roll(auth.jwt() ->> 'email');
$$;

-- 2) Only ACEM Batch 2081 e-mails may create an account at all.
create or replace function public.only_acem_signups()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.email_roll(new.email) is null then
    raise exception 'Only ACEM Batch 2081 college emails (name.ace081xxx000@acem.edu.np) can sign up.';
  end if;
  return new;
end;
$$;

drop trigger if exists only_acem_signups on auth.users;
create trigger only_acem_signups
  before insert on auth.users
  for each row execute function public.only_acem_signups();

-- 3) Admins (can moderate any post, photo, or note). Nobody can read this table through the API.
create table if not exists public.admins (
  roll text primary key check (roll ~ '^ACE081(BCT|BEI|BCE|BEL)[0-9]{3}$')
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where roll = public.my_roll());
$$;
grant execute on function public.is_admin() to authenticated;

-- =====================================================================
-- 4) Student Profiles (live editable overrides layered onto static students.json)
--    Public read; each signed-in student can edit ONLY their own row.
-- =====================================================================
create table if not exists public.student_profiles (
  roll           text primary key check (roll ~ '^ACE081(BCT|BEI|BCE|BEL)[0-9]{3}$'),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bench          smallint check (bench is null or bench between 1 and 4),
  specialization text not null default '' check (char_length(specialization) <= 120),
  project        text not null default '' check (char_length(project) <= 160),
  lab_partner    text not null default '' check (char_length(lab_partner) <= 80),
  favorite_tool  text not null default '' check (char_length(favorite_tool) <= 80),
  quote          text not null default '' check (char_length(quote) <= 280),
  linkedin       text not null default '' check (char_length(linkedin) <= 200),
  avatar_url     text not null default '' check (char_length(avatar_url) <= 500),
  updated_at     timestamptz not null default now()
);

alter table public.student_profiles enable row level security;

drop policy if exists "anyone read profiles" on public.student_profiles;
drop policy if exists "owner upsert profile" on public.student_profiles;
drop policy if exists "owner update profile" on public.student_profiles;

create policy "anyone read profiles" on public.student_profiles
  for select to anon, authenticated
  using (true);

create policy "owner upsert profile" on public.student_profiles
  for insert to authenticated
  with check (
    public.my_roll() is not null
    and roll = public.my_roll()
    and user_id = auth.uid()
  );

create policy "owner update profile" on public.student_profiles
  for update to authenticated
  using (roll = public.my_roll() and user_id = auth.uid())
  with check (roll = public.my_roll() and user_id = auth.uid());

revoke all on public.student_profiles from anon, authenticated;
grant select on public.student_profiles to anon;
grant select, insert, update on public.student_profiles to authenticated;

-- =====================================================================
-- 5) The Wall. General memoirs (to_roll is NULL) and memoirs addressed to a classmate.
--    Supports optional photo attachment (photo_url) and visibility ('public' | 'batch').
-- =====================================================================
create table if not exists public.wall_posts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  author_roll text not null default public.my_roll(),
  to_roll     text,
  body        text not null,
  tone        smallint not null default 0,
  photo_url   text,
  visibility  text not null default 'public',
  created_at  timestamptz not null default now(),
  constraint body_length      check (char_length(btrim(body)) between 1 and 400),
  constraint tone_range       check (tone between 0 and 3),
  constraint author_roll_fmt  check (author_roll ~ '^ACE081(BCT|BEI|BCE|BEL)[0-9]{3}$'),
  constraint to_roll_fmt      check (to_roll is null or to_roll ~ '^ACE081(BCT|BEI|BCE|BEL)[0-9]{3}$')
);

-- Upgrade existing table cleanly if already created
alter table public.wall_posts add column if not exists photo_url text;
alter table public.wall_posts add column if not exists visibility text not null default 'public';
alter table public.wall_posts drop constraint if exists wall_visibility_chk;
alter table public.wall_posts add constraint wall_visibility_chk check (visibility in ('public', 'batch'));

create index if not exists wall_posts_created_idx on public.wall_posts (created_at desc);
create index if not exists wall_posts_to_idx on public.wall_posts (to_roll);

alter table public.wall_posts enable row level security;

drop policy if exists "members read"        on public.wall_posts;
drop policy if exists "anyone read"         on public.wall_posts;
drop policy if exists "read public or batch" on public.wall_posts;
drop policy if exists "members post"        on public.wall_posts;
drop policy if exists "authors delete own"  on public.wall_posts;
drop policy if exists "admins delete any"   on public.wall_posts;

create policy "read public or batch" on public.wall_posts
  for select to anon, authenticated
  using (visibility = 'public' or public.my_roll() is not null);

create policy "members post" on public.wall_posts
  for insert to authenticated
  with check (
    public.my_roll() is not null
    and user_id = auth.uid()
    and author_roll = public.my_roll()
  );

create policy "authors delete own" on public.wall_posts
  for delete to authenticated
  using (user_id = auth.uid());

create policy "admins delete any" on public.wall_posts
  for delete to authenticated
  using (public.is_admin());

revoke all on public.wall_posts from anon, authenticated;
grant select on public.wall_posts to anon;
grant select, insert, delete on public.wall_posts to authenticated;

create or replace function public.limit_posts()
returns trigger
language plpgsql
as $$
begin
  if (select count(*) from public.wall_posts
        where user_id = new.user_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Daily post limit reached (20). Please try again tomorrow.';
  end if;
  return new;
end;
$$;

drop trigger if exists wall_posts_limit on public.wall_posts;
create trigger wall_posts_limit
  before insert on public.wall_posts
  for each row execute function public.limit_posts();

-- =====================================================================
-- 6) Photos Storage Metadata + Supabase Storage Bucket ('batch-photos')
-- =====================================================================
create table if not exists public.photos (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  owner_roll   text not null default public.my_roll(),
  subject_roll text,
  storage_path text not null,
  url          text not null,
  album_id     text not null default 'courtyard-hangout',
  tag          text not null default 'Campus',
  year         text not null default '2081',
  dept         text not null default 'BEI',
  title        text not null,
  caption      text not null default '',
  visibility   text not null default 'public',
  width        integer,
  height       integer,
  size_bytes   integer,
  created_at   timestamptz not null default now(),
  constraint photos_owner_fmt   check (owner_roll ~ '^ACE081(BCT|BEI|BCE|BEL)[0-9]{3}$'),
  constraint photos_subject_fmt check (subject_roll is null or subject_roll ~ '^ACE081(BCT|BEI|BCE|BEL)[0-9]{3}$'),
  constraint photos_title_len   check (char_length(btrim(title)) between 1 and 120),
  constraint photos_cap_len     check (char_length(caption) <= 300),
  constraint photos_vis_chk     check (visibility in ('public', 'batch')),
  constraint photos_year_chk    check (year in ('2081', '2082', '2083', '2084', '2085')),
  constraint photos_size_chk    check (size_bytes is null or (size_bytes > 0 and size_bytes <= 5242880))
);

alter table public.photos drop constraint if exists photos_size_chk;
alter table public.photos add constraint photos_size_chk check (size_bytes is null or (size_bytes > 0 and size_bytes <= 5242880));

create index if not exists photos_created_idx on public.photos (created_at desc);
create index if not exists photos_album_idx   on public.photos (album_id);
create index if not exists photos_subject_idx on public.photos (subject_roll);

alter table public.photos enable row level security;

drop policy if exists "read public or batch photos" on public.photos;
drop policy if exists "members upload photo meta"  on public.photos;
drop policy if exists "owners update photo meta"   on public.photos;
drop policy if exists "owners delete photo meta"   on public.photos;
drop policy if exists "admins delete photo meta"   on public.photos;

create policy "read public or batch photos" on public.photos
  for select to anon, authenticated
  using (visibility = 'public' or public.my_roll() is not null);

create policy "members upload photo meta" on public.photos
  for insert to authenticated
  with check (
    public.my_roll() is not null
    and user_id = auth.uid()
    and owner_roll = public.my_roll()
    and storage_path like (public.my_roll() || '/%')
  );

create policy "owners update photo meta" on public.photos
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and owner_roll = public.my_roll());

create policy "owners delete photo meta" on public.photos
  for delete to authenticated
  using (user_id = auth.uid());

create policy "admins delete photo meta" on public.photos
  for delete to authenticated
  using (public.is_admin());

revoke all on public.photos from anon, authenticated;
grant select on public.photos to anon;
grant select, insert, update, delete on public.photos to authenticated;

create or replace function public.limit_photos()
returns trigger
language plpgsql
as $$
begin
  if (select count(*) from public.photos
        where user_id = new.user_id and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Daily photo upload limit reached (30). Please try again tomorrow.';
  end if;
  return new;
end;
$$;

drop trigger if exists photos_daily_limit on public.photos;
create trigger photos_daily_limit
  before insert on public.photos
  for each row execute function public.limit_photos();

-- Create the public storage bucket for compressed photos (5MB limit, images only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('batch-photos', 'batch-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Storage RLS policies (wrapped so restricted storage.objects ownership doesn't roll back the rest of schema.sql)
do $$
begin
  drop policy if exists "public read batch photos"   on storage.objects;
  drop policy if exists "members upload own folder"  on storage.objects;
  drop policy if exists "members delete own folder"  on storage.objects;
  drop policy if exists "admins delete any photo"    on storage.objects;

  create policy "public read batch photos" on storage.objects
    for select to anon, authenticated
    using (bucket_id = 'batch-photos');

  create policy "members upload own folder" on storage.objects
    for insert to authenticated
    with check (
      bucket_id = 'batch-photos'
      and public.my_roll() is not null
      and (storage.foldername(name))[1] = public.my_roll()
    );

  create policy "members delete own folder" on storage.objects
    for delete to authenticated
    using (
      bucket_id = 'batch-photos'
      and public.my_roll() is not null
      and (storage.foldername(name))[1] = public.my_roll()
    );

  create policy "admins delete any photo" on storage.objects
    for delete to authenticated
    using (bucket_id = 'batch-photos' and public.is_admin());
exception
  when insufficient_privilege then
    raise notice 'Skipped storage.objects policies (add them in Supabase Dashboard -> Storage -> Policies for bucket "batch-photos").';
end $$;

-- =====================================================================
-- 7) Notes Storage (Private personal notebook, Batch-only shared notes, Public study/memory notes)
-- =====================================================================
create table if not exists public.notes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  author_roll  text not null default public.my_roll(),
  subject_roll text,
  title        text not null default '',
  body         text not null,
  folder       text not null default 'memories',
  tags         text[] not null default '{}',
  tone         smallint not null default 0,
  visibility   text not null default 'private',
  pinned       boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint notes_author_fmt  check (author_roll ~ '^ACE081(BCT|BEI|BCE|BEL)[0-9]{3}$'),
  constraint notes_subject_fmt check (subject_roll is null or subject_roll ~ '^ACE081(BCT|BEI|BCE|BEL)[0-9]{3}$'),
  constraint notes_title_len   check (char_length(title) <= 120),
  constraint notes_body_len    check (char_length(btrim(body)) between 1 and 4000),
  constraint notes_folder_chk  check (folder in ('memories', 'academics', 'projects', 'personal')),
  constraint notes_tone_chk    check (tone between 0 and 3),
  constraint notes_vis_chk     check (visibility in ('private', 'batch', 'public'))
);

create index if not exists notes_user_idx    on public.notes (user_id, updated_at desc);
create index if not exists notes_vis_idx     on public.notes (visibility, updated_at desc);
create index if not exists notes_subject_idx on public.notes (subject_roll);

alter table public.notes enable row level security;

drop policy if exists "read notes by visibility" on public.notes;
drop policy if exists "members create notes"     on public.notes;
drop policy if exists "authors update own notes" on public.notes;
drop policy if exists "authors delete own notes" on public.notes;
drop policy if exists "admins delete any note"   on public.notes;

create policy "read notes by visibility" on public.notes
  for select to anon, authenticated
  using (
    visibility = 'public'
    or (visibility = 'batch' and public.my_roll() is not null)
    or (visibility = 'private' and user_id = auth.uid())
  );

create policy "members create notes" on public.notes
  for insert to authenticated
  with check (
    public.my_roll() is not null
    and user_id = auth.uid()
    and author_roll = public.my_roll()
  );

create policy "authors update own notes" on public.notes
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and author_roll = public.my_roll());

create policy "authors delete own notes" on public.notes
  for delete to authenticated
  using (user_id = auth.uid());

create policy "admins delete any note" on public.notes
  for delete to authenticated
  using (public.is_admin() and visibility <> 'private');

revoke all on public.notes from anon, authenticated;
grant select on public.notes to anon;
grant select, insert, update, delete on public.notes to authenticated;

-- =====================================================================
-- 8) Reactions & Bookmarks (synced likes and saved items across Wall & Photos)
-- =====================================================================
create table if not exists public.reactions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target_type text not null check (target_type in ('wall', 'photo', 'note')),
  target_id   text not null check (char_length(target_id) between 1 and 120),
  kind        text not null check (kind in ('heart', 'bookmark')),
  created_at  timestamptz not null default now(),
  unique (user_id, target_type, target_id, kind)
);

create index if not exists reactions_target_idx on public.reactions (target_type, target_id);

alter table public.reactions enable row level security;

drop policy if exists "anyone read hearts"       on public.reactions;
drop policy if exists "owners read bookmarks"    on public.reactions;
drop policy if exists "members toggle reactions" on public.reactions;
drop policy if exists "members remove reactions" on public.reactions;

create policy "anyone read hearts" on public.reactions
  for select to anon, authenticated
  using (kind = 'heart' or user_id = auth.uid());

create policy "members toggle reactions" on public.reactions
  for insert to authenticated
  with check (public.my_roll() is not null and user_id = auth.uid());

create policy "members remove reactions" on public.reactions
  for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.reactions from anon, authenticated;
grant select on public.reactions to anon;
grant select, insert, delete on public.reactions to authenticated;

-- 9) Refresh PostgREST schema cache so new tables work immediately:
notify pgrst, 'reload schema';

-- 10) Make yourself an admin (edit the roll, then run this line once):
-- insert into public.admins (roll) values ('ACE081BEI004') on conflict do nothing;
