-- =====================================================================
-- ACEM Batch 2081 Memory Hub: database, storage and security rules (Supabase)
-- Paste the whole file into SQL Editor and Run. Safe to re-run.
-- REQUIRED: Authentication -> keep "Confirm email" ON. Without it anyone can
-- sign up with someone else's college address (including the admin's).
-- =====================================================================

-- 1) Identity -----------------------------------------------------------
create or replace function public.email_roll(e text)
returns text language sql immutable as $$
  select upper((regexp_match(lower(coalesce(e, '')),
    '(?:^|[._-])(ace081(?:bct|bei|bce|bel)[0-9]{3})@acem\.edu\.np$'))[1]);
$$;

create or replace function public.my_roll()
returns text language sql stable as $$
  select public.email_roll(auth.jwt() ->> 'email');
$$;

-- 2) Only batch emails may sign up, or change their email to -------------
create or replace function public.only_acem_signups()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.email_roll(new.email) is null then
    raise exception 'Only ACEM Batch 2081 college emails (name.ace081xxx000@acem.edu.np) are allowed.';
  end if;
  return new;
end; $$;

drop trigger if exists only_acem_signups on auth.users;
create trigger only_acem_signups
  before insert or update of email on auth.users
  for each row execute function public.only_acem_signups();

-- 3) Admins (managed only from the SQL Editor) ---------------------------
create table if not exists public.admins (
  roll text primary key check (roll ~ '^ACE081(BCT|BEI|BCE|BEL)[0-9]{3}$')
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where roll = public.my_roll());
$$;
grant execute on function public.is_admin() to authenticated;

-- 4) Tables --------------------------------------------------------------
create table if not exists public.student_profiles (
  roll           text primary key check (roll ~ '^ACE081(BCT|BEI|BCE|BEL)[0-9]{3}$'),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bench          smallint check (bench is null or bench between 1 and 4),
  specialization text not null default '' check (char_length(specialization) <= 120),
  project        text not null default '' check (char_length(project) <= 160),
  projects       jsonb not null default '[]'::jsonb,
  lab_partner    text not null default '' check (char_length(lab_partner) <= 80),
  favorite_tool  text not null default '' check (char_length(favorite_tool) <= 80),
  quote          text not null default '' check (char_length(quote) <= 280),
  linkedin       text not null default '' check (char_length(linkedin) <= 200),
  avatar_url     text not null default '' check (char_length(avatar_url) <= 500),
  updated_at     timestamptz not null default now()
);
alter table public.student_profiles add column if not exists projects jsonb not null default '[]'::jsonb;
alter table public.student_profiles drop constraint if exists student_profiles_projects_is_array;
alter table public.student_profiles add constraint student_profiles_projects_is_array
  check (jsonb_typeof(projects) = 'array' and jsonb_array_length(projects) <= 12) not valid;

create table if not exists public.wall_posts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  author_roll text not null default public.my_roll(),
  to_roll     text,
  body        text not null,
  tone        smallint not null default 0,
  photo_url   text,
  visibility  text not null default 'batch',
  created_at  timestamptz not null default now(),
  constraint body_length     check (char_length(btrim(body)) between 1 and 400),
  constraint tone_range      check (tone between 0 and 3),
  constraint author_roll_fmt check (author_roll ~ '^ACE081(BCT|BEI|BCE|BEL)[0-9]{3}$'),
  constraint to_roll_fmt     check (to_roll is null or to_roll ~ '^ACE081(BCT|BEI|BCE|BEL)[0-9]{3}$')
);
alter table public.wall_posts add column if not exists photo_url text;
alter table public.wall_posts add column if not exists visibility text not null default 'batch';
alter table public.wall_posts alter column visibility set default 'batch';
alter table public.wall_posts drop constraint if exists wall_visibility_chk;
alter table public.wall_posts add constraint wall_visibility_chk check (visibility in ('public', 'batch'));
create index if not exists wall_posts_created_idx on public.wall_posts (created_at desc);
create index if not exists wall_posts_to_idx on public.wall_posts (to_roll);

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
  visibility   text not null default 'batch',
  width        integer,
  height       integer,
  size_bytes   integer,
  created_at   timestamptz not null default now(),
  constraint photos_owner_fmt   check (owner_roll ~ '^ACE081(BCT|BEI|BCE|BEL)[0-9]{3}$'),
  constraint photos_subject_fmt check (subject_roll is null or subject_roll ~ '^ACE081(BCT|BEI|BCE|BEL)[0-9]{3}$'),
  constraint photos_title_len   check (char_length(btrim(title)) between 1 and 120),
  constraint photos_cap_len     check (char_length(caption) <= 300),
  constraint photos_vis_chk     check (visibility in ('public', 'batch')),
  constraint photos_year_chk    check (year in ('2081', '2082', '2083', '2084', '2085'))
);
alter table public.photos alter column visibility set default 'batch';
alter table public.photos drop constraint if exists photos_size_chk;
alter table public.photos add constraint photos_size_chk
  check (size_bytes is null or (size_bytes > 0 and size_bytes <= 5242880));
