-- Keep newly-created wall posts and photo rows batch-only by default.
-- Existing rows are intentionally left unchanged.
alter table public.wall_posts
  alter column visibility set default 'batch';

alter table public.photos
  alter column visibility set default 'batch';

create or replace function public.is_batch_photo_url(photo_url text, roll text)
returns boolean
language sql
immutable
as $$
  select photo_url is null
      or btrim(photo_url) = ''
      or (
        roll ~ '^ACE081(BCT|BEI|BCE|BEL)[0-9]{3}$'
        and photo_url ~ (
          '^https://nkwtzqzgsnmufcxdysjr\.supabase\.co/storage/v1/object/(public|sign)/batch-photos/'
          || roll
          || '/[A-Za-z0-9_-][A-Za-z0-9_.-]*(/[A-Za-z0-9_-][A-Za-z0-9_.-]*)*([?#][^[:space:]]*)?$'
        )
      );
$$;

alter table public.wall_posts
  drop constraint if exists photo_https;
alter table public.wall_posts
  drop constraint if exists wall_photo_batch_url_chk;
alter table public.wall_posts
  add constraint wall_photo_batch_url_chk
  check (public.is_batch_photo_url(photo_url, author_roll)) not valid;

alter table public.student_profiles
  drop constraint if exists links_https;
alter table public.student_profiles
  add constraint links_https
  check (linkedin = '' or linkedin ~* '^https://') not valid;
alter table public.student_profiles
  drop constraint if exists profile_avatar_batch_url_chk;
alter table public.student_profiles
  add constraint profile_avatar_batch_url_chk
  check (public.is_batch_photo_url(avatar_url, roll)) not valid;
