-- Vocab SRS cloud sync: one table of records, private to each user.
-- Run once, in the Supabase SQL editor (see supabase/README.md).

create table public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null
    check (kind in ('card', 'reviewLog', 'customDeck', 'wordEdit', 'ignoredWord', 'settings', 'reset')),
  key text not null check (char_length(key) between 1 and 200),
  data jsonb not null default '{}'::jsonb check (octet_length(data::text) <= 524288),
  -- When the device wrote it (ms). Last writer wins by this.
  client_updated_at bigint not null,
  -- When the server received it. Only for "what changed since I last asked".
  updated_at timestamptz not null default clock_timestamp(),
  deleted boolean not null default false,
  primary key (user_id, kind, key)
);

create index records_user_updated on public.records (user_id, updated_at);

-- Triggers for one event run in name order: owner, then stale check, then time.

-- A row belongs to whoever writes it, whatever the request says.
create function public.records_set_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.user_id := auth.uid();
  return new;
end;
$$;

create trigger records_1_owner before insert on public.records
  for each row execute function public.records_set_owner();

-- A device that was offline must not undo a newer change.
create function public.records_skip_stale() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.client_updated_at < old.client_updated_at then
    return null;
  end if;
  return new;
end;
$$;

create trigger records_2_skip_stale before update on public.records
  for each row execute function public.records_skip_stale();

-- The pull cursor. Writes of one user are taken in turn and each gets a later
-- time than the one before, so no row can appear behind a cursor already read.
create function public.records_stamp() returns trigger
language plpgsql set search_path = '' as $$
declare
  latest timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  select max(r.updated_at) into latest from public.records r where r.user_id = new.user_id;
  new.updated_at := greatest(clock_timestamp(), latest + interval '1 microsecond');
  return new;
end;
$$;

create trigger records_3_stamp before insert or update on public.records
  for each row execute function public.records_stamp();

-- Row Level Security: the only thing that keeps users apart.
alter table public.records enable row level security;

create policy "read own records" on public.records
  for select to authenticated using (user_id = (select auth.uid()));
create policy "insert own records" on public.records
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "update own records" on public.records
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own records" on public.records
  for delete to authenticated using (user_id = (select auth.uid()));

-- New tables are not exposed to the API unless granted. Signed-out visitors get nothing.
revoke all on public.records from anon, authenticated;
grant select, insert, update, delete on public.records to authenticated;