create index if not exists photos_created_idx on public.photos (created_at desc);
create index if not exists photos_album_idx   on public.photos (album_id);
create index if not exists photos_subject_idx on public.photos (subject_roll);
create index if not exists photos_path_idx    on public.photos (storage_path);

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

create table if not exists public.journey_photos (
  milestone_id text primary key check (milestone_id in ('2081', '2082', '2083', '2084', '2085')),
  photo_id     uuid not null references public.photos (id) on delete cascade,
  updated_at   timestamptz not null default now()
);
create index if not exists journey_photos_photo_idx on public.journey_photos (photo_id);

-- 5) HTTPS-only links and project-owned photo URLs -----------------------
alter table public.student_profiles drop constraint if exists links_https;
alter table public.student_profiles add constraint links_https check (
  linkedin = '' or linkedin ~* '^https://') not valid;
alter table public.wall_posts drop constraint if exists photo_https;
create or replace function public.supabase_project_host()
returns text language sql immutable as $$
  select 'nkwtzqzgsnmufcxdysjr.supabase.co';
$$;

create or replace function public.is_batch_photo_url(photo_url text, roll text)
returns boolean language sql immutable as $$
  select photo_url is null
      or btrim(photo_url) = ''
      or (
        roll ~ '^ACE081(BCT|BEI|BCE|BEL)[0-9]{3}$'
        and public.supabase_project_host() ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$'
        and photo_url ~ (
          '^https://'
          || replace(public.supabase_project_host(), '.', '\.')
          || '/storage/v1/object/(public|sign)/batch-photos/'
          || roll
          || '/[A-Za-z0-9_-][A-Za-z0-9_.-]*(/[A-Za-z0-9_-][A-Za-z0-9_.-]*)*([?#][^[:space:]]*)?$'
        )
      );
$$;
alter table public.student_profiles drop constraint if exists profile_avatar_batch_url_chk;
alter table public.student_profiles add constraint profile_avatar_batch_url_chk
  check (public.is_batch_photo_url(avatar_url, roll)) not valid;
alter table public.wall_posts drop constraint if exists wall_photo_batch_url_chk;
alter table public.wall_posts add constraint wall_photo_batch_url_chk
  check (public.is_batch_photo_url(photo_url, author_roll)) not valid;
alter table public.photos drop constraint if exists url_https;
alter table public.photos add constraint url_https check (url ~* '^https://') not valid;

-- 6) Server-controlled timestamps and ownership --------------------------
create or replace function public.protect_row()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
  else
    new.created_at := old.created_at;
    new.user_id := old.user_id;          -- an admin edit never takes ownership
    if tg_table_name = 'photos' then
      new.owner_roll := old.owner_roll;
    else
      new.author_roll := old.author_roll;
    end if;
  end if;
  if tg_table_name = 'notes' then
    new.updated_at := now();
  end if;
  return new;
end; $$;

create or replace function public.protect_profile()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.roll = public.my_roll() then
    new.user_id := auth.uid();           -- the student owns their own profile
  elsif tg_op = 'UPDATE' then
    new.user_id := old.user_id;
  end if;
  return new;
end; $$;

drop trigger if exists stamp_created on public.wall_posts;
drop trigger if exists stamp_created on public.photos;
drop trigger if exists stamp_created on public.notes;
drop trigger if exists protect_row on public.wall_posts;
create trigger protect_row before insert or update on public.wall_posts
  for each row execute function public.protect_row();
drop trigger if exists protect_row on public.photos;
create trigger protect_row before insert or update on public.photos
  for each row execute function public.protect_row();
drop trigger if exists protect_row on public.notes;
create trigger protect_row before insert or update on public.notes
  for each row execute function public.protect_row();
drop trigger if exists protect_profile on public.student_profiles;
create trigger protect_profile before insert or update on public.student_profiles
  for each row execute function public.protect_profile();

