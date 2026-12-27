-- Sub sign-up: who a sub is, when they are free, who can vouch for them, and how the team answers.
--
-- Works like the school sign-up. A sub can change everything until they send it. After that only the
-- team can move it on, and the sub can only take it back. Schools can't read any of this. When search
-- is built it gets a view of its own, with no last name, phone, ZIP code or references.

-- Tables ---------------------------------------------------------------------------------------

create table public.subs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references public.profiles (id) on delete cascade,

  zip text check (zip ~ '^[0-9]{5}$'),
  -- Worked out from the ZIP code by guard_sub. Null means there is no such ZIP code.
  state text check (state ~ '^[A-Z]{2}$'),
  adult_confirmed_at timestamptz,
  terms_accepted_at timestamptz,

  experience text[] not null default '{}' check (
    experience <@ array['teacher', 'tutor', 'homeschool', 'student_teacher', 'other']
  ),
  age_groups text[] not null default '{}' check (age_groups <@ array['3-5', '6-7', '8-10', '11-14', '15+']),
  -- 'none' is an answer too, so an empty list always means "not asked yet".
  training text[] not null default '{}' check (
    training <@ array['cpr', 'first_aid', 'none'] and (not 'none' = any (training) or cardinality(training) = 1)
  ),

  free_mornings text[] not null default '{}' check (free_mornings <@ array['mon', 'tue', 'wed', 'thu', 'fri']),
  free_afternoons text[] not null default '{}' check (free_afternoons <@ array['mon', 'tue', 'wed', 'thu', 'fri']),
  miles smallint check (miles in (5, 10, 20)),
  hourly_rate smallint check (hourly_rate between 10 and 100),
  early_alerts boolean,

  id_by_video boolean not null default false,
  -- False for a passport, which has only one side to photograph.
  id_has_back boolean not null default true,
  id_photo_consent_at timestamptz,

  status text not null default 'draft' check (
    status in ('draft', 'in_review', 'waitlist', 'needs_more', 'approved', 'declined')
  ),
  status_note text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.subs.status_note is 'What the team tells the sub about a needs_more or declined result.';
comment on column public.subs.hourly_rate is 'Whole US dollars.';

create table public.sub_references (
  id uuid primary key default gen_random_uuid(),
  sub_id uuid not null references public.subs (id) on delete cascade,
  position smallint not null check (position in (1, 2)),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  relationship text not null check (relationship in ('boss', 'coworker', 'parent')),
  -- When the team heard from them. The sub can see that much, but never what was said.
  heard_at timestamptz,
  created_at timestamptz not null default now(),
  unique (sub_id, position),
  constraint sub_references_two_people unique (sub_id, email)
);

-- Kept apart from sub_references because subs can read those.
create table public.sub_reference_notes (
  reference_id uuid primary key references public.sub_references (id) on delete cascade,
  outcome text not null check (outcome in ('good', 'concern', 'no_answer')),
  note text check (char_length(note) between 1 and 2000),
  recorded_by uuid references auth.users (id) on delete set null,
  recorded_at timestamptz not null default now()
);
create index sub_reference_notes_recorded_by_idx on public.sub_reference_notes (recorded_by);

create table public.sub_documents (
  id uuid primary key default gen_random_uuid(),
  sub_id uuid not null references public.subs (id) on delete cascade,
  kind text not null check (kind in ('id_front', 'id_back', 'selfie')),
  -- Cleared when the file is deleted. The kind and date are what we promise to keep.
  path text unique,
  file_name text check (char_length(file_name) <= 200),
  content_type text check (content_type in ('image/jpeg', 'image/png')),
  size_bytes integer check (size_bytes > 0),
  uploaded_at timestamptz not null default now(),
  delete_after timestamptz,
  unique (sub_id, kind)
);
create index sub_documents_delete_after_idx on public.sub_documents (delete_after) where path is not null;

