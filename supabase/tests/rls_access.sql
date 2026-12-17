-- Verify anonymous and non-owner roles cannot read or modify a private note,
-- and anonymous and non-admin users cannot write journey_photos mappings.
-- Run only after schema.sql and migrations are applied. Requires two valid
-- ACEM auth.users accounts. The fixture and all changes are rolled back.
begin;

do $$
declare
  owner_user record;
  other_user record;
  non_admin_user record;
  fixture_id uuid := gen_random_uuid();
  fixture_photo_id uuid := gen_random_uuid();
  fixture_photo_id_2 uuid := gen_random_uuid();
begin
  select id, email, public.email_roll(email) as roll
    into owner_user
    from auth.users
   where public.email_roll(email) is not null
   order by created_at, id
   limit 1;

  if owner_user.id is null then
    raise exception 'RLS test requires a valid ACEM auth user.';
  end if;

  select id, email, public.email_roll(email) as roll
    into other_user
    from auth.users
   where id <> owner_user.id
     and public.email_roll(email) is not null
   order by created_at, id
   limit 1;

  if other_user.id is null then
    raise exception 'RLS test requires two valid ACEM auth users.';
  end if;

  select id, email, public.email_roll(email) as roll
    into non_admin_user
    from auth.users
   where public.email_roll(email) is not null
     and not exists (
       select 1 from public.admins a where a.roll = public.email_roll(email)
     )
   order by created_at, id
   limit 1;

  if non_admin_user.id is null then
    non_admin_user := other_user;
    delete from public.admins where roll = non_admin_user.roll;
  end if;

  alter table public.notes disable trigger notes_daily_limit;
  insert into public.notes (id, user_id, author_roll, body, visibility)
  values (fixture_id, owner_user.id, owner_user.roll, 'RLS verification fixture', 'private');
  alter table public.notes enable trigger notes_daily_limit;

  alter table public.photos disable trigger photos_daily_limit;
  insert into public.photos (id, user_id, owner_roll, storage_path, url, album_id, tag, year, dept, title, visibility)
  values
    (
      fixture_photo_id,
      owner_user.id,
      owner_user.roll,
      owner_user.roll || '/rls-test-2081.jpg',
      'https://example.invalid/rls-test-2081.jpg',
      'courtyard-hangout',
      'Campus',
      '2081',
      'BEI',
      'RLS test journey photo 2081',
      'public'
    ),
    (
      fixture_photo_id_2,
      owner_user.id,
      owner_user.roll,
      owner_user.roll || '/rls-test-2082.jpg',
      'https://example.invalid/rls-test-2082.jpg',
      'microcontroller-viva',
      'Lab',
      '2082',
      'BEI',
      'RLS test journey photo 2082',
      'public'
    );
  alter table public.photos enable trigger photos_daily_limit;

  insert into public.journey_photos (milestone_id, photo_id)
  values ('2081', fixture_photo_id)
  on conflict (milestone_id) do update set photo_id = excluded.photo_id;

  perform set_config('test.rls_note_id', fixture_id::text, true);
  perform set_config('test.rls_photo_id', fixture_photo_id::text, true);
  perform set_config('test.rls_photo_id_2', fixture_photo_id_2::text, true);
  perform set_config('test.rls_other_id', other_user.id::text, true);
  perform set_config('test.rls_other_email', other_user.email, true);
  perform set_config('test.rls_non_admin_id', non_admin_user.id::text, true);
  perform set_config('test.rls_non_admin_email', non_admin_user.email, true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end;
$$;

set local role anon;
do $$
declare
  visible_rows integer;
  affected_rows integer;
  photo_id_1 uuid := current_setting('test.rls_photo_id')::uuid;
  photo_id_2 uuid := current_setting('test.rls_photo_id_2')::uuid;
begin
  select count(*) into visible_rows
    from public.notes
   where id = current_setting('test.rls_note_id')::uuid;
  if visible_rows <> 0 then
    raise exception 'RLS failure: anon can read a private note.';
  end if;

  select count(*) into visible_rows
    from public.journey_photos
   where milestone_id = '2081';
  if visible_rows <> 1 then
    raise exception 'RLS failure: anon cannot read journey_photos.';
  end if;

  begin
    insert into public.journey_photos (milestone_id, photo_id)
    values ('2082', photo_id_2);
    raise exception 'RLS failure: anon can insert journey_photos.';
  exception
    when insufficient_privilege then null;
  end;

  begin
    update public.journey_photos set photo_id = photo_id_1 where milestone_id = '2081';
    get diagnostics affected_rows = row_count;
    if affected_rows <> 0 then
      raise exception 'RLS failure: anon can update journey_photos.';
    end if;
  exception
    when insufficient_privilege then null;
  end;

  begin
    delete from public.journey_photos where milestone_id = '2081';
    get diagnostics affected_rows = row_count;
    if affected_rows <> 0 then
      raise exception 'RLS failure: anon can delete journey_photos.';
    end if;
  exception
    when insufficient_privilege then null;
  end;
end;
$$;
reset role;

select set_config('request.jwt.claim.sub', current_setting('test.rls_other_id'), true);
select set_config(
  'request.jwt.claims',
  json_build_object(
    'sub', current_setting('test.rls_other_id'),
    'email', current_setting('test.rls_other_email'),
    'role', 'authenticated'
  )::text,
  true
);
set local role authenticated;
do $$
declare
  fixture_id uuid := current_setting('test.rls_note_id')::uuid;
  visible_rows integer;
  affected_rows integer;
begin
  select count(*) into visible_rows
    from public.notes
   where id = fixture_id;
  if visible_rows <> 0 then
    raise exception 'RLS failure: a non-owner can read a private note.';
  end if;

  update public.notes set title = 'unauthorized update' where id = fixture_id;
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'RLS failure: a non-owner can update a private note.';
  end if;

  delete from public.notes where id = fixture_id;
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'RLS failure: a non-owner can delete a private note.';
  end if;
end;
$$;

reset role;

select set_config('request.jwt.claim.sub', current_setting('test.rls_non_admin_id'), true);
select set_config(
  'request.jwt.claims',
  json_build_object(
    'sub', current_setting('test.rls_non_admin_id'),
    'email', current_setting('test.rls_non_admin_email'),
    'role', 'authenticated'
  )::text,
  true
);
set local role authenticated;
do $$
declare
  affected_rows integer;
  photo_id_1 uuid := current_setting('test.rls_photo_id')::uuid;
  photo_id_2 uuid := current_setting('test.rls_photo_id_2')::uuid;
begin
  begin
    insert into public.journey_photos (milestone_id, photo_id)
    values ('2082', photo_id_2);
    raise exception 'RLS failure: non-admin user can insert journey_photos.';
  exception
    when insufficient_privilege then null;
  end;

  update public.journey_photos set photo_id = photo_id_1 where milestone_id = '2081';
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'RLS failure: non-admin user can update journey_photos.';
  end if;

  delete from public.journey_photos where milestone_id = '2081';
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'RLS failure: non-admin user can delete journey_photos.';
  end if;
end;
$$;

reset role;
rollback;
