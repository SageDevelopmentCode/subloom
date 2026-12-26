-- School sign-up: who someone is, their school, the papers they send, and who may change what.
--
-- Everything an owner types is theirs to edit until they send the school for review. After that only
-- the team (the dashboard or a secret key) can move it on, and the owner can only take it back.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Tables ---------------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text check (role in ('school', 'sub')),
  full_name text check (char_length(full_name) between 1 and 120),
  phone text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  terms_accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique default auth.uid() references public.profiles (id) on delete cascade,

  name text check (char_length(name) between 1 and 160),
  address text check (char_length(address) between 1 and 300),
  kid_count text check (kid_count in ('1-10', '11-20', '21-40', '41+')),
  age_min smallint check (age_min between 2 and 18),
  age_max smallint check (age_max between 2 and 18),
  teaching_styles text[] not null default '{}' check (
    teaching_styles <@ array['projects', 'montessori', 'classical', 'faith', 'nature', 'other']
  ),

  proof_type text check (proof_type in ('registration', 'listing', 'lease')),
  proof_by_video boolean not null default false,

  owner_role text check (owner_role in ('owner', 'director', 'lead_teacher')),
  id_by_video boolean not null default false,
  -- False for a passport, which has only one side to photograph.
  id_has_back boolean not null default true,
  id_photo_consent_at timestamptz,

  state text check (state ~ '^[A-Z]{2}$'),
  accreditation text check (accreditation in ('yes', 'no', 'unsure')),
  hiring_terms_accepted_at timestamptz,

  status text not null default 'draft' check (
    status in ('draft', 'in_review', 'waitlist', 'needs_more', 'approved', 'declined')
  ),
  status_note text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint schools_ages_in_order check (age_min <= age_max)
);

comment on column public.schools.status_note is 'What the team tells the owner about a needs_more or declined result.';

create table public.school_documents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  kind text not null check (kind in ('proof', 'id_front', 'id_back', 'selfie')),
  -- Cleared when the file is deleted. The kind and date are what we promise to keep.
  path text unique,
  file_name text check (char_length(file_name) <= 200),
  content_type text check (content_type in ('image/jpeg', 'image/png', 'application/pdf')),
  size_bytes integer check (size_bytes > 0),
  uploaded_at timestamptz not null default now(),
  delete_after timestamptz,
  unique (school_id, kind)
);

create index school_documents_delete_after_idx on public.school_documents (delete_after)
  where path is not null;

create table public.school_helpers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  created_at timestamptz not null default now(),
  unique (school_id, email)
);

-- Triggers -------------------------------------------------------------------------------------

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger touch_updated_at before update on public.profiles
  for each row execute function private.touch_updated_at();
create trigger touch_updated_at before update on public.schools
  for each row execute function private.touch_updated_at();

-- Every account gets a profile. Runs as the definer because the auth service does the insert.
create function private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
revoke execute on function private.create_profile() from public, anon, authenticated;

create trigger create_profile after insert on auth.users
  for each row execute function private.create_profile();

insert into public.profiles (id) select id from auth.users on conflict do nothing;

-- The name is checked against the ID, so it can't change while the school is with the team or after.
create function private.guard_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated'
    and new.full_name is distinct from old.full_name
    and exists (
      select 1 from public.schools
      where owner_id = old.id and status not in ('draft', 'needs_more')
    )
  then
    raise exception 'Your answers are locked while we check them.' using errcode = 'P0001', hint = 'locked';
  end if;
  return new;
end;
$$;

create trigger guard_profile before update on public.profiles
  for each row execute function private.guard_profile();

-- Returns the first unfinished step (1 to 5), or null when the school is ready to send.
create function private.first_missing_step(s public.schools) returns integer
language plpgsql stable set search_path = '' as $$
declare
  p public.profiles;
  sent text[];