-- One row for every answer the team gives. Kept apart from subs because subs can read those.
create table public.sub_reviews (
  id uuid primary key default gen_random_uuid(),
  sub_id uuid not null references public.subs (id) on delete cascade,
  reviewer_id uuid references auth.users (id) on delete set null,
  decision text not null check (decision in ('approved', 'needs_more', 'declined')),
  reasons text[] not null default '{}' check (cardinality(reasons) <= 20),
  checks text[] not null default '{}' check (cardinality(checks) <= 20),
  message text check (char_length(message) between 1 and 1000),
  private_note text check (char_length(private_note) between 1 and 2000),
  -- When the sub's email went out. Null means it still has to.
  emailed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint sub_reviews_says_why check (decision = 'approved' or message is not null)
);
create index sub_reviews_sub_id_idx on public.sub_reviews (sub_id, created_at desc);
create index sub_reviews_reviewer_id_idx on public.sub_reviews (reviewer_id);

-- Rules ----------------------------------------------------------------------------------------

create trigger touch_updated_at before update on public.subs
  for each row execute function private.touch_updated_at();

-- The first three digits say which state a ZIP code is in. Null when nobody has that ZIP code.
create function private.zip_state(zip text) returns text
language sql immutable set search_path = '' as $$
  select found.state
  from (values
    (5, 5, 'NY'), (6, 7, 'PR'), (8, 8, 'VI'), (9, 9, 'PR'), (10, 27, 'MA'), (28, 29, 'RI'), (30, 38, 'NH'),
    (39, 49, 'ME'), (50, 54, 'VT'), (55, 55, 'MA'), (56, 59, 'VT'), (60, 69, 'CT'), (70, 89, 'NJ'),
    (90, 98, 'AE'), (100, 149, 'NY'), (150, 196, 'PA'), (197, 199, 'DE'), (200, 200, 'DC'), (201, 201, 'VA'),
    (202, 205, 'DC'), (206, 219, 'MD'), (220, 246, 'VA'), (247, 268, 'WV'), (270, 289, 'NC'),
    (290, 299, 'SC'), (300, 319, 'GA'), (320, 339, 'FL'), (340, 340, 'AA'), (341, 349, 'FL'),
    (350, 369, 'AL'), (370, 385, 'TN'), (386, 397, 'MS'), (398, 399, 'GA'), (400, 427, 'KY'),
    (430, 459, 'OH'), (460, 479, 'IN'), (480, 499, 'MI'), (500, 528, 'IA'), (530, 549, 'WI'),
    (550, 567, 'MN'), (569, 569, 'DC'), (570, 577, 'SD'), (580, 588, 'ND'), (590, 599, 'MT'),
    (600, 629, 'IL'), (630, 658, 'MO'), (660, 679, 'KS'), (680, 693, 'NE'), (700, 714, 'LA'),
    (716, 729, 'AR'), (730, 732, 'OK'), (733, 733, 'TX'), (734, 749, 'OK'), (750, 799, 'TX'),
    (800, 816, 'CO'), (820, 831, 'WY'), (832, 838, 'ID'), (840, 847, 'UT'), (850, 865, 'AZ'),
    (870, 884, 'NM'), (885, 885, 'TX'), (889, 898, 'NV'), (900, 961, 'CA'), (962, 966, 'AP'),
    (967, 968, 'HI'), (969, 969, 'GU'), (970, 979, 'OR'), (980, 994, 'WA'), (995, 999, 'AK')
  ) as found (first, last, state)
  where left(zip, 3)::int between found.first and found.last;
$$;

-- Returns the first unfinished step (1 to 5), or null when the sub is ready to send.
create function private.first_missing_sub_step(s public.subs) returns integer
language plpgsql stable set search_path = '' as $$
declare
  p public.profiles;
  sent text[];
