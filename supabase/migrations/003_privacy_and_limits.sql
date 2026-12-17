-- Keep newly-created wall posts and photo rows batch-only by default.
-- Existing rows are intentionally left unchanged.
alter table public.wall_posts
  alter column visibility set default 'batch';

alter table public.photos
  alter column visibility set default 'batch';
