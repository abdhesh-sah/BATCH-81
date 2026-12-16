-- =====================================================================
-- Migration 001: Append-only daily usage log + storage.objects upload trigger
-- Safe to re-run (idempotent). Does not weaken any existing RLS policy
-- or relax any HTTPS CHECK constraints.
-- =====================================================================

-- 1) Append-only usage log (API users cannot read, insert, update, or delete)
create table if not exists public.daily_usage_log (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references auth.users (id) on delete cascade,
  roll       text,
  action     text not null check (action in ('wall_post', 'photo', 'storage_upload')),
  ref_id     text,
  created_at timestamptz not null default now()
);

create index if not exists daily_usage_log_user_action_idx
  on public.daily_usage_log (user_id, action, created_at desc);

create index if not exists daily_usage_log_roll_action_idx
  on public.daily_usage_log (roll, action, created_at desc);

create unique index if not exists daily_usage_log_backfill_uidx
  on public.daily_usage_log (action, ref_id)
  where ref_id is not null;

alter table public.daily_usage_log enable row level security;
revoke all on public.daily_usage_log from anon, authenticated;

-- 2) Link any legacy trigger-logged rows (ref_id is null) 1-to-1, then backfill missing rows
with unlogged_posts as (
  select w.id::text as ref_id, w.user_id, w.created_at,
         row_number() over (partition by w.user_id, w.created_at order by w.id) as rn
  from public.wall_posts w
  where w.created_at > now() - interval '1 day'
    and not exists (
      select 1 from public.daily_usage_log l
      where l.action = 'wall_post' and l.ref_id = w.id::text
    )
),
unlinked_logs as (
  select l.id as log_id, l.user_id, l.created_at,
         row_number() over (partition by l.user_id, l.created_at order by l.id) as rn
  from public.daily_usage_log l
  where l.action = 'wall_post'
    and l.ref_id is null
    and l.created_at > now() - interval '1 day'
)
update public.daily_usage_log l
set ref_id = p.ref_id
from unlogged_posts p
join unlinked_logs ul
  on ul.user_id = p.user_id
 and ul.created_at = p.created_at
 and ul.rn = p.rn
where l.id = ul.log_id;

with unlogged_photos as (
  select p.id::text as ref_id, p.user_id, p.created_at,
         row_number() over (partition by p.user_id, p.created_at order by p.id) as rn
  from public.photos p
  where p.created_at > now() - interval '1 day'
    and not exists (
      select 1 from public.daily_usage_log l
      where l.action = 'photo' and l.ref_id = p.id::text
    )
),
unlinked_logs as (
  select l.id as log_id, l.user_id, l.created_at,
         row_number() over (partition by l.user_id, l.created_at order by l.id) as rn
  from public.daily_usage_log l
  where l.action = 'photo'
    and l.ref_id is null
    and l.created_at > now() - interval '1 day'
)
update public.daily_usage_log l
set ref_id = p.ref_id
from unlogged_photos p
join unlinked_logs ul
  on ul.user_id = p.user_id
 and ul.created_at = p.created_at
 and ul.rn = p.rn
where l.id = ul.log_id;

with unlogged_uploads as (
  select o.id::text as ref_id,
         upper(nullif((storage.foldername(o.name))[1], '')) as roll,
         o.created_at,
         row_number() over (
           partition by upper(nullif((storage.foldername(o.name))[1], '')), o.created_at
           order by o.id
         ) as rn
  from storage.objects o
  where o.bucket_id = 'batch-photos'
    and o.created_at > now() - interval '1 day'
    and not exists (
      select 1 from public.daily_usage_log l
      where l.action = 'storage_upload' and l.ref_id = o.id::text
    )
),
unlinked_logs as (
  select l.id as log_id, l.roll, l.created_at,
         row_number() over (partition by l.roll, l.created_at order by l.id) as rn
  from public.daily_usage_log l
  where l.action = 'storage_upload'
    and l.ref_id is null
    and l.created_at > now() - interval '1 day'
)
update public.daily_usage_log l
set ref_id = u.ref_id
from unlogged_uploads u
join unlinked_logs ul
  on ul.roll is not distinct from u.roll
 and ul.created_at = u.created_at
 and ul.rn = u.rn
where l.id = ul.log_id;

insert into public.daily_usage_log (user_id, roll, action, ref_id, created_at)
select user_id, author_roll, 'wall_post', id::text, created_at
from public.wall_posts
where created_at > now() - interval '1 day'
on conflict (action, ref_id) where ref_id is not null do nothing;

insert into public.daily_usage_log (user_id, roll, action, ref_id, created_at)
select user_id, owner_roll, 'photo', id::text, created_at
from public.photos
where created_at > now() - interval '1 day'
on conflict (action, ref_id) where ref_id is not null do nothing;

insert into public.daily_usage_log (user_id, roll, action, ref_id, created_at)
select null, upper(nullif((storage.foldername(name))[1], '')), 'storage_upload', id::text, created_at
from storage.objects
where bucket_id = 'batch-photos'
  and created_at > now() - interval '1 day'
on conflict (action, ref_id) where ref_id is not null do nothing;

-- 3) SECURITY DEFINER daily limit triggers for wall_posts (20/day) and photos (30/day)
create or replace function public.limit_posts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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
create trigger wall_posts_limit
  before insert on public.wall_posts
  for each row execute function public.limit_posts();

create or replace function public.limit_photos()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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
create trigger photos_daily_limit
  before insert on public.photos
  for each row execute function public.limit_photos();

-- 4) Raw storage upload logging trigger on storage.objects (roll from path, not auth.uid())
create or replace function public.log_storage_upload()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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

drop trigger if exists log_batch_photo_upload on storage.objects;
create trigger log_batch_photo_upload
  after insert on storage.objects
  for each row
  when (new.bucket_id = 'batch-photos')
  execute function public.log_storage_upload();

-- Count raw storage uploads from the append-only log (limit stays 40 in RLS policy)
create or replace function public.uploads_today()
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select count(*) from public.daily_usage_log
  where action = 'storage_upload'
    and roll = public.my_roll()
    and created_at > now() - interval '1 day';
$$;

notify pgrst, 'reload schema';