create or replace function public.protect_journey_photo()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_vis text;
  v_year text;
begin
  select visibility, year into v_vis, v_year
    from public.photos
   where id = new.photo_id;
  if v_vis is null then
    raise exception 'Selected photo does not exist.';
  end if;
  if v_vis <> 'public' then
    raise exception 'Only Public photos can be selected for Journey milestones.';
  end if;
  if v_year <> new.milestone_id then
    raise exception 'Selected photo year (%) must match milestone year (%).', v_year, new.milestone_id;
  end if;
  new.updated_at := now();
  return new;
end; $$;

drop trigger if exists protect_journey_photo on public.journey_photos;
create trigger protect_journey_photo before insert or update on public.journey_photos
  for each row execute function public.protect_journey_photo();

-- 7) Daily limits (append-only log so deletes never reset daily quotas) --
create table if not exists public.daily_usage_log (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references auth.users (id) on delete cascade,
  roll       text,
  action     text not null check (action in ('wall_post', 'photo', 'storage_upload', 'note', 'reaction')),
  ref_id     text,
  created_at timestamptz not null default now()
);
alter table public.daily_usage_log
  drop constraint if exists daily_usage_log_action_check;
alter table public.daily_usage_log
  add constraint daily_usage_log_action_check
  check (action in ('wall_post', 'photo', 'storage_upload', 'note', 'reaction'));

create index if not exists daily_usage_log_user_action_idx
  on public.daily_usage_log (user_id, action, created_at desc);
create index if not exists daily_usage_log_roll_action_idx
  on public.daily_usage_log (roll, action, created_at desc);
create unique index if not exists daily_usage_log_backfill_uidx
  on public.daily_usage_log (action, ref_id)
  where ref_id is not null;

alter table public.daily_usage_log enable row level security;
revoke all on public.daily_usage_log from anon, authenticated;

create or replace function public.limit_posts()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.daily_usage_log
        where user_id = new.user_id
          and action = 'wall_post'
          and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Daily post limit reached (20). Please try again tomorrow.';
  end if;

  new.id := coalesce(new.id, gen_random_uuid());
  insert into public.daily_usage_log (user_id, roll, action, ref_id)
  values (new.user_id, new.author_roll, 'wall_post', new.id::text)
  on conflict (action, ref_id) where ref_id is not null do nothing;
  return new;
end;
$$;
drop trigger if exists wall_posts_limit on public.wall_posts;
create trigger wall_posts_limit before insert on public.wall_posts
  for each row execute function public.limit_posts();

create or replace function public.limit_photos()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.daily_usage_log
        where user_id = new.user_id
          and action = 'photo'
          and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Daily photo upload limit reached (30). Please try again tomorrow.';
  end if;

  new.id := coalesce(new.id, gen_random_uuid());
  insert into public.daily_usage_log (user_id, roll, action, ref_id)
  values (new.user_id, new.owner_roll, 'photo', new.id::text)
  on conflict (action, ref_id) where ref_id is not null do nothing;
  return new;
end;
$$;
drop trigger if exists photos_daily_limit on public.photos;
create trigger photos_daily_limit before insert on public.photos
  for each row execute function public.limit_photos();

create or replace function public.limit_notes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text || ':note', 0));
  if (select count(*) from public.daily_usage_log
        where user_id = new.user_id
          and action = 'note'
          and created_at > now() - interval '1 day') >= 50 then
    raise exception 'Daily note limit reached (50). Try again tomorrow.';
  end if;

  insert into public.daily_usage_log (user_id, roll, action, ref_id)
  values (new.user_id, new.author_roll, 'note', new.id::text)
  on conflict (action, ref_id) where ref_id is not null do nothing;
  return new;
end;
$$;
drop trigger if exists notes_daily_limit on public.notes;
create trigger notes_daily_limit after insert on public.notes
  for each row execute function public.limit_notes();

create or replace function public.limit_reactions()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text || ':reaction', 0));
  if (select count(*) from public.daily_usage_log
        where user_id = new.user_id
          and action = 'reaction'
          and created_at > now() - interval '1 day') >= 200 then
    raise exception 'Daily reaction limit reached (200). Try again tomorrow.';
  end if;

  insert into public.daily_usage_log (user_id, roll, action, ref_id)
  values (new.user_id, public.my_roll(), 'reaction', new.id::text)
  on conflict (action, ref_id) where ref_id is not null do nothing;
  return new;