begin
  select * into p from public.profiles where id = s.owner_id;
  -- Count a paper only if its file really arrived.
  select coalesce(array_agg(d.kind), '{}') into sent
  from public.school_documents d
  join storage.objects o on o.bucket_id = 'school-documents' and o.name = d.path
  where d.school_id = s.id;

  if p.full_name is null or p.phone is null or p.terms_accepted_at is null then return 1; end if;
  if s.name is null or s.address is null or s.kid_count is null or s.age_min is null
    or s.age_max is null or cardinality(s.teaching_styles) = 0 then return 2; end if;
  if not s.proof_by_video and (s.proof_type is null or not 'proof' = any (sent)) then return 3; end if;
  if s.owner_role is null then return 4; end if;
  if not s.id_by_video and (
    s.id_photo_consent_at is null
    or not sent @> array['id_front', 'selfie']
    or (s.id_has_back and not 'id_back' = any (sent))
  ) then return 4; end if;
  if s.state is null then return 5; end if;
  if s.state = 'TX' and (s.accreditation is null or s.hiring_terms_accepted_at is null) then return 5; end if;
  return null;
end;
$$;

create function private.guard_school() returns trigger
language plpgsql set search_path = '' as $$
declare
  missing integer;
begin
  if current_user <> 'authenticated' then
    if tg_op = 'UPDATE' and new.status is distinct from old.status
      and new.status in ('needs_more', 'approved', 'declined')
    then
      new.reviewed_at := now();
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'draft' then
      raise exception 'A new school starts as a draft.' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if old.status in ('draft', 'needs_more') then
    if new.status = old.status then return new; end if;
    if new.status <> 'in_review' then
      raise exception 'Only the team can do that.' using errcode = 'P0001';
    end if;
    missing := private.first_missing_step(new);
    if missing is not null then
      raise exception 'Step % is not finished.', missing
        using errcode = 'P0001', hint = 'incomplete', detail = missing::text;
    end if;
    -- We only open one state at a time. Everyone else keeps their answers and waits.
    if new.state <> 'TX' then new.status := 'waitlist'; end if;
    new.submitted_at := now();
    return new;
  end if;

  -- With the team, or on the waitlist: the one thing left to do is take it back, unchanged.
  if old.status in ('in_review', 'waitlist') and new.status = 'draft' then
    new := old;
    new.status := 'draft';
    new.submitted_at := null;
    return new;
  end if;

  raise exception 'Your answers are locked while we check them.' using errcode = 'P0001', hint = 'locked';
end;
$$;

-- "guard" sorts before "touch", so a take-back still gets a fresh updated_at.
create trigger guard_school before insert or update on public.schools
  for each row execute function private.guard_school();

-- The invoker runs both, so authenticated needs to reach them. The schema isn't exposed by the API.
grant usage on schema private to authenticated, service_role;
grant execute on function private.first_missing_step(public.schools) to authenticated, service_role;

-- The screens promise: ID photos go within 7 days of a result, papers 30 days after it.
create function private.schedule_deletion() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.school_documents
  set delete_after = now() + case kind when 'proof' then interval '30 days' else interval '7 days' end
  where school_id = new.id and path is not null;
  return null;
end;
$$;

create trigger schedule_deletion after update of status on public.schools
  for each row
  when (new.status in ('approved', 'declined') and new.status is distinct from old.status)
  execute function private.schedule_deletion();

-- Access ---------------------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.schools enable row level security;
alter table public.school_documents enable row level security;
alter table public.school_helpers enable row level security;

revoke all on public.profiles, public.schools, public.school_documents, public.school_helpers
  from anon, authenticated;
grant all on public.profiles, public.schools, public.school_documents, public.school_helpers
  to service_role;

grant select on public.profiles, public.schools, public.school_documents, public.school_helpers
  to authenticated;
grant update (role, full_name, phone, terms_accepted_at) on public.profiles to authenticated;

-- Spelled out so status_note, submitted_at and reviewed_at stay with the team.
grant insert (
  name, address, kid_count, age_min, age_max, teaching_styles, proof_type, proof_by_video,
  owner_role, id_by_video, id_has_back, id_photo_consent_at, state, accreditation, hiring_terms_accepted_at
) on public.schools to authenticated;
grant update (
  name, address, kid_count, age_min, age_max, teaching_styles, proof_type, proof_by_video,
  owner_role, id_by_video, id_has_back, id_photo_consent_at, state, accreditation, hiring_terms_accepted_at, status
) on public.schools to authenticated;