begin
  select * into p from public.profiles where id = s.user_id;
  -- Count a photo only if its file really arrived.
  select coalesce(array_agg(d.kind), '{}') into sent
  from public.sub_documents d
  join storage.objects o on o.bucket_id = 'sub-documents' and o.name = d.path
  where d.sub_id = s.id;

  if p.role is distinct from 'sub' or p.full_name is null or p.phone is null
    or s.zip is null or s.state is null or s.adult_confirmed_at is null or s.terms_accepted_at is null then return 1; end if;
  if cardinality(s.experience) = 0 or cardinality(s.age_groups) = 0 or cardinality(s.training) = 0 then return 2; end if;
  if cardinality(s.free_mornings) + cardinality(s.free_afternoons) = 0
    or s.miles is null or s.hourly_rate is null or s.early_alerts is null then return 3; end if;
  -- Nobody can be checked outside the open state yet, so we don't ask for an ID or for other people's
  -- details. They get the last two steps when we open there.
  if s.state <> 'TX' then return null; end if;
  if (select count(*) from public.sub_references r where r.sub_id = s.id) < 2 then return 4; end if;
  if not s.id_by_video and (
    s.id_photo_consent_at is null
    or not sent @> array['id_front', 'selfie']
    or (s.id_has_back and not 'id_back' = any (sent))
  ) then return 5; end if;
  return null;
end;
$$;

create function private.guard_sub() returns trigger
language plpgsql set search_path = '' as $$
declare
  missing integer;
begin
  new.state := private.zip_state(new.zip);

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
      raise exception 'A new sub starts as a draft.' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if old.status in ('draft', 'needs_more') then
    if new.status = old.status then return new; end if;
    if new.status <> 'in_review' then
      raise exception 'Only the team can do that.' using errcode = 'P0001';
    end if;
    missing := private.first_missing_sub_step(new);
    if missing is not null then
      raise exception 'Step % is not finished.', missing
        using errcode = 'P0001', hint = 'incomplete', detail = missing::text;
    end if;
    -- The same one state that is open for schools. Everyone else keeps their answers and waits.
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
create trigger guard_sub before insert or update on public.subs
  for each row execute function private.guard_sub();

-- A different person has not been heard from yet, whatever the last one said.
create function private.guard_reference() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email = lower((select u.email from auth.users u join public.subs s on s.user_id = u.id where s.id = new.sub_id)) then
    raise exception 'A reference has to be someone else.' using errcode = 'P0001', hint = 'own_email';
  end if;
  if tg_op = 'UPDATE' and new.email is distinct from old.email then
    new.heard_at := null;
    delete from public.sub_reference_notes where reference_id = new.id;
  end if;
  return new;
end;
$$;

create trigger guard_reference before insert or update on public.sub_references
  for each row execute function private.guard_reference();

-- The name is checked against the ID, so it can't change while someone is with the team or after. Nor
-- can the side they are on, or an approved school could turn into a sub.
create or replace function private.guard_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated'
    and (new.full_name is distinct from old.full_name or new.role is distinct from old.role)
    and (
      exists (select 1 from public.schools where owner_id = old.id and status not in ('draft', 'needs_more'))
      or exists (select 1 from public.subs where user_id = old.id and status not in ('draft', 'needs_more'))
    )
  then
    raise exception 'Your answers are locked while we check them.' using errcode = 'P0001', hint = 'locked';
  end if;
  return new;
end;
$$;

-- The screens promise: ID photos go within 7 days of a result. A second result never makes it later.
create function private.schedule_sub_deletion() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.sub_documents
  set delete_after = least(delete_after, now() + interval '7 days')
  where sub_id = new.id and path is not null;
  return null;
end;
$$;

create trigger schedule_deletion after update of status on public.subs
  for each row
  when (new.status in ('approved', 'declined') and new.status is distinct from old.status)
  execute function private.schedule_sub_deletion();

-- Answering a sub -------------------------------------------------------------------------------

