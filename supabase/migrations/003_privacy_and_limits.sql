-- Migration 003: privacy defaults, photo URL validation, and action limits.
-- Safe to re-run. Existing rows are never rewritten; NOT VALID checks guard new writes.
-- Keep newly-created wall posts and photo rows batch-only by default.
alter table public.wall_posts
  alter column visibility set default 'batch';

alter table public.photos
  alter column visibility set default 'batch';

create or replace function public.supabase_project_host()
returns text
language sql
immutable
as $$
  select 'nkwtzqzgsnmufcxdysjr.supabase.co';
$$;

create or replace function public.is_batch_photo_url(photo_url text, roll text)
returns boolean
language sql
immutable
as $$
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

alter table public.daily_usage_log
  drop constraint if exists daily_usage_log_action_check;
alter table public.daily_usage_log
  add constraint daily_usage_log_action_check
  check (action in ('wall_post', 'photo', 'storage_upload', 'note', 'reaction')) not valid;

create or replace function public.limit_notes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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
create trigger notes_daily_limit
  after insert on public.notes
  for each row execute function public.limit_notes();

create or replace function public.limit_reactions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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
create trigger reactions_daily_limit
  after insert on public.reactions
  for each row execute function public.limit_reactions();

notify pgrst, 'reload schema';
