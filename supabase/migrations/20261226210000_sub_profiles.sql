-- Sub profiles: what an approved sub can add and change, how the team checks it, and how someone from
-- a past job vouches for them.
--
-- Schools still can't read any of this. When search is built it gets a view of its own, with no last
-- name, phone, ZIP code, names of past jobs, credential numbers or photos.

-- Strengths ------------------------------------------------------------------------------------

-- Schools see these words before the two are connected, so they can't hold a way around that.
-- The app has the same rule in lib/contact.ts.
create function private.has_contact(words text) returns boolean
language sql immutable set search_path = '' as $$
  select words ~* '@|https?:|www\.|\m[a-z0-9-]+\.(com|net|org|io|co|edu|me|us|app|info)\M'
    or words ~ '([0-9][\s().+-]*){10,}';
$$;

alter table public.subs
  add column great_at text[] not null default '{}' constraint subs_great_at_check check (
    great_at <@ array['reading', 'math', 'science', 'art', 'music', 'outdoors', 'feelings', 'languages', 'special_needs']
  ),
  add column hello text constraint subs_hello_check check (char_length(hello) between 1 and 140 and not private.has_contact(hello));

-- Tables ---------------------------------------------------------------------------------------

create table public.sub_places (
  id uuid primary key default gen_random_uuid(),
  sub_id uuid not null references public.subs (id) on delete cascade,
  kind text not null check (kind in ('classroom', 'tutoring', 'childcare', 'camp', 'homeschool', 'coaching')),
  title text not null check (char_length(title) between 1 and 60 and not private.has_contact(title)),
  -- Only the sub, the team and whoever vouches see this one.
  place_name text not null check (char_length(place_name) between 1 and 120),
  -- How long, never which years, because dates can give away someone's age.
  years text not null check (years in ('under_1', '1_3', '4_7', '8_plus')),
  age_groups text[] not null check (
    cardinality(age_groups) > 0 and age_groups <@ array['3-5', '6-7', '8-10', '11-14', '15+']
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sub_places_sub_id_idx on public.sub_places (sub_id, created_at);

create table public.sub_credentials (
  id uuid primary key default gen_random_uuid(),
  sub_id uuid not null references public.subs (id) on delete cascade,
  kind text not null check (
    kind in ('certificate', 'degree', 'cpr', 'first_aid', 'child_safety', 'special_needs', 'other')
  ),
  -- "Texas, grades K to 6". Schools see it.
  title text check (char_length(title) between 1 and 60 and not private.has_contact(title)),
  number text check (char_length(number) between 1 and 60),
  -- The last day of the month on the card.
  good_until date,
  -- Cleared when the file is deleted.
  path text unique,
  file_name text check (char_length(file_name) <= 200),
  content_type text check (content_type in ('image/jpeg', 'image/png', 'application/pdf')),
  size_bytes integer check (size_bytes > 0),
  uploaded_at timestamptz not null default now(),
  delete_after timestamptz,
  -- Set by guard_credential: 'added' when there is nothing to look up, or 'waiting' for the team.
  status text not null default 'added' check (status in ('added', 'waiting', 'checked', 'not_confirmed')),
  status_note text check (char_length(status_note) between 1 and 1000),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint sub_credentials_other_has_name check (kind <> 'other' or title is not null),
  constraint sub_credentials_says_why check (status <> 'not_confirmed' or status_note is not null)
);
comment on column public.sub_credentials.status_note is 'What the team tells the sub when it could not confirm this.';
create index sub_credentials_sub_id_idx on public.sub_credentials (sub_id, created_at);
create index sub_credentials_waiting_idx on public.sub_credentials (created_at) where status = 'waiting';
create index sub_credentials_delete_after_idx on public.sub_credentials (delete_after) where path is not null;

-- One person asked about one place. The sub can read this, so it never says that a doubt came in.
create table public.sub_vouches (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null unique references public.sub_places (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  -- Cleared after 30 days. Nobody needs it after that.
  email text check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  -- Null means the email still has to go out.
  sent_at timestamptz,
  reminded_at timestamptz,
  vouched_at timestamptz,
  created_at timestamptz not null default now()
);

-- What they said. It holds its own copy of the names, so a sub who deletes the job can't delete a concern.
create table public.sub_vouch_answers (
  id uuid primary key default gen_random_uuid(),
  sub_id uuid not null references public.subs (id) on delete cascade,
  vouch_id uuid references public.sub_vouches (id) on delete set null,
  person_name text not null,
  person_email text,
  title text not null,
  place_name text not null,
  outcome text not null check (outcome in ('vouched', 'doubts', 'unknown', 'concern')),
  on_time text check (on_time in ('yes', 'somewhat', 'no')),
  prepared text check (prepared in ('yes', 'somewhat', 'no')),
  good_with_kids text check (good_with_kids in ('yes', 'somewhat', 'no')),
  calm text check (calm in ('yes', 'somewhat', 'no')),
  trusted text check (trusted in ('yes', 'somewhat', 'no')),
  note text check (char_length(note) between 1 and 1000),
  phone text check (char_length(phone) between 1 and 40),
  -- When someone on the team dealt with it. Only asked for when the outcome is not 'vouched'.
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
create index sub_vouch_answers_sub_id_idx on public.sub_vouch_answers (sub_id, created_at desc);
create index sub_vouch_answers_vouch_id_idx on public.sub_vouch_answers (vouch_id);
create index sub_vouch_answers_open_idx on public.sub_vouch_answers (created_at) where handled_at is null and outcome <> 'vouched';

-- Only the hash is kept, so reading this table opens nothing. A reminder adds a second link and the
-- first one goes on working. Answering uses up both.
create table private.vouch_links (
  token_hash text primary key,
  vouch_id uuid not null references public.sub_vouches (id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);
create index vouch_links_vouch_id_idx on private.vouch_links (vouch_id);

-- Counts emails to strangers. Kept apart from the job, or deleting and adding it again starts from zero.
create table private.vouch_sends (
  id bigint generated always as identity primary key,
  sub_id uuid not null references public.subs (id) on delete cascade,
  email_hash text not null,
  created_at timestamptz not null default now()
);
create index vouch_sends_sub_id_idx on private.vouch_sends (sub_id, created_at);

-- Rules ----------------------------------------------------------------------------------------

create trigger touch_updated_at before update on public.sub_places
  for each row execute function private.touch_updated_at();

-- The same as before, plus the part about an approved sub.
create or replace function private.guard_sub() returns trigger
language plpgsql set search_path = '' as $$
declare
  missing integer;
  -- What a sub keeps up to date themselves. The rest was part of the check, so it stays.
  theirs constant text[] := array[
    'experience', 'age_groups', 'training', 'free_mornings', 'free_afternoons', 'miles', 'hourly_rate',
    'early_alerts', 'great_at', 'hello'
  ];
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

  if old.status = 'approved' and to_jsonb(new) - theirs = to_jsonb(old) - theirs then
    -- Not first_missing_sub_step: their ID photos are deleted by now, so it would always say step 5.
    if cardinality(new.experience) = 0 or cardinality(new.age_groups) = 0 or cardinality(new.training) = 0
      or cardinality(new.free_mornings) + cardinality(new.free_afternoons) = 0
      or new.miles is null or new.hourly_rate is null or new.early_alerts is null
    then
      raise exception 'Schools need this answer.' using errcode = 'P0001', hint = 'incomplete';
    end if;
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

-- Runs as the definer to lock the sub, so two saves at once can't both be the last one allowed.
create function private.guard_place() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform 1 from public.subs where id = new.sub_id for update;
    if (select count(*) from public.sub_places where sub_id = new.sub_id) >= 10 then
      raise exception 'Ten jobs is the most.' using errcode = 'P0001', hint = 'too_many';
    end if;
    return new;
  end if;
  -- They vouched for the job as it was. A different job needs a new vouch.
  if (new.kind, new.title, new.place_name, new.years) is distinct from (old.kind, old.title, old.place_name, old.years) then
    delete from public.sub_vouches where place_id = new.id;
  end if;
  return new;
end;
$$;
create trigger guard_place before insert or update on public.sub_places
  for each row execute function private.guard_place();

create function private.guard_credential() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.subs where id = new.sub_id for update;
  if (select count(*) from public.sub_credentials where sub_id = new.sub_id) >= 20 then
    raise exception 'Twenty credentials is the most.' using errcode = 'P0001', hint = 'too_many';
  end if;
  if new.path is not null
    and not exists (select 1 from storage.objects where bucket_id = 'sub-credentials' and name = new.path)
  then
    raise exception 'That photo did not arrive.' using errcode = 'P0001';
  end if;
  new.status := case when new.path is null and new.number is null then 'added' else 'waiting' end;
  return new;
end;
$$;
create trigger guard_credential before insert on public.sub_credentials
  for each row execute function private.guard_credential();

-- ID photos go within 7 days of a result, as before. When someone is taken off, their credential
-- photos go then too. If they come back, the ones still waiting are needed again.
create or replace function private.schedule_sub_deletion() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.sub_documents
  set delete_after = least(delete_after, now() + interval '7 days')
  where sub_id = new.id and path is not null;

  if new.status = 'declined' then
    update public.sub_credentials
    set delete_after = least(delete_after, now() + interval '7 days')
    where sub_id = new.id and path is not null;
  else
    update public.sub_credentials set delete_after = null where sub_id = new.id and status = 'waiting';
  end if;
  return null;
end;
$$;

-- Checking a credential --------------------------------------------------------------------------

create function private.review_credential(credential uuid, decision text, note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  if decision is null or decision not in ('checked', 'not_confirmed') then
    raise exception 'Not an answer.' using errcode = '22023';
  end if;
  -- The photo stays 30 days, like school papers. A second answer never makes that later.
  update public.sub_credentials c
  set status = decision,
      status_note = case when decision = 'not_confirmed' then nullif(btrim(note), '') end,
      reviewed_at = now(),
      delete_after = case when c.path is not null then least(c.delete_after, now() + interval '30 days') end
  where c.id = credential and c.status <> 'added';
  -- The sub can remove it while the page is open.
  if not found then
    raise exception 'This credential changed since you opened it.' using errcode = 'P0001', hint = 'changed';
  end if;
end;
$$;

create function private.settle_vouch(answer uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  update public.sub_vouch_answers set handled_at = coalesce(handled_at, now()) where id = answer;
end;
$$;

-- Vouching ---------------------------------------------------------------------------------------

-- Gets one email ready for the ask-for-vouch function, which is the only one that can call this. It
-- has already checked who `person` is. No row comes back when there is nothing to send.
create function public.prepare_vouch(
  person uuid, place uuid, token_hash text, vouch_name text default null, vouch_email text default null, remind boolean default false
) returns table (vouch_id uuid, to_name text, to_email text, sub_name text, title text, place_name text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  job public.sub_places;
  vouch public.sub_vouches;
  hashed text;
begin
  select p.* into job
  from public.sub_places p join public.subs s on s.id = p.sub_id
  where p.id = place and s.user_id = person and s.status = 'approved'
  for update of s;
  if job.id is null then
    raise exception 'There is no such job.' using errcode = 'P0001', hint = 'locked';
  end if;

  select * into vouch from public.sub_vouches v where v.place_id = place;

  if remind then
    if vouch.id is null or vouch.sent_at is null or vouch.vouched_at is not null
      or vouch.reminded_at is not null or vouch.sent_at > now() - interval '3 days'
    then
      raise exception 'It is too early for a reminder.' using errcode = 'P0001', hint = 'too_soon';
    end if;
    -- They answered, or we no longer have their email. The app only promises a reminder to someone who
    -- has not answered, so this doesn't give a doubt away.
    if vouch.email is null or exists (select 1 from private.vouch_links l where l.vouch_id = vouch.id and l.used_at is not null) then
      update public.sub_vouches v set reminded_at = now() where v.id = vouch.id;
      return;
    end if;
  else
    vouch_email := lower(btrim(vouch_email));
    if vouch.sent_at is not null then
      raise exception 'Someone was already asked.' using errcode = 'P0001', hint = 'already_asked';
    end if;
    if vouch_email = lower((select u.email from auth.users u where u.id = person)) then
      raise exception 'A reference has to be someone else.' using errcode = 'P0001', hint = 'own_email';
    end if;
    insert into public.sub_vouches as v (place_id, name, email)
    values (place, btrim(vouch_name), vouch_email)
    on conflict (place_id) do update set name = excluded.name, email = excluded.email
    returning v.* into vouch;
  end if;

  hashed := encode(sha256(convert_to(vouch.email, 'UTF8')), 'hex');
  if (select count(*) from private.vouch_sends m where m.sub_id = job.sub_id and m.created_at > now() - interval '1 day') >= 10
    or (select count(*) from private.vouch_sends m
        where m.sub_id = job.sub_id and m.email_hash = hashed and m.created_at > now() - interval '30 days') >= 4
  then
    raise exception 'That is a lot of emails.' using errcode = 'P0001', hint = 'too_many_emails';
  end if;
  insert into private.vouch_sends (sub_id, email_hash) values (job.sub_id, hashed);
  insert into private.vouch_links (token_hash, vouch_id, expires_at) values (token_hash, vouch.id, now() + interval '14 days');

  return query
    select vouch.id, vouch.name, vouch.email, p.full_name, job.title, job.place_name
    from public.profiles p where p.id = person;
end;
$$;

create function public.vouch_sent(vouch uuid) returns void
language sql set search_path = '' as $$
  update public.sub_vouches
  set reminded_at = case when sent_at is not null then now() end, sent_at = coalesce(sent_at, now())
  where id = vouch;
$$;

-- What the page shows. Looking never uses the link up, because email scanners open links too.
create function private.vouch_page(token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  link private.vouch_links;
begin
  select * into link from private.vouch_links where token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex');
  if link.used_at is not null then return '{"state": "answered"}'; end if;
  if link.vouch_id is null or link.expires_at < now() then return '{"state": "gone"}'; end if;
  return (
    select jsonb_build_object(
      'state', 'open', 'sub', person.full_name, 'name', v.name, 'title', p.title, 'place', p.place_name
    )
    from public.sub_vouches v
    join public.sub_places p on p.id = v.place_id
    join public.subs s on s.id = p.sub_id
    join public.profiles person on person.id = s.user_id
    where v.id = link.vouch_id
  );
end;
$$;

-- Returns what the page should show next: 'thanks', 'answered' or 'gone'.
create function private.answer_vouch(token text, knows boolean, concern boolean, answers jsonb, note text, phone text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  link private.vouch_links;
  vouch public.sub_vouches;
  job public.sub_places;
  given text[];
  result text;
begin
  select * into link from private.vouch_links
  where token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex') for update;
  if link.used_at is not null then return 'answered'; end if;
  if link.vouch_id is null or link.expires_at < now() then return 'gone'; end if;
  -- The same person can have two links. Whoever locks this row first is the one answer.
  select * into vouch from public.sub_vouches where id = link.vouch_id for update;
  if exists (select 1 from private.vouch_links l where l.vouch_id = vouch.id and l.used_at is not null) then return 'answered'; end if;
  select * into job from public.sub_places where id = vouch.place_id;

  given := array[answers ->> 'on_time', answers ->> 'prepared', answers ->> 'good_with_kids', answers ->> 'calm', answers ->> 'trusted'];
  result := case
    when coalesce(concern, false) then 'concern'
    when not coalesce(knows, true) then 'unknown'
    when 'no' = any (given) then 'doubts'
    else 'vouched'
  end;
  -- A concern counts on its own. Anything else that says they know the sub needs all five.
  if result in ('doubts', 'vouched') and array_position(given, null) is not null then
    raise exception 'An answer is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;

  insert into public.sub_vouch_answers (
    sub_id, vouch_id, person_name, person_email, title, place_name, outcome,
    on_time, prepared, good_with_kids, calm, trusted, note, phone
  ) values (
    job.sub_id, vouch.id, vouch.name, case when result <> 'vouched' then vouch.email end, job.title, job.place_name, result,
    given[1], given[2], given[3], given[4], given[5], nullif(btrim(note), ''),
    case when result = 'concern' then nullif(btrim(phone), '') end
  );
  update private.vouch_links set used_at = now() where vouch_id = vouch.id;
  if result = 'vouched' then update public.sub_vouches set vouched_at = now() where id = vouch.id; end if;
  return 'thanks';
end;
$$;

-- The API only reaches the public schema, so these pass the call along with no extra rights.
create function public.review_credential(credential uuid, decision text, note text default null) returns void
language sql security invoker set search_path = '' as $$ select private.review_credential(credential, decision, note); $$;
create function public.settle_vouch(answer uuid) returns void
language sql security invoker set search_path = '' as $$ select private.settle_vouch(answer); $$;
create function public.vouch_page(token text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.vouch_page(token); $$;
create function public.answer_vouch(
  token text, knows boolean default true, concern boolean default false, answers jsonb default '{}', note text default null, phone text default null
) returns text
language sql security invoker set search_path = '' as $$ select private.answer_vouch(token, knows, concern, answers, note, phone); $$;

-- Telling the team -------------------------------------------------------------------------------

create function private.announce_about_sub(sub uuid, title text, color integer, fields jsonb default '[]') returns void
language plpgsql security definer set search_path = '' as $$
declare
  sub_name text;
  site text;
begin
  select p.full_name into sub_name from public.subs s join public.profiles p on p.id = s.user_id where s.id = sub;
  select decrypted_secret into site from vault.decrypted_secrets where name = 'admin_url';
  perform private.post_to_discord('DISCORD_SIGNUPS_WEBHOOK_URL', jsonb_build_object(
    'embeds', jsonb_build_array(jsonb_build_object(
      'title', title,
      'description', rtrim(coalesce(nullif(site, ''), 'http://localhost:3000'), '/') || '/subs/' || sub,
      'color', color,
      'timestamp', now(),
      'fields', jsonb_build_array(
        jsonb_build_object('name', 'Sub', 'value', private.discord_text(sub_name), 'inline', true)
      ) || fields
    ))
  ));
exception when others then
  -- The team missing a post must never stop someone from saving.
  raise warning 'Could not announce something about sub %: %', sub, sqlerrm;
end;
$$;

create function private.announce_credential() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.announce_about_sub(new.sub_id, 'New credential to check', 3041867, jsonb_build_array(
    jsonb_build_object('name', 'Credential', 'value', private.discord_text(replace(new.kind, '_', ' ')), 'inline', true)
  ));
  return null;
end;
$$;
create trigger announce_credential after insert on public.sub_credentials
  for each row when (new.status = 'waiting') execute function private.announce_credential();

-- Says that there is something to read, never what was said or who said it.
create function private.announce_vouch() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.announce_about_sub(
    new.sub_id,
    case when new.outcome = 'concern' then 'Safety concern about a sub. Call them back.' else 'Someone could not vouch for a sub' end,
    case when new.outcome = 'concern' then 13189455 else 14723100 end
  );
  return null;
end;
$$;
create trigger announce_vouch after insert on public.sub_vouch_answers
  for each row when (new.outcome <> 'vouched') execute function private.announce_vouch();

-- The vouching page is a third place where something can break.
alter table private.app_errors drop constraint app_errors_source_check;
alter table private.app_errors add constraint app_errors_source_check check (source in ('mobile', 'admin', 'functions', 'web'));

-- Access ---------------------------------------------------------------------------------------

revoke execute on function
  private.has_contact(text), private.guard_place(), private.guard_credential(),
  private.review_credential(uuid, text, text), private.settle_vouch(uuid),
  private.vouch_page(text), private.answer_vouch(text, boolean, boolean, jsonb, text, text),
  private.announce_about_sub(uuid, text, integer, jsonb), private.announce_credential(), private.announce_vouch(),
  public.prepare_vouch(uuid, uuid, text, text, text, boolean), public.vouch_sent(uuid),
  public.review_credential(uuid, text, text), public.settle_vouch(uuid),
  public.vouch_page(text), public.answer_vouch(text, boolean, boolean, jsonb, text, text)
  from public, anon, authenticated;
-- The checks on the tables run as whoever is saving.
grant execute on function private.has_contact(text) to authenticated, service_role;
grant execute on function
  private.review_credential(uuid, text, text), private.settle_vouch(uuid),
  public.review_credential(uuid, text, text), public.settle_vouch(uuid)
  to authenticated;
grant execute on function public.prepare_vouch(uuid, uuid, text, text, text, boolean), public.vouch_sent(uuid) to service_role;
-- Whoever vouches has no account. The link is what lets them in.
grant execute on function
  private.vouch_page(text), private.answer_vouch(text, boolean, boolean, jsonb, text, text),
  public.vouch_page(text), public.answer_vouch(text, boolean, boolean, jsonb, text, text)
  to anon, authenticated;

alter table public.sub_places enable row level security;
alter table public.sub_credentials enable row level security;
alter table public.sub_vouches enable row level security;
alter table public.sub_vouch_answers enable row level security;
alter table private.vouch_links enable row level security;
alter table private.vouch_sends enable row level security;

revoke all on public.sub_places, public.sub_credentials, public.sub_vouches, public.sub_vouch_answers from anon, authenticated;
revoke all on private.vouch_links, private.vouch_sends from public, anon, authenticated;
grant all on public.sub_places, public.sub_credentials, public.sub_vouches, public.sub_vouch_answers to service_role;
grant select on public.sub_places, public.sub_credentials, public.sub_vouches, public.sub_vouch_answers to authenticated;

grant insert (great_at, hello), update (great_at, hello) on public.subs to authenticated;
grant insert (sub_id, kind, title, place_name, years, age_groups), update (kind, title, place_name, years, age_groups), delete
  on public.sub_places to authenticated;
-- No updates. A credential that was checked can't turn into another one.
grant insert (sub_id, kind, title, number, good_until, path, file_name, content_type, size_bytes), delete
  on public.sub_credentials to authenticated;

create policy "Read your own jobs" on public.sub_places
  for select to authenticated using (sub_id in (select id from public.subs where user_id = (select auth.uid())));
create policy "Add jobs once approved" on public.sub_places
  for insert to authenticated
  with check (sub_id in (select id from public.subs where user_id = (select auth.uid()) and status = 'approved'));
create policy "Change jobs once approved" on public.sub_places
  for update to authenticated
  using (sub_id in (select id from public.subs where user_id = (select auth.uid()) and status = 'approved'))
  with check (sub_id in (select id from public.subs where user_id = (select auth.uid()) and status = 'approved'));
create policy "Remove jobs once approved" on public.sub_places
  for delete to authenticated
  using (sub_id in (select id from public.subs where user_id = (select auth.uid()) and status = 'approved'));

create policy "Read your own credentials" on public.sub_credentials
  for select to authenticated using (sub_id in (select id from public.subs where user_id = (select auth.uid())));
create policy "Add credentials once approved" on public.sub_credentials
  for insert to authenticated
  with check (
    (path is null or (storage.foldername(path))[1] = (select auth.uid())::text)
    and sub_id in (select id from public.subs where user_id = (select auth.uid()) and status = 'approved')
  );
create policy "Remove credentials once approved" on public.sub_credentials
  for delete to authenticated
  using (sub_id in (select id from public.subs where user_id = (select auth.uid()) and status = 'approved'));

create policy "Read who you asked to vouch" on public.sub_vouches
  for select to authenticated
  using (place_id in (
    select p.id from public.sub_places p join public.subs s on s.id = p.sub_id where s.user_id = (select auth.uid())
  ));

create policy "Admins read jobs" on public.sub_places
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read credentials" on public.sub_credentials
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read who was asked to vouch" on public.sub_vouches
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read what they said" on public.sub_vouch_answers
  for select to authenticated using ((select private.is_admin()));

-- Files ----------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sub-credentials', 'sub-credentials', false, 15728640, array['image/jpeg', 'image/png', 'application/pdf']);

create policy "Upload your own credentials once approved" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'sub-credentials'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.subs where user_id = (select auth.uid()) and status = 'approved')
  );
create policy "Read your own credential files" on storage.objects
  for select to authenticated
  using (bucket_id = 'sub-credentials' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Delete the row first, then the file.
create policy "Delete your own unused credential files" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'sub-credentials'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (select 1 from public.sub_credentials c where c.path = objects.name)
  );
create policy "Admins read credential files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'sub-credentials'
    and (select private.is_admin())
    and exists (select 1 from public.sub_credentials c where c.path = objects.name)
  );

-- Deleting on time --------------------------------------------------------------------------------

-- Same rules as before, now for three buckets. A credential only has a date of its own.
create or replace function public.documents_to_purge() returns table (document_id uuid, bucket text, path text, forget boolean)
language sql stable set search_path = '' as $$
  with files as (
    select d.id, 'school-documents' as bucket, d.path, d.delete_after, d.uploaded_at, s.status, s.updated_at
    from public.school_documents d join public.schools s on s.id = d.school_id
    where d.path is not null
    union all
    select d.id, 'sub-documents', d.path, d.delete_after, d.uploaded_at, s.status, s.updated_at
    from public.sub_documents d join public.subs s on s.id = d.sub_id
    where d.path is not null
    union all
    select c.id, 'sub-credentials', c.path, c.delete_after, c.uploaded_at, null, null
    from public.sub_credentials c
    where c.path is not null
  )
  select id, bucket, path, false from files where delete_after <= now()
  union all
  select id, bucket, path, true from files
  where (status in ('draft', 'needs_more') or (bucket = 'sub-documents' and status = 'waitlist'))
    and greatest(updated_at, uploaded_at) < now() - interval '30 days'
  union all
  select null, o.bucket_id, o.name, true
  from storage.objects o
  where o.bucket_id in ('school-documents', 'sub-documents', 'sub-credentials')
    and o.created_at < now() - interval '1 day'
    and not exists (select 1 from files f where f.bucket = o.bucket_id and f.path = o.name)
  limit 500;
$$;

-- Emails of people who never signed up for anything. A concern keeps its own copy until it is handled.
select cron.schedule('forget-vouch-emails', '50 9 * * *', $$
  update public.sub_vouches set email = null where email is not null and created_at < now() - interval '30 days';
  update public.sub_vouch_answers set person_email = null, phone = null
    where (person_email is not null or phone is not null) and handled_at < now() - interval '30 days';
  delete from private.vouch_sends where created_at < now() - interval '30 days';
$$);
