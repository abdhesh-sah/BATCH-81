-- =====================================================================
-- Migration 005: Dedicated projects jsonb array on public.student_profiles
-- Safe to re-run (idempotent).
-- =====================================================================

alter table public.student_profiles
  add column if not exists projects jsonb not null default '[]'::jsonb;

alter table public.student_profiles
  drop constraint if exists student_profiles_projects_is_array;
alter table public.student_profiles
  add constraint student_profiles_projects_is_array
  check (jsonb_typeof(projects) = 'array' and jsonb_array_length(projects) <= 12) not valid;

notify pgrst, 'reload schema';
