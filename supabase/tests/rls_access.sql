-- Verify anonymous and non-owner roles cannot read or modify a private note.
-- Run only after schema.sql and migrations are applied. Requires two valid
-- ACEM auth.users accounts. The fixture and all changes are rolled back.
begin;

do $$
declare
  owner_user record;
  other_user record;
  fixture_id uuid := gen_random_uuid();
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

  select id, email
    into other_user
    from auth.users
   where id <> owner_user.id
     and public.email_roll(email) is not null
   order by created_at, id
   limit 1;

  if other_user.id is null then
    raise exception 'RLS test requires two valid ACEM auth users.';
  end if;

  alter table public.notes disable trigger notes_daily_limit;
  insert into public.notes (id, user_id, author_roll, body, visibility)
  values (fixture_id, owner_user.id, owner_user.roll, 'RLS verification fixture', 'private');
  alter table public.notes enable trigger notes_daily_limit;

  perform set_config('test.rls_note_id', fixture_id::text, true);
  perform set_config('test.rls_other_id', other_user.id::text, true);
  perform set_config('test.rls_other_email', other_user.email, true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end;
$$;

set local role anon;
do $$
declare
  visible_rows integer;
begin
  select count(*) into visible_rows
    from public.notes
   where id = current_setting('test.rls_note_id')::uuid;
  if visible_rows <> 0 then
    raise exception 'RLS failure: anon can read a private note.';
  end if;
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
rollback;