end;
$$;
drop trigger if exists reactions_daily_limit on public.reactions;
create trigger reactions_daily_limit after insert on public.reactions
  for each row execute function public.limit_reactions();

-- 8) Row level security --------------------------------------------------
alter table public.student_profiles enable row level security;
alter table public.wall_posts       enable row level security;
alter table public.photos           enable row level security;
alter table public.notes            enable row level security;
alter table public.reactions        enable row level security;
alter table public.journey_photos   enable row level security;

-- Profiles
drop policy if exists "anyone read profiles" on public.student_profiles;
drop policy if exists "owner upsert profile" on public.student_profiles;
drop policy if exists "owner update profile" on public.student_profiles;
drop policy if exists "admins manage profiles" on public.student_profiles;
create policy "anyone read profiles" on public.student_profiles
  for select to anon, authenticated using (true);
create policy "owner upsert profile" on public.student_profiles
  for insert to authenticated
  with check (roll = public.my_roll() and user_id = auth.uid());
create policy "owner update profile" on public.student_profiles
  for update to authenticated
  using (roll = public.my_roll())
  with check (roll = public.my_roll() and user_id = auth.uid());
create policy "admins manage profiles" on public.student_profiles
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Wall
drop policy if exists "members read"         on public.wall_posts;
drop policy if exists "anyone read"          on public.wall_posts;
drop policy if exists "read public or batch" on public.wall_posts;
drop policy if exists "members post"         on public.wall_posts;
drop policy if exists "authors delete own"   on public.wall_posts;
drop policy if exists "admins delete any"    on public.wall_posts;
drop policy if exists "admins update any"    on public.wall_posts;
create policy "read public or batch" on public.wall_posts
  for select to anon, authenticated
  using (visibility = 'public' or public.my_roll() is not null);
create policy "members post" on public.wall_posts
  for insert to authenticated
  with check (user_id = auth.uid() and author_roll = public.my_roll());
create policy "authors delete own" on public.wall_posts
  for delete to authenticated using (user_id = auth.uid());
create policy "admins delete any" on public.wall_posts
  for delete to authenticated using (public.is_admin());
create policy "admins update any" on public.wall_posts
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Photos
drop policy if exists "read public or batch photos" on public.photos;
drop policy if exists "members upload photo meta"   on public.photos;
drop policy if exists "owners update photo meta"    on public.photos;
drop policy if exists "owners delete photo meta"    on public.photos;
drop policy if exists "admins delete photo meta"    on public.photos;
drop policy if exists "admins update photo meta"    on public.photos;
create policy "read public or batch photos" on public.photos
  for select to anon, authenticated
  using (visibility = 'public' or public.my_roll() is not null);
create policy "members upload photo meta" on public.photos
  for insert to authenticated
  with check (user_id = auth.uid() and owner_roll = public.my_roll()
              and storage_path like (public.my_roll() || '/%'));
create policy "owners update photo meta" on public.photos
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and owner_roll = public.my_roll()
              and storage_path like (public.my_roll() || '/%'));
create policy "owners delete photo meta" on public.photos
  for delete to authenticated using (user_id = auth.uid());
create policy "admins delete photo meta" on public.photos
  for delete to authenticated using (public.is_admin());
create policy "admins update photo meta" on public.photos
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Notes (admin can moderate shared notes, never other people's private ones)
drop policy if exists "read notes by visibility" on public.notes;
drop policy if exists "members create notes"     on public.notes;
drop policy if exists "authors update own notes" on public.notes;
drop policy if exists "authors delete own notes" on public.notes;
drop policy if exists "admins delete any note"   on public.notes;
drop policy if exists "admins update shared notes" on public.notes;
create policy "read notes by visibility" on public.notes
  for select to anon, authenticated
  using (visibility = 'public'
         or (visibility = 'batch' and public.my_roll() is not null)
         or user_id = auth.uid());
create policy "members create notes" on public.notes
  for insert to authenticated
  with check (user_id = auth.uid() and author_roll = public.my_roll());
create policy "authors update own notes" on public.notes
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and author_roll = public.my_roll());
create policy "authors delete own notes" on public.notes
  for delete to authenticated using (user_id = auth.uid());
create policy "admins delete any note" on public.notes
  for delete to authenticated using (public.is_admin() and visibility <> 'private');
create policy "admins update shared notes" on public.notes
  for update to authenticated
  using (public.is_admin() and visibility <> 'private')
  with check (public.is_admin() and visibility <> 'private');