grant insert (school_id, kind, path, file_name, content_type, size_bytes), delete
  on public.school_documents to authenticated;
grant insert (school_id, name, email), delete on public.school_helpers to authenticated;

create policy "Read your own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "Change your own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "Read your own school" on public.schools
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "Add your own school" on public.schools
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "Change your own school" on public.schools
  for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

create policy "Read your own papers" on public.school_documents
  for select to authenticated
  using (school_id in (select id from public.schools where owner_id = (select auth.uid())));
create policy "Add papers before sending" on public.school_documents
  for insert to authenticated
  with check (
    (storage.foldername(path))[1] = (select auth.uid())::text
    and school_id in (
      select id from public.schools
      where owner_id = (select auth.uid()) and status in ('draft', 'needs_more')
    )
  );
create policy "Remove papers before sending" on public.school_documents
  for delete to authenticated
  using (
    school_id in (
      select id from public.schools
      where owner_id = (select auth.uid()) and status in ('draft', 'needs_more')
    )
  );

create policy "Read your own helpers" on public.school_helpers
  for select to authenticated
  using (school_id in (select id from public.schools where owner_id = (select auth.uid())));
create policy "Add helpers before sending" on public.school_helpers
  for insert to authenticated
  with check (
    school_id in (
      select id from public.schools
      where owner_id = (select auth.uid()) and status in ('draft', 'needs_more')
    )
  );
create policy "Remove helpers before sending" on public.school_helpers
  for delete to authenticated
  using (
    school_id in (
      select id from public.schools
      where owner_id = (select auth.uid()) and status in ('draft', 'needs_more')
    )
  );

-- Files ----------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('school-documents', 'school-documents', false, 15728640, array['image/jpeg', 'image/png', 'application/pdf']);

-- Files live in a folder named after the user. There is no update policy: a new photo is a new file.
create policy "Upload to your own school folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'school-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "Read your own school files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'school-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
-- Delete the row first, then the file. A row the team is checking can't be deleted, so neither can its file.
create policy "Delete your own unused school files" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'school-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (select 1 from public.school_documents d where d.path = objects.name)
  );

-- Deleting files on time ------------------------------------------------------------------------

-- What the purge-documents function should delete today. document_id is null for a leftover file
-- that no row points to. forget is true when the row should go too.
create function public.documents_to_purge() returns table (document_id uuid, path text, forget boolean)
language sql stable set search_path = '' as $$
  select d.id, d.path, false
  from public.school_documents d
  where d.path is not null and d.delete_after <= now()
  union all
  select d.id, d.path, true
  from public.school_documents d
  join public.schools s on s.id = d.school_id
  where d.path is not null
    and s.status in ('draft', 'needs_more')
    and greatest(s.updated_at, d.uploaded_at) < now() - interval '30 days'
  union all
  select null, o.name, true
  from storage.objects o
  where o.bucket_id = 'school-documents'
    and o.created_at < now() - interval '1 day'
    and not exists (select 1 from public.school_documents d where d.path = o.name)
  limit 500;
$$;
revoke execute on function public.documents_to_purge() from public, anon, authenticated;
grant execute on function public.documents_to_purge() to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Files can only be removed through the Storage API, so the schedule calls an edge function. Its
-- address and secret come from Vault. The README lists the two values to add.
create function private.call_purge_documents() returns void
language plpgsql set search_path = '' as $$
declare
  url text;
  secret text;
begin
  select decrypted_secret into url from vault.decrypted_secrets where name = 'purge_documents_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'purge_documents_secret';
  if url is null or secret is null then
    raise exception 'Add purge_documents_url and purge_documents_secret to Vault, or files are never deleted.';
  end if;
  perform net.http_post(
    url := url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-purge-secret', secret),
    body := '{}'::jsonb
  );
end;
$$;
revoke execute on function private.call_purge_documents() from public, anon, authenticated;

select cron.schedule('purge-documents', '20 9 * * *', 'select private.call_purge_documents()');
