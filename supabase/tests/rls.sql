-- Proves that one user cannot read or write another's rows. Paste the whole file
-- into the Supabase SQL editor and run it, after the migration. It works inside
-- a transaction that is rolled back, so it leaves nothing behind. Success is no
-- error; a failed check stops with "FAILED: ...".

begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'rls-a@example.invalid'),
  ('00000000-0000-0000-0000-00000000000b', 'rls-b@example.invalid');

-- User A writes two rows, one of them claiming to be B's.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

insert into public.records (kind, key, data, client_updated_at)
  values ('ignoredWord', 'a-word', '{"owner":"a"}', 100);
insert into public.records (user_id, kind, key, data, client_updated_at)
  values ('00000000-0000-0000-0000-00000000000b', 'ignoredWord', 'claimed', '{"owner":"a"}', 100);

do $$
begin
  if (select count(*) from public.records) <> 2 then
    raise exception 'FAILED: A should see both rows it wrote';
  end if;
  if exists (select 1 from public.records where user_id <> auth.uid()) then
    raise exception 'FAILED: A wrote a row for someone else';
  end if;
  if (select count(distinct updated_at) from public.records) <> 2 then
    raise exception 'FAILED: server times should differ';
  end if;
end $$;

-- An older write is ignored, a newer one is taken.
insert into public.records (kind, key, data, client_updated_at)
  values ('ignoredWord', 'a-word', '{"owner":"a","v":"old"}', 99)
  on conflict (user_id, kind, key)
  do update set data = excluded.data, client_updated_at = excluded.client_updated_at;

do $$
begin
  if (select client_updated_at from public.records where key = 'a-word') <> 100 then
    raise exception 'FAILED: an older write replaced a newer one';
  end if;
end $$;

-- A cannot hand a row over to B.
do $$
begin
  update public.records set user_id = '00000000-0000-0000-0000-00000000000b' where key = 'a-word';
  raise exception 'FAILED: A gave a row to B';
exception when insufficient_privilege then null;
end $$;

-- Unknown kinds and oversized data are refused.
do $$
begin
  insert into public.records (kind, key, client_updated_at) values ('secret', 'x', 1);
  raise exception 'FAILED: an unknown kind was accepted';
exception when check_violation then null;
end $$;

do $$
begin
  insert into public.records (kind, key, data, client_updated_at)
    values ('wordEdit', 'big', jsonb_build_object('thai', repeat('x', 600000)), 1);
  raise exception 'FAILED: oversized data was accepted';
exception when check_violation then null;
end $$;

-- User B sees, changes and deletes nothing of A's.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';

do $$
declare
  touched integer;
begin
  if exists (select 1 from public.records) then
    raise exception 'FAILED: B can read rows of A';
  end if;
  update public.records set data = '{"owner":"b"}', client_updated_at = 999;
  get diagnostics touched = row_count;
  if touched <> 0 then
    raise exception 'FAILED: B updated rows of A';
  end if;
  delete from public.records;
  get diagnostics touched = row_count;
  if touched <> 0 then
    raise exception 'FAILED: B deleted rows of A';
  end if;
end $$;

-- The same key, written by B (even in A's name), becomes B's own row.
insert into public.records (user_id, kind, key, data, client_updated_at)
  values ('00000000-0000-0000-0000-00000000000a', 'ignoredWord', 'a-word', '{"owner":"b"}', 999)
  on conflict (user_id, kind, key)
  do update set data = excluded.data, client_updated_at = excluded.client_updated_at;

do $$
begin
  if (select count(*) from public.records) <> 1 then
    raise exception 'FAILED: B should see only its own row';
  end if;
end $$;

-- A's rows are as A left them.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

do $$
begin
  if (select count(*) from public.records) <> 2
     or exists (select 1 from public.records where data ->> 'owner' <> 'a') then
    raise exception 'FAILED: rows of A were changed';
  end if;
end $$;

-- A signed-out visitor has no access at all.
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

do $$
begin
  perform 1 from public.records;
  raise exception 'FAILED: a signed-out visitor can read the table';
exception when insufficient_privilege then null;
end $$;

do $$
begin
  insert into public.records (kind, key, client_updated_at) values ('card', 'x', 1);
  raise exception 'FAILED: a signed-out visitor can write';
exception when insufficient_privilege then null;
end $$;

rollback;