-- The only way an admin changes a sub. Runs as the definer, which guard_sub takes for the team.
create function private.review_sub(
  sub uuid,
  seen_submitted_at timestamptz,
  decision text,
  message text,
  reasons text[],
  checks text[],
  private_note text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  current public.subs;
  review_id uuid;
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;

  select * into current from public.subs where id = sub for update;

  -- A sub can take their answers back, or send new ones, while the page is open.
  if current.id is null
    or current.submitted_at is distinct from seen_submitted_at
    or not (
      current.status = 'in_review'
      -- A declined sub is stuck in the app until the team lets them try again.
      or (current.status = 'declined' and decision = 'needs_more')
      -- References can answer after an approval, and one of them may raise a concern.
      or (current.status = 'approved' and decision = 'declined')
    )
  then
    raise exception 'This sub changed since you opened it.' using errcode = 'P0001', hint = 'changed';
  end if;

  insert into public.sub_reviews (sub_id, reviewer_id, decision, reasons, checks, message, private_note)
  values (
    sub, (select auth.uid()), decision, coalesce(reasons, '{}'), coalesce(checks, '{}'),
    nullif(btrim(message), ''), nullif(btrim(private_note), '')
  )
  returning id into review_id;

  update public.subs
  set status = decision, status_note = nullif(btrim(message), '')
  where id = sub;

  -- A decline put a delete date on the photos. They are in use again now.
  if decision = 'needs_more' then
    update public.sub_documents set delete_after = null where sub_id = sub;
  end if;

  return review_id;
end;
$$;

-- Emails live in auth.users, which the API can't reach.
create function private.sub_email(sub uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  return (select u.email from auth.users u join public.subs s on s.user_id = u.id where s.id = sub);
end;
$$;

-- What a reference told the team. A null outcome takes it back.
create function private.record_reference(reference uuid, seen_email text, outcome text, note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  current public.sub_references;
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;

  select r.* into current
  from public.sub_references r join public.subs s on s.id = r.sub_id
  where r.id = reference and s.status in ('in_review', 'approved', 'declined')
  for update of r;
  -- The sub may have named someone else while the page was open.
  if current.id is null or current.email is distinct from seen_email then
    raise exception 'This reference changed since you opened it.' using errcode = 'P0001', hint = 'changed';
  end if;

  if outcome is null then
    delete from public.sub_reference_notes where reference_id = reference;
  else
    insert into public.sub_reference_notes as saved (reference_id, outcome, note, recorded_by)
    values (reference, outcome, nullif(btrim(note), ''), (select auth.uid()))
    on conflict (reference_id) do update set
      outcome = excluded.outcome, note = excluded.note, recorded_by = excluded.recorded_by, recorded_at = now();
  end if;

  update public.sub_references
  set heard_at = case when outcome in ('good', 'concern') then coalesce(heard_at, now()) end
  where id = reference;
end;
$$;

-- The API only reaches the public schema, so these pass the call along with no extra rights.
create function public.review_sub(
  sub uuid,
  seen_submitted_at timestamptz,
  decision text,
  message text default null,
  reasons text[] default '{}',
  checks text[] default '{}',
  private_note text default null
) returns uuid
language sql security invoker set search_path = '' as $$
  select private.review_sub(sub, seen_submitted_at, decision, message, reasons, checks, private_note);
$$;

create function public.sub_email(sub uuid) returns text
language sql stable security invoker set search_path = '' as $$
  select private.sub_email(sub);
$$;

create function public.record_reference(reference uuid, seen_email text, outcome text default null, note text default null)
returns void
language sql security invoker set search_path = '' as $$
  select private.record_reference(reference, seen_email, outcome, note);
$$;

-- Telling the team -------------------------------------------------------------------------------

-- Runs as the definer because the sub sends it, and subs can't read Vault.
create function private.announce_sub() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  person public.profiles;
  person_email text;
  site text;
begin
  select * into person from public.profiles where id = new.user_id;
  select email into person_email from auth.users where id = new.user_id;
  select decrypted_secret into site from vault.decrypted_secrets where name = 'admin_url';

  perform private.post_to_discord('DISCORD_SIGNUPS_WEBHOOK_URL', jsonb_build_object(
    'embeds', jsonb_build_array(jsonb_build_object(
      'title', case
        when new.status = 'waitlist' then 'New sub on the waitlist'
        when exists (select 1 from public.sub_reviews where sub_id = new.id) then 'Sub sent again'
        else 'New sub to review'
      end,
      'description', case
        when new.status = 'waitlist' then 'Nothing to review. We are not in their state yet.'
        else rtrim(coalesce(nullif(site, ''), 'http://localhost:3000'), '/') || '/subs/' || new.id
      end,
      'color', case when new.status = 'waitlist' then 14723100 else 3041867 end,
      'timestamp', now(),
      'fields', jsonb_build_array(
        jsonb_build_object('name', 'Sub', 'value', private.discord_text(person.full_name), 'inline', true),
        jsonb_build_object('name', 'Where', 'value', private.discord_text(concat_ws(' ', new.state, new.zip)), 'inline', true),
        jsonb_build_object('name', 'Video call', 'value', case when new.id_by_video then 'Yes, for their ID' else 'No' end, 'inline', true),
        jsonb_build_object('name', 'Email', 'value', private.discord_text(person_email, 254), 'inline', true),
        jsonb_build_object('name', 'Phone', 'value', private.discord_text(person.phone), 'inline', true)
      )
    ))
  ));
  return null;
exception when others then
  -- A sub that can't be announced must still be sent.
  raise warning 'Could not announce sub %: %', new.id, sqlerrm;
  return null;
end;
$$;

create trigger announce_sub after update of status on public.subs
  for each row
  when (new.status in ('in_review', 'waitlist') and new.status is distinct from old.status)
  execute function private.announce_sub();

-- Access ---------------------------------------------------------------------------------------

revoke execute on function
  private.zip_state(text),
  private.first_missing_sub_step(public.subs),
  private.guard_sub(),
  private.guard_reference(),
  private.schedule_sub_deletion(),
  private.announce_sub(),
  private.review_sub(uuid, timestamptz, text, text, text[], text[], text),
  private.sub_email(uuid),
  private.record_reference(uuid, text, text, text),
  public.review_sub(uuid, timestamptz, text, text, text[], text[], text),
  public.sub_email(uuid),
  public.record_reference(uuid, text, text, text)
  from public, anon, authenticated;
-- guard_sub runs as the sub, so they need to reach the first two. The rest check for an admin.
grant execute on function
  private.zip_state(text),
  private.first_missing_sub_step(public.subs)
  to authenticated, service_role;
grant execute on function
  private.review_sub(uuid, timestamptz, text, text, text[], text[], text),
  private.sub_email(uuid),
  private.record_reference(uuid, text, text, text),
  public.review_sub(uuid, timestamptz, text, text, text[], text[], text),
  public.sub_email(uuid),
  public.record_reference(uuid, text, text, text)
  to authenticated;

alter table public.subs enable row level security;
alter table public.sub_references enable row level security;
alter table public.sub_reference_notes enable row level security;
alter table public.sub_documents enable row level security;
alter table public.sub_reviews enable row level security;

revoke all on public.subs, public.sub_references, public.sub_reference_notes, public.sub_documents, public.sub_reviews
  from anon, authenticated;
grant all on public.subs, public.sub_references, public.sub_reference_notes, public.sub_documents, public.sub_reviews
  to service_role;
grant select on public.subs, public.sub_references, public.sub_reference_notes, public.sub_documents, public.sub_reviews
  to authenticated;

-- Spelled out so state, status_note, submitted_at and reviewed_at stay with us.
grant insert (
  zip, adult_confirmed_at, terms_accepted_at, experience, age_groups, training, free_mornings, free_afternoons,
  miles, hourly_rate, early_alerts, id_by_video, id_has_back, id_photo_consent_at
) on public.subs to authenticated;
grant update (
  zip, adult_confirmed_at, terms_accepted_at, experience, age_groups, training, free_mornings, free_afternoons,
  miles, hourly_rate, early_alerts, id_by_video, id_has_back, id_photo_consent_at, status
) on public.subs to authenticated;
-- sub_id and position can be updated because saving over a reference names them again.
grant insert (sub_id, position, name, email, relationship), update (sub_id, position, name, email, relationship)
  on public.sub_references to authenticated;
grant insert (sub_id, kind, path, file_name, content_type, size_bytes), delete on public.sub_documents to authenticated;
grant update (emailed_at) on public.sub_reviews to authenticated;

create policy "Read your own sub profile" on public.subs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Add your own sub profile" on public.subs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change your own sub profile" on public.subs
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "Read your own references" on public.sub_references
  for select to authenticated
  using (sub_id in (select id from public.subs where user_id = (select auth.uid())));
create policy "Add references before sending" on public.sub_references
  for insert to authenticated
  with check (
    sub_id in (select id from public.subs where user_id = (select auth.uid()) and status in ('draft', 'needs_more'))
  );
create policy "Change references before sending" on public.sub_references
  for update to authenticated
  using (
    sub_id in (select id from public.subs where user_id = (select auth.uid()) and status in ('draft', 'needs_more'))
  )
  with check (
    sub_id in (select id from public.subs where user_id = (select auth.uid()) and status in ('draft', 'needs_more'))
  );

create policy "Read your own photos" on public.sub_documents
  for select to authenticated
  using (sub_id in (select id from public.subs where user_id = (select auth.uid())));
create policy "Add photos before sending" on public.sub_documents
  for insert to authenticated
  with check (
    (storage.foldername(path))[1] = (select auth.uid())::text
    and sub_id in (select id from public.subs where user_id = (select auth.uid()) and status in ('draft', 'needs_more'))
  );
create policy "Remove photos before sending" on public.sub_documents
  for delete to authenticated
  using (
    sub_id in (select id from public.subs where user_id = (select auth.uid()) and status in ('draft', 'needs_more'))
  );

create policy "Admins read subs" on public.subs
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read references" on public.sub_references
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read what references said" on public.sub_reference_notes
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read sub reviews" on public.sub_reviews
  for select to authenticated using ((select private.is_admin()));
create policy "Admins note that a sub was emailed" on public.sub_reviews
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
-- ID photos only while the team has a reason to look: never before they were sent, and not while the
-- sub is changing them.
create policy "Admins read sub photos that were sent" on public.sub_documents
  for select to authenticated
  using (
    (select private.is_admin())
    and sub_id in (select id from public.subs where status in ('in_review', 'approved', 'declined'))
  );

-- Files ----------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sub-documents', 'sub-documents', false, 15728640, array['image/jpeg', 'image/png']);

-- Files live in a folder named after the user. There is no update policy: a new photo is a new file.
create policy "Upload to your own sub folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'sub-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Read your own sub files" on storage.objects
  for select to authenticated
  using (bucket_id = 'sub-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Delete the row first, then the file. A row the team is checking can't be deleted, so neither can its file.
create policy "Delete your own unused sub files" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'sub-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (select 1 from public.sub_documents d where d.path = objects.name)
  );
create policy "Admins read sub files that were sent" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'sub-documents'
    and (select private.is_admin())
    and exists (
      select 1 from public.sub_documents d
      join public.subs s on s.id = d.sub_id
      where d.path = objects.name and s.status in ('in_review', 'approved', 'declined')
    )
  );

-- Deleting files on time ------------------------------------------------------------------------

-- Same rules as before, now for both buckets. A new column means it has to be made again.
-- A sub on the waitlist may have added ID photos before they moved. No result is coming that would
-- delete those, so they go after 30 days, like the ones in an unfinished sign-up.
drop function public.documents_to_purge();
create function public.documents_to_purge() returns table (document_id uuid, bucket text, path text, forget boolean)
language sql stable set search_path = '' as $$
  with files as (
    select d.id, 'school-documents' as bucket, d.path, d.delete_after, d.uploaded_at, s.status, s.updated_at
    from public.school_documents d join public.schools s on s.id = d.school_id
    where d.path is not null
    union all
    select d.id, 'sub-documents', d.path, d.delete_after, d.uploaded_at, s.status, s.updated_at
    from public.sub_documents d join public.subs s on s.id = d.sub_id
    where d.path is not null
  )
  select id, bucket, path, false from files where delete_after <= now()
  union all
  select id, bucket, path, true from files
  where (status in ('draft', 'needs_more') or (bucket = 'sub-documents' and status = 'waitlist'))
    and greatest(updated_at, uploaded_at) < now() - interval '30 days'
  union all
  select null, o.bucket_id, o.name, true
  from storage.objects o
  where o.bucket_id in ('school-documents', 'sub-documents')
    and o.created_at < now() - interval '1 day'
    and not exists (select 1 from files f where f.bucket = o.bucket_id and f.path = o.name)
  limit 500;
$$;
revoke execute on function public.documents_to_purge() from public, anon, authenticated;
grant execute on function public.documents_to_purge() to service_role;