-- Reactions
drop policy if exists "anyone read hearts"       on public.reactions;
drop policy if exists "owners read bookmarks"    on public.reactions;
drop policy if exists "members toggle reactions" on public.reactions;
drop policy if exists "members remove reactions" on public.reactions;
drop policy if exists "admins remove reactions"  on public.reactions;
create policy "anyone read hearts" on public.reactions
  for select to anon, authenticated using (kind = 'heart' or user_id = auth.uid());
create policy "members toggle reactions" on public.reactions
  for insert to authenticated
  with check (public.my_roll() is not null and user_id = auth.uid());
create policy "members remove reactions" on public.reactions
  for delete to authenticated using (user_id = auth.uid());
create policy "admins remove reactions" on public.reactions
  for delete to authenticated using (public.is_admin() and kind = 'heart');

-- Journey milestone photos (anyone reads; only admins write)
drop policy if exists "anyone read journey photos"  on public.journey_photos;
drop policy if exists "admins manage journey photos" on public.journey_photos;
create policy "anyone read journey photos" on public.journey_photos
  for select to anon, authenticated using (true);
create policy "admins manage journey photos" on public.journey_photos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 9) Table privileges ----------------------------------------------------
revoke all on public.student_profiles, public.wall_posts, public.photos,
              public.notes, public.reactions, public.journey_photos from anon, authenticated;
grant select on public.student_profiles, public.wall_posts, public.photos,
                public.notes, public.reactions, public.journey_photos to anon;
grant select, insert, update, delete on public.student_profiles, public.wall_posts,
                public.photos, public.notes, public.journey_photos to authenticated;
grant select, insert, delete on public.reactions to authenticated;

-- 10) Storage: PRIVATE bucket, 5 MB, images only -------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('batch-photos', 'batch-photos', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Caps raw uploads too, using the append-only log so deletes never reset daily quotas
create or replace function public.log_storage_upload()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_roll text;
begin
  if new.bucket_id <> 'batch-photos' then
    return new;
  end if;

  v_roll := upper(nullif((storage.foldername(new.name))[1], ''));
  insert into public.daily_usage_log (user_id, roll, action, ref_id)
  values (null, v_roll, 'storage_upload', new.id::text)
  on conflict (action, ref_id) where ref_id is not null do nothing;
  return new;
end;
$$;

create or replace function public.uploads_today()
returns bigint language sql stable security definer set search_path = public as $$
  select count(*) from public.daily_usage_log
  where action = 'storage_upload'
    and roll = public.my_roll()
    and created_at > now() - interval '1 day';
$$;

do $$
begin
  drop trigger if exists log_batch_photo_upload on storage.objects;
  create trigger log_batch_photo_upload
    after insert on storage.objects
    for each row
    when (new.bucket_id = 'batch-photos')
    execute function public.log_storage_upload();

  drop policy if exists "public read batch photos"  on storage.objects;
  drop policy if exists "read photos by visibility" on storage.objects;
  drop policy if exists "members upload own folder" on storage.objects;
  drop policy if exists "members delete own folder" on storage.objects;
  drop policy if exists "admins delete any photo"   on storage.objects;
  drop policy if exists "admins manage any photo"   on storage.objects;

  create policy "read photos by visibility" on storage.objects
    for select to anon, authenticated
    using (bucket_id = 'batch-photos' and (
      public.my_roll() is not null
      or exists (select 1 from public.photos p
                 where p.storage_path = storage.objects.name
                   and p.visibility = 'public')));
  create policy "members upload own folder" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'batch-photos'
      and (storage.foldername(name))[1] = public.my_roll()
      and public.uploads_today() < 40);
  create policy "members delete own folder" on storage.objects
    for delete to authenticated
    using (bucket_id = 'batch-photos'
      and (storage.foldername(name))[1] = public.my_roll());
  create policy "admins manage any photo" on storage.objects
    for all to authenticated
    using (bucket_id = 'batch-photos' and public.is_admin())
    with check (bucket_id = 'batch-photos' and public.is_admin());
exception
  when insufficient_privilege then
    raise warning 'storage.objects policies NOT applied. Add them in Dashboard -> Storage -> Policies.';
end $$;

-- 11) Admin + API cache --------------------------------------------------
insert into public.admins (roll) values ('ACE081BEI004') on conflict do nothing;
notify pgrst, 'reload schema';