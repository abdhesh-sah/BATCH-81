-- Migration 004: admin-chosen public photos for Journey milestones.
-- Safe to re-run. Anyone can read; only is_admin() can insert, update, or delete.

create table if not exists public.journey_photos (
  milestone_id text primary key check (milestone_id in ('2081', '2082', '2083', '2084', '2085')),
  photo_id     uuid not null references public.photos (id) on delete cascade,
  updated_at   timestamptz not null default now()
);

create index if not exists journey_photos_photo_idx on public.journey_photos (photo_id);

create or replace function public.protect_journey_photo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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
end;
$$;

drop trigger if exists protect_journey_photo on public.journey_photos;
create trigger protect_journey_photo
  before insert or update on public.journey_photos
  for each row execute function public.protect_journey_photo();

alter table public.journey_photos enable row level security;

drop policy if exists "anyone read journey photos" on public.journey_photos;
drop policy if exists "admins manage journey photos" on public.journey_photos;
create policy "anyone read journey photos" on public.journey_photos
  for select to anon, authenticated using (true);
create policy "admins manage journey photos" on public.journey_photos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.journey_photos from anon, authenticated;
grant select on public.journey_photos to anon;
grant select, insert, update, delete on public.journey_photos to authenticated;

notify pgrst, 'reload schema';
