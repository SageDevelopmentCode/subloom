-- Someone who can't open their email any more gets back in, and someone who still can changes it in Settings.
--
-- Whoever asks is signed out, so the phone holds a secret for its request. Nothing they send is compared with an
-- account while they wait: that would tell a stranger which emails have one, by the answer or by how long it takes.
-- Only our team looks for the account, and only the lost-email function changes an email.
--
-- An email, a phone number or a photo never goes to Discord, in the Activity list or in an error.

-- Tables -------------------------------------------------------------------------------------------

create table public.lost_emails (
  -- Whoever knows the secret has this request. The phone keeps it, and only its hash is here.
  id uuid primary key,
  secret_hash text not null,
  new_email text not null check (new_email = lower(new_email) and new_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' and char_length(new_email) <= 254),
  -- They typed the code we sent there.
  proven_at timestamptz,
  -- What they typed. Someone who does not remember the email gives a phone number.
  old_email text check (char_length(old_email) <= 254),
  old_phone text check (old_phone ~ '^[0-9]{10}$'),
  -- They asked from Settings, on a phone that was still signed in.
  asked_by uuid references public.profiles (id) on delete set null,
  made_at timestamptz not null,
  sent_at timestamptz,
  decide_by timestamptz,
  announced_at timestamptz,
  warned_at timestamptz,
  -- The account our team picked, when the email or the phone did not find it.
  person uuid references public.profiles (id) on delete cascade,
  -- We called and nobody answered.
  unreached_at timestamptz,
  decided_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null,
  answer text check (answer in ('yes', 'no')),
  how text check (how in ('phone', 'video')),
  checks text[] not null default '{}' check (checks <@ array['name', 'selfie', 'talked']),
  constraint lost_emails_sent_is_whole check (sent_at is null or (proven_at is not null and decide_by is not null and (old_email is not null or old_phone is not null))),
  constraint lost_emails_decided check ((decided_at is null) = (answer is null)),
  constraint lost_emails_yes_is_checked check (answer is distinct from 'yes' or (person is not null and how is not null and checks @> array['name', 'selfie', 'talked']))
);
comment on table public.lost_emails is 'Someone asks to get back in with a new email. Unfinished ones go after 3 days, answered ones after 30.';
create index lost_emails_open_idx on public.lost_emails (decide_by) where sent_at is not null and decided_at is null;
create index lost_emails_new_email_idx on public.lost_emails (new_email);
create index lost_emails_person_idx on public.lost_emails (person);
create index lost_emails_asked_by_idx on public.lost_emails (asked_by);
create index lost_emails_decided_by_idx on public.lost_emails (decided_by);

-- The same columns as the other ID photos, so purge-documents and the team's website treat them the same.
create table public.lost_email_photos (
  id uuid primary key default gen_random_uuid(),
  lost_id uuid not null references public.lost_emails (id) on delete cascade,
  kind text not null check (kind in ('id_front', 'selfie')),
  path text unique,
  file_name text,
  size_bytes bigint,
  uploaded_at timestamptz not null,
  delete_after timestamptz,
  unique (lost_id, kind)
);

-- One change of an email, after a yes from our team or by someone in Settings.
create table public.email_changes (
  id uuid primary key default gen_random_uuid(),
  person uuid not null references public.profiles (id) on delete cascade,
  -- Null when they did it in Settings.
  lost_id uuid references public.lost_emails (id) on delete set null,
  old_email text not null,
  new_email text not null,
  made_at timestamptz not null,
  change_at timestamptz not null,
  changed_at timestamptz,
  -- Stays signed in: the phone they changed it on.
  keep_session uuid,
  -- From the link in the warning to the old email.
  key_hash text unique,
  -- "This was not me."
  not_me_at timestamptz,
  -- Our team puts the old email back.
  back_at timestamptz,
  settled_at timestamptz,
  settled_as text check (settled_as in ('stopped', 'back')),
  settled_by uuid references public.profiles (id) on delete set null,
  taken_at timestamptz,
  tries smallint not null default 0,
  constraint email_changes_settled check ((settled_at is null) = (settled_as is null))
);
comment on table public.email_changes is 'Every change of an email. The old one can say "This was not me" until 7 days after. Rows go after 30 days.';
create unique index email_changes_waiting_idx on public.email_changes (person) where changed_at is null and settled_at is null;
create index email_changes_person_idx on public.email_changes (person, made_at desc);
create index email_changes_lost_id_idx on public.email_changes (lost_id);
create index email_changes_settled_by_idx on public.email_changes (settled_by);

-- Emails the lost-email function still has to send. Alerts can't do this: these people are signed out, or it goes to
-- an email that is not theirs any more.
create table private.email_notes (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('got', 'unreached', 'soon', 'done', 'no', 'warning', 'back')),
  address text not null,
  change_id uuid references public.email_changes (id) on delete cascade,
  lost_id uuid references public.lost_emails (id) on delete cascade,
  made_at timestamptz not null,
  taken_at timestamptz,
  tries smallint not null default 0
);
create index email_notes_change_id_idx on private.email_notes (change_id);
create index email_notes_lost_id_idx on private.email_notes (lost_id);

-- Our own codes. A sign-in code would make an empty account for every new email. `about` is a request or a person.
create table private.email_codes (
  id uuid primary key default gen_random_uuid(),
  about uuid not null,
  address_key text not null,
  code_key text not null,
  network_key text,
  made_at timestamptz not null,
  tries smallint not null default 0,
  used_at timestamptz
);
create index email_codes_about_idx on private.email_codes (about, made_at desc);
create index email_codes_address_idx on private.email_codes (address_key, made_at desc);
create index email_codes_made_at_idx on private.email_codes (made_at);

-- Someone in Settings who showed that the email they have now still opens.
create table private.email_swaps (
  person uuid primary key references public.profiles (id) on delete cascade,
  proven_at timestamptz not null,
  new_email text
);

-- A new phone number proves little. Our team sees the one before it.
create table private.phone_changes (
  id uuid primary key default gen_random_uuid(),
  person uuid not null references public.profiles (id) on delete cascade,
  phone text not null,
  at timestamptz not null
);
create index phone_changes_person_idx on private.phone_changes (person, at desc);

-- Small helpers -----------------------------------------------------------------------------------

-- Where the link in the warning opens is up to the function. Without its address in Vault nothing here is offered.
create function private.lost_email_is_on() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets s where s.name = 'lost_email_url' and s.decrypted_secret <> '');
$$;

create function private.hash_key(value text) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(value, 'UTF8')), 'hex'); $$;

-- The old email said "This was not me" after the change, and our team has not decided yet.
create function private.is_frozen(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.email_changes c where c.person = is_frozen.person and c.not_me_at is not null and c.changed_at is not null and c.settled_at is null);
$$;

create function private.is_on_team(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.admins a where a.user_id = person); $$;

-- Who has this email. `used` is false for an account that never sent anything to our team.
create function private.account_at(address text) returns table (person uuid, used boolean)
language sql stable security definer set search_path = '' as $$
  select u.id, private.is_on_team(u.id)
    or exists (select 1 from public.schools h where h.owner_id = u.id and h.status <> 'draft')
    or exists (select 1 from public.subs s where s.user_id = u.id and s.status <> 'draft')
  from auth.users u where lower(u.email) = lower(address);
$$;

create function private.zone_of_person(person uuid) returns text
language sql stable security definer set search_path = '' as $$
  select private.zone_of(coalesce((select h.zip from public.schools h where h.owner_id = person), (select s.zip from public.subs s where s.user_id = person), ''));
$$;

-- "tomorrow at 2:14 PM"
create function private.moment_words(at timestamptz, person uuid) returns text
language sql stable security definer set search_path = '' as $$
  select private.day_words((at at time zone z.zone)::date, z.zone) || ' at ' || to_char(at at time zone z.zone, 'FMHH12:MI AM') from (select private.zone_of_person(person) as zone) z;
$$;

create function private.add_note(kind text, address text, lost uuid, change uuid) returns void
language sql security definer set search_path = '' as $$
  insert into private.email_notes (kind, address, lost_id, change_id, made_at) values (kind, address, lost, change, private.clock());
$$;

-- Codes -----------------------------------------------------------------------------------------------

-- Makes a code and returns it, for the function to email. The limits come first: per request, per email, per network
-- and for everyone together.
create function private.new_code(about uuid, address text, network text) returns text
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  clock timestamptz := private.clock();
  to_key text := private.scramble(lower(address));
  from_key text := private.scramble(coalesce(network, ''));
  code text := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
begin
  -- One at a time, so nobody gets around a limit by asking twice in the same moment.
  perform pg_advisory_xact_lock(hashtext('private.email_codes'));
  -- For each address, so someone who fixes a typo gets a code right away.
  if exists (select 1 from private.email_codes c where c.address_key = to_key and c.made_at > clock - interval '50 seconds') then
    raise exception 'A code was sent a moment ago.' using errcode = 'P0001', hint = 'code_too_soon';
  end if;
  if (select count(*) from private.email_codes c where c.made_at > clock - interval '1 hour') >= 200 then
    raise exception 'Too many codes for everyone together.' using errcode = 'P0001', hint = 'too_many_codes_all';
  end if;
  if (select count(*) from private.email_codes c where c.about = about and c.made_at > clock - interval '1 day') >= 8
    or (select count(*) from private.email_codes c where c.address_key = to_key and c.made_at > clock - interval '1 day') >= 6
    or (select count(*) from private.email_codes c where c.network_key = from_key and c.made_at > clock - interval '1 hour') >= 15
  then
    raise exception 'Too many codes.' using errcode = 'P0001', hint = 'too_many_codes';
  end if;
  insert into private.email_codes (about, address_key, code_key, network_key, made_at)
  values (about, to_key, private.scramble(about || ':' || lower(address) || ':' || code), from_key, clock);
  return code;
end;
$$;

-- 'right', 'wrong' or 'old'. Never an error for a wrong one: that would undo the count of the tries.
create function private.try_code(about uuid, address text, code text) returns text
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  newest private.email_codes;
begin
  select * into newest from private.email_codes c where c.about = about and c.address_key = private.scramble(lower(address)) order by c.made_at desc limit 1 for update;
  if newest.id is null or newest.used_at is not null or newest.tries >= 5 or newest.made_at <= private.clock() - interval '10 minutes' then return 'old'; end if;
  if newest.code_key is distinct from private.scramble(about || ':' || lower(address) || ':' || coalesce(code, '')) then
    update private.email_codes c set tries = c.tries + 1 where c.id = newest.id;
    return 'wrong';
  end if;
  update private.email_codes c set used_at = private.clock() where c.id = newest.id;
  return 'right';
end;
$$;

-- Asking to get back in ----------------------------------------------------------------------------------
-- Only the lost-email function calls these. It has no more to go by than the id and the secret on the phone.

create function private.lost_of(request uuid, secret text) returns public.lost_emails
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.lost_emails;
begin
  select * into current from public.lost_emails l where l.id = request and l.secret_hash = private.hash_key(secret) for update;
  if current.id is null then
    raise exception 'There is no such request.' using errcode = 'P0001', hint = 'back_in_gone';
  end if;
  return current;
end;
$$;

-- Starts a request, or changes the new email of one that is not sent yet. Returns the code to email.
create function public.start_lost_email(request uuid, secret text, new_email text, network text, asked_by uuid) returns text
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  address text := lower(btrim(coalesce(new_email, '')));
  current public.lost_emails;
begin
  if not private.lost_email_is_on() then
    raise exception 'This is not open yet.' using errcode = 'P0001', hint = 'back_in_off';
  end if;
  if address !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' or char_length(address) > 254 then
    raise exception 'That is not an email.' using errcode = 'P0001', hint = 'bad_email';
  end if;
  if char_length(coalesce(secret, '')) < 40 then
    raise exception 'The secret is too short.' using errcode = 'P0001', hint = 'back_in_gone';
  end if;
  select * into current from public.lost_emails l where l.id = request for update;
  if current.id is null then
    insert into public.lost_emails (id, secret_hash, new_email, asked_by, made_at) values (request, private.hash_key(secret), address, asked_by, private.clock());
  elsif current.secret_hash <> private.hash_key(secret) or current.sent_at is not null then
    raise exception 'There is no such request.' using errcode = 'P0001', hint = 'back_in_gone';
  else
    update public.lost_emails l set new_email = address, proven_at = case when l.new_email = address then l.proven_at end where l.id = request;
  end if;
  return private.new_code(request, address, network);
end;
$$;

-- `next` is what follows a right code: 'photos', 'has_account' for an email that is in use, 'open' when a request with
-- this email is waiting already, which this phone then follows, or 'too_many'. They own the email, so they may know.
create function public.prove_lost_email(request uuid, secret text, code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.lost_emails := private.lost_of(request, secret);
  said text;
  other uuid;
  taken record;
begin
  if current.sent_at is not null then return jsonb_build_object('said', 'right', 'next', 'open', 'request', request); end if;
  said := private.try_code(request, current.new_email, code);
  if said <> 'right' then return jsonb_build_object('said', said); end if;

  select l.id into other from public.lost_emails l
  where l.new_email = current.new_email and l.id <> request and l.sent_at is not null
    and (l.decided_at is null or exists (select 1 from public.email_changes c where c.lost_id = l.id and c.changed_at is null and c.settled_at is null and c.not_me_at is null))
  order by l.sent_at desc limit 1;
  if other is not null then
    delete from public.lost_emails l where l.id = request;
    update public.lost_emails l set secret_hash = private.hash_key(secret) where l.id = other;
    return jsonb_build_object('said', said, 'next', 'open', 'request', other);
  end if;

  select * into taken from private.account_at(current.new_email);
  if taken.used then return jsonb_build_object('said', said, 'next', 'has_account'); end if;
  if (select count(*) from public.lost_emails l where l.new_email = current.new_email and l.sent_at > private.clock() - interval '30 days') >= 3 then
    return jsonb_build_object('said', said, 'next', 'too_many');
  end if;
  update public.lost_emails l set proven_at = private.clock() where l.id = request;
  -- Someone who was locked out may have started again with this email.
  return jsonb_build_object('said', said, 'next', 'photos', 'unfinished', taken.person is not null and exists (select 1 from public.profiles p where p.id = taken.person and p.role is not null));
end;
$$;

-- Where the function lets the phone put a photo. Nothing arrives here before the new email is proven.
create function public.lost_email_photo(request uuid, secret text, kind text) returns text
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.lost_emails := private.lost_of(request, secret);
  place text := request || '/' || kind || '-' || encode(extensions.gen_random_bytes(12), 'hex') || '.jpg';
begin
  if current.proven_at is null or current.sent_at is not null or kind is null or kind not in ('id_front', 'selfie') then
    raise exception 'There is no such request.' using errcode = 'P0001', hint = 'back_in_gone';
  end if;
  if (select count(*) from storage.objects o where o.bucket_id = 'lost-email' and (storage.foldername(o.name))[1] = request::text) >= 20 then
    raise exception 'Too many photos.' using errcode = 'P0001', hint = 'too_many_photos';
  end if;
  insert into public.lost_email_photos (lost_id, kind, path, uploaded_at) values (request, kind, place, private.clock())
  on conflict on constraint lost_email_photos_lost_id_kind_key do update set path = excluded.path, uploaded_at = excluded.uploaded_at;
  return place;
end;
$$;

-- Sends it to our team. What they typed is only written down here.
create function public.send_lost_email(request uuid, secret text, old_email text, old_phone text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.lost_emails := private.lost_of(request, secret);
  was text := nullif(lower(btrim(coalesce(old_email, ''))), '');
  digits text := right(regexp_replace(coalesce(old_phone, ''), '\D', '', 'g'), 10);
begin
  -- The first try arrived, and only its answer got lost.
  if current.sent_at is not null then return; end if;
  if current.proven_at is null or (was is null and char_length(digits) < 10)
    or (select count(*) from public.lost_email_photos f join storage.objects o on o.bucket_id = 'lost-email' and o.name = f.path where f.lost_id = request) < 2
  then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  if was = current.new_email then
    raise exception 'Both emails are the same.' using errcode = 'P0001', hint = 'same_email';
  end if;
  update public.lost_emails l
  set old_email = left(was, 254), old_phone = nullif(case when char_length(digits) = 10 then digits end, ''), sent_at = private.clock(), decide_by = private.clock() + interval '1 day'
  where l.id = request;
  perform private.add_note('got', current.new_email, request, null);
end;
$$;

-- Where it stands, for the phone that sent it. A stopped one looks the same as a no.
create function public.look_lost_email(request uuid, secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.lost_emails := private.lost_of(request, secret);
  change public.email_changes;
begin
  select * into change from public.email_changes c where c.lost_id = request order by c.made_at desc limit 1;
  return jsonb_build_object(
    'state', case
      when current.sent_at is null then 'draft'
      when current.decided_at is null then case when current.unreached_at is null then 'waiting' else 'unreached' end
      when current.answer = 'no' or change.id is null or change.not_me_at is not null or change.settled_at is not null then 'no'
      when change.changed_at is not null then 'done'
      else 'soon'
    end,
    'now', private.clock(), 'new_email', current.new_email, 'proven', current.proven_at is not null,
    'photos', (select coalesce(jsonb_agg(f.kind order by f.kind), '[]') from public.lost_email_photos f join storage.objects o on o.bucket_id = 'lost-email' and o.name = f.path where f.lost_id = request),
    'sent_at', current.sent_at, 'decide_by', current.decide_by, 'unreached_at', current.unreached_at, 'decided_at', current.decided_at, 'change_at', change.change_at
  );
end;
$$;

-- For the code screen: whether to offer it at all.
create function private.can_get_back() returns boolean
language sql stable security definer set search_path = '' as $$ select private.lost_email_is_on(); $$;

-- Changing it in Settings -----------------------------------------------------------------------------

create function private.may_swap(person uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not private.lost_email_is_on() then
    raise exception 'This is not open yet.' using errcode = 'P0001', hint = 'back_in_off';
  end if;
  if private.is_on_team(person) then
    raise exception 'The team changes its own emails by hand.' using errcode = 'P0001', hint = 'team_email';
  end if;
  if private.is_frozen(person) or exists (select 1 from public.email_changes c where c.person = person and c.changed_at is null and c.settled_at is null) then
    raise exception 'A change is waiting already.' using errcode = 'P0001', hint = 'change_waiting';
  end if;
end;
$$;

-- A code to the email they have now.
create function public.start_swap(person uuid, network text) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  address text := (select lower(u.email) from auth.users u where u.id = person);
begin
  perform private.may_swap(person);
  return jsonb_build_object('address', address, 'code', private.new_code(person, address, network));
end;
$$;

create function public.prove_swap(person uuid, code text) returns text
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  said text := private.try_code(person, (select lower(u.email) from auth.users u where u.id = person), code);
begin
  if said = 'right' then
    insert into private.email_swaps (person, proven_at) values (person, private.clock())
    on conflict on constraint email_swaps_pkey do update set proven_at = excluded.proven_at, new_email = null;
  end if;
  return said;
end;
$$;

-- A code to the new one. Half an hour after the first code they start over.
create function public.swap_to(person uuid, new_email text, network text) returns text
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  address text := lower(btrim(coalesce(new_email, '')));
begin
  perform private.may_swap(person);
  if address !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' or char_length(address) > 254 then
    raise exception 'That is not an email.' using errcode = 'P0001', hint = 'bad_email';
  end if;
  if address = (select lower(u.email) from auth.users u where u.id = person) then
    raise exception 'Both emails are the same.' using errcode = 'P0001', hint = 'same_email';
  end if;
  update private.email_swaps s set new_email = address where s.person = person and s.proven_at > private.clock() - interval '30 minutes';
  if not found then
    raise exception 'The first code is too old.' using errcode = 'P0001', hint = 'swap_again';
  end if;
  -- `about` differs, so the wait after the first code does not count here.
  return private.new_code(private.swap_id(person), address, network);
end;
$$;

-- The second code of a change, so the two never mix.
create function private.swap_id(person uuid) returns uuid
language sql immutable set search_path = '' as $$ select md5(person || ':swap')::uuid; $$;

create function public.finish_swap(person uuid, code text, keep uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  swap private.email_swaps;
  said text;
  change uuid;
  was text := (select lower(u.email) from auth.users u where u.id = person);
begin
  perform private.may_swap(person);
  select * into swap from private.email_swaps s where s.person = person for update;
  if swap.new_email is null or swap.proven_at <= private.clock() - interval '40 minutes' then
    raise exception 'The first code is too old.' using errcode = 'P0001', hint = 'swap_again';
  end if;
  said := private.try_code(private.swap_id(person), swap.new_email, code);
  if said <> 'right' then return jsonb_build_object('said', said); end if;
  if (select a.used from private.account_at(swap.new_email) a) then return jsonb_build_object('said', said, 'next', 'has_account'); end if;
  insert into public.email_changes (person, old_email, new_email, made_at, change_at, keep_session)
  values (person, was, swap.new_email, private.clock(), private.clock(), keep) returning id into change;
  perform private.add_note('warning', was, null, change);
  delete from private.email_swaps s where s.person = person;
  return jsonb_build_object('said', said, 'next', 'changing', 'change', change);
end;
$$;

create function public.swap_is_done(change uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce((select c.changed_at is not null from public.email_changes c where c.id = change), false); $$;

-- What the function sends and changes ---------------------------------------------------------------------

-- Taking one hides it for two minutes, so two runs at once never do it twice.
create function public.take_email_notes() returns table (id uuid, kind text, address text, change_id uuid, name text, at_words text, changed boolean, by_team boolean, tries smallint)
language sql security definer set search_path = '' as $$
  with due as (
    select n.id from private.email_notes n
    where n.tries < 5 and (n.taken_at is null or n.taken_at < private.clock() - interval '2 minutes')
    order by n.kind = 'warning' desc, n.made_at limit 50 for update skip locked
  ), taken as (
    update private.email_notes n set taken_at = private.clock(), tries = n.tries + 1 from due where n.id = due.id returning n.*
  )
  -- Until it is sure who they are, no name goes to the new email.
  select t.id, t.kind, t.address, t.change_id, case when t.kind in ('warning', 'done', 'back') then private.first_name(p.full_name) end,
    case when t.kind in ('warning', 'soon') then private.moment_words(c.change_at, c.person) end,
    c.changed_at is not null or c.change_at <= private.clock(), c.lost_id is not null, t.tries
  from taken t left join public.email_changes c on c.id = t.change_id left join public.profiles p on p.id = c.person;
$$;

create function public.email_note_sent(note uuid) returns void
language sql security definer set search_path = '' as $$ delete from private.email_notes n where n.id = note; $$;

-- The key in the link of the warning. Only its hash is kept, so each try makes a new one.
create function public.save_warning_key(change uuid, key text) returns void
language sql security definer set search_path = '' as $$ update public.email_changes c set key_hash = private.hash_key(key) where c.id = change; $$;

-- Which emails to change now. The warning goes out first. `drop_person` is an empty account that has the new email.
create function public.take_email_changes() returns table (id uuid, person uuid, address text, back boolean, drop_person uuid, tries smallint)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  clock timestamptz := private.clock();
  one record;
begin
  -- Somebody made a real account with the new email in the meantime. Our team looks again.
  for one in
    select c.id, c.lost_id from public.email_changes c join lateral private.account_at(c.new_email) a on a.used and a.person <> c.person
    where c.changed_at is null and c.settled_at is null and c.not_me_at is null for update of c
  loop
    update public.email_changes c set settled_at = clock, settled_as = 'stopped' where c.id = one.id;
    update public.lost_emails l set decided_at = null, decided_by = null, answer = null, announced_at = null, warned_at = null, decide_by = clock + interval '1 day' where l.id = one.lost_id;
  end loop;

  return query
  with due as (
    select c.id from public.email_changes c
    where c.settled_at is null and (c.taken_at is null or c.taken_at < clock - interval '2 minutes')
      and (
        (c.back_at is not null)
        or (c.changed_at is null and c.not_me_at is null and c.change_at <= clock
          and not exists (select 1 from private.email_notes n where n.change_id = c.id and n.kind = 'warning' and n.tries < 5))
      )
    order by c.change_at limit 20 for update skip locked
  ), taken as (
    update public.email_changes c set taken_at = clock, tries = least(c.tries + 1, 1000) from due where c.id = due.id returning c.*
  )
  select t.id, t.person, a.address, t.back_at is not null, (select x.person from private.account_at(a.address) x where x.person <> t.person and not x.used), t.tries
  from taken t, lateral (select case when t.back_at is not null then t.old_email else t.new_email end as address) a;
end;
$$;

-- What goes along with an email: open invites, and knowing someone again whom we paused or took off.
create function private.move_email(person uuid, was text, now_at text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  update public.known_invites i set email = lower(now_at)
  where i.email = lower(was) and i.ended_at is null and i.claimed_at is null
    and not exists (select 1 from public.known_invites o where o.school_id = i.school_id and o.email = lower(now_at) and o.ended_at is null);
  perform private.claim_known_invites(s.id) from public.subs s where s.user_id = person and s.status = 'approved';
  -- The row with the old email stays, so both are noticed.
  insert into private.known_people (person, name, email_key, phone_key, why, at)
  select k.person, k.name, private.scramble(lower(now_at)), k.phone_key, k.why, k.at
  from (select * from private.known_people n where n.person = person order by n.why = 'off' desc, n.at desc limit 1) k
  where not exists (select 1 from private.known_people n where n.person = person and n.email_key = private.scramble(lower(now_at)));
exception when others then
  -- Someone who gets back in must never be stopped by an invite.
  raise warning 'Could not move what goes with an email: %', sqlerrm;
  perform private.report_error('functions', 'moving invites to a new email', sqlerrm, sqlstate, null, null, null, false);
end;
$$;

-- Nobody signs in to it, and every phone is signed out. Booked days stay.
create function private.sign_out_phones(person uuid, keep uuid) returns void
language sql security definer set search_path = '' as $$
  delete from auth.sessions s where s.user_id = person and s.id is distinct from keep;
  delete from public.devices d where d.user_id = person;
  -- Phones that are open look again, and find out right away.
  select realtime.send('{}'::jsonb, 'account', 'person:' || person, true);
$$;
create function private.freeze(person uuid) returns void
language sql security definer set search_path = '' as $$
  update auth.users u set banned_until = now() + interval '100 years' where u.id = person;
  select private.sign_out_phones(person, null);
$$;

-- The function changed the email. All that follows from it happens at once.
create function public.email_was_changed(change uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.email_changes;
begin
  select * into current from public.email_changes c where c.id = change for update;
  if current.id is null or current.settled_at is not null then return; end if;
  if (select lower(u.email) from auth.users u where u.id = current.person) is distinct from (case when current.back_at is not null then lower(current.old_email) else lower(current.new_email) end) then
    raise exception 'The email is not changed yet.' using errcode = 'P0001';
  end if;

  if current.back_at is not null then
    update auth.users u set banned_until = null where u.id = current.person;
    perform private.sign_out_phones(current.person, null);
    update public.email_changes c set settled_at = private.clock(), settled_as = 'back', taken_at = null where c.id = change;
    perform private.move_email(current.person, current.new_email, current.old_email);
    perform private.add_note('back', current.old_email, null, change);
    return;
  end if;

  if current.changed_at is not null then return; end if;
  update public.email_changes c set changed_at = private.clock(), taken_at = null where c.id = change;
  perform private.sign_out_phones(current.person, current.keep_session);
  perform private.move_email(current.person, current.old_email, current.new_email);
  -- "This was not me" came while it was changing.
  if current.not_me_at is not null then
    perform private.freeze(current.person);
  elsif current.lost_id is not null then
    perform private.add_note('done', current.new_email, current.lost_id, change);
  end if;
end;
$$;

-- "This was not me" ------------------------------------------------------------------------------------

create function private.change_of(key text) returns public.email_changes
language sql stable security definer set search_path = '' as $$
  select c from public.email_changes c
  where c.key_hash = private.hash_key(key) and (c.changed_at is null or c.changed_at > private.clock() - interval '7 days');
$$;

-- Only looks. Email scanners open links too.
create function private.not_me_page(key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('state', case
    when c.id is null then 'gone'
    when c.settled_as = 'back' then 'back'
    when c.settled_at is not null or (c.not_me_at is not null and c.changed_at is null) then 'stopped'
    when c.not_me_at is not null then 'frozen'
    when c.changed_at is null then 'before' else 'after' end)
  from (select 1) once left join lateral private.change_of(key) c on true;
$$;

create function private.not_me(key text) returns text
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.email_changes;
begin
  select * into current from public.email_changes c where c.id = (private.change_of(key)).id for update;
  if current.id is null then return 'gone'; end if;
  if current.not_me_at is null and current.settled_at is null then
    update public.email_changes c set not_me_at = private.clock() where c.id = current.id returning * into current;
    if current.changed_at is not null then perform private.freeze(current.person); end if;
    if current.lost_id is not null then perform private.add_note('no', current.new_email, current.lost_id, current.id); end if;
    perform private.tell_team('Someone says a new email was not them. Call them now.', '/not-me/' || current.id, true);
  end if;
  return private.not_me_page(key) ->> 'state';
end;
$$;

-- Our team ---------------------------------------------------------------------------------------------

-- The account this is about. A wrong one is never picked silently: a phone number of two people finds nobody.
create function private.lost_match(l public.lost_emails) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(l.person, l.asked_by, (select u.id from auth.users u where lower(u.email) = l.old_email),
    -- Someone else may have changed it in Settings. Then this is the one they still know.
    (select c.person from public.email_changes c where c.old_email = l.old_email and c.changed_at is not null and c.settled_at is null order by c.changed_at desc limit 1),
    (select (array_agg(p.id))[1] from public.profiles p where right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 10) = l.old_phone having count(*) = 1));
$$;

-- When they are next needed, while it is soon or going on.
create function private.next_booked(person uuid) returns public.shifts
language sql stable security definer set search_path = '' as $$
  select x from public.shifts x
  where x.status = 'booked' and x.ends_at > private.clock() and x.left_at is null
    and (x.sub_id = (select s.id from public.subs s where s.user_id = person) or x.school_id = (select h.id from public.schools h where h.owner_id = person))
  order by x.starts_at limit 1;
$$;

create function private.waiting_lost_emails() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_team();
  return coalesce((
    select jsonb_agg(w.one order by w.one ->> 'since') from (
      select jsonb_build_object('kind', 'lost', 'id', l.id, 'name', p.full_name, 'since', l.sent_at, 'decide_by', l.decide_by, 'unreached', l.unreached_at is not null,
        'booked', (select x.starts_at from private.next_booked(p.id) x where x.starts_at < private.clock() + interval '2 days')) as one
      from public.lost_emails l left join public.profiles p on p.id = private.lost_match(l)
      where l.sent_at is not null and l.decided_at is null
      union all
      select jsonb_build_object('kind', 'not_me', 'id', c.id, 'name', p.full_name, 'since', c.not_me_at, 'changed', c.changed_at is not null)
      from public.email_changes c join public.profiles p on p.id = c.person
      where c.not_me_at is not null and c.settled_at is null and c.back_at is null
    ) w
  ), '[]');
end;
$$;

-- What our team needs to know someone by. The questions they can ask on the phone come from the bench and the days.
create function private.account_facts(person uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'name', p.full_name, 'side', p.role, 'page_id', coalesce(h.id, s.id), 'place', h.name, 'status', coalesce(h.status, s.status), 'email', u.email, 'phone', p.phone, 'zone', private.zone_of_person(p.id),
    'phone_before', (select jsonb_build_object('phone', c.phone, 'at', c.at) from private.phone_changes c where c.person = p.id and c.at > private.clock() - interval '30 days' order by c.at limit 1),
    'email_before', (select jsonb_build_object('email', c.old_email, 'at', c.changed_at) from public.email_changes c where c.person = p.id and c.changed_at is not null and c.settled_at is null order by c.changed_at desc limit 1),
    'joined_at', p.created_at, 'last_sign_in', u.last_sign_in_at, 'paused', private.is_held(p.id), 'on_team', private.is_on_team(p.id),
    'bench', coalesce((
      select jsonb_agg(b.name) from (
        select case when h.id is not null then o.full_name else k.name end as name
        from public.matches m join public.schools k on k.id = m.school_id join public.subs t on t.id = m.sub_id join public.profiles o on o.id = t.user_id
        where m.status = 'bench' and (m.school_id = h.id or m.sub_id = s.id) order by m.benched_at limit 5
      ) b
    ), '[]'),
    'last_day', (
      select jsonb_build_object('starts_at', x.starts_at, 'with', case when h.id is not null then private.name_of_sub(x.sub_id) else k.name end)
      from public.shifts x join public.schools k on k.id = x.school_id
      where x.status = 'booked' and x.starts_at <= private.clock() and (x.school_id = h.id or x.sub_id = s.id) order by x.starts_at desc limit 1
    ),
    'next_day', (select jsonb_build_object('starts_at', x.starts_at, 'with', case when h.id is not null then private.name_of_sub(x.sub_id) else k.name end) from private.next_booked(p.id) x join public.schools k on k.id = x.school_id where x.id is not null)
  )
  from public.profiles p join auth.users u on u.id = p.id left join public.schools h on h.owner_id = p.id left join public.subs s on s.user_id = p.id and h.id is null
  where p.id = person;
$$;

create function private.open_lost_email(request uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.lost_emails;
  who uuid;
begin
  perform private.need_team();
  select * into current from public.lost_emails l where l.id = request and l.sent_at is not null;
  if current.id is null then return null; end if;
  who := private.lost_match(current);
  return jsonb_build_object(
    'id', current.id, 'sent_at', current.sent_at, 'decide_by', current.decide_by, 'new_email', current.new_email, 'old_email', current.old_email, 'old_phone', current.old_phone,
    'signed_in', current.asked_by is not null and current.asked_by = who, 'unreached_at', current.unreached_at, 'decided_at', current.decided_at, 'answer', current.answer, 'how', current.how, 'checks', to_jsonb(current.checks),
    'photos', (select coalesce(jsonb_object_agg(f.kind, f.id) filter (where f.path is not null), '{}') from public.lost_email_photos f where f.lost_id = request),
    'account', private.account_facts(who),
    'change', (select jsonb_build_object('id', c.id, 'change_at', c.change_at, 'changed_at', c.changed_at, 'not_me_at', c.not_me_at, 'settled_as', c.settled_as) from public.email_changes c where c.lost_id = request order by c.made_at desc limit 1),
    -- About the same account, or for the same new email.
    'earlier', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'at', l.sent_at, 'answer', l.answer) order by l.sent_at desc), '[]') from public.lost_emails l
      where l.id <> request and l.sent_at is not null and (l.new_email = current.new_email or (who is not null and private.lost_match(l) = who)))
  );
end;
$$;

-- By email, phone number or name, for when what they typed found nobody.
create function private.find_accounts(words text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  said text := lower(btrim(coalesce(words, '')));
  digits text := right(regexp_replace(coalesce(words, ''), '\D', '', 'g'), 10);
begin
  perform private.need_team();
  if char_length(said) < 3 then return '[]'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.full_name, 'side', f.role, 'place', f.place, 'email', f.email, 'phone', f.phone)) from (
      select p.id, p.full_name, p.role, p.phone, u.email, coalesce(h.name, s.zip) as place
      from public.profiles p join auth.users u on u.id = p.id left join public.schools h on h.owner_id = p.id left join public.subs s on s.user_id = p.id
      where not private.is_on_team(p.id) and (h.id is not null or s.id is not null)
        and (position(said in lower(coalesce(p.full_name, ''))) > 0 or position(said in lower(u.email)) > 0
          or (char_length(digits) >= 7 and position(digits in regexp_replace(coalesce(p.phone, ''), '\D', '', 'g')) > 0))
      order by p.full_name, p.id limit 8
    ) f
  ), '[]');
end;
$$;

create function private.hold_lost(request uuid) returns public.lost_emails
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.lost_emails;
begin
  perform private.need_team();
  select * into current from public.lost_emails l where l.id = request and l.sent_at is not null for update;
  if current.id is null or current.decided_at is not null then
    raise exception 'Someone answered this already.' using errcode = 'P0001', hint = 'changed';
  end if;
  return current;
end;
$$;

create function private.pick_account(request uuid, person uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.lost_emails := private.hold_lost(request);
begin
  if private.is_on_team(person) then
    raise exception 'The team changes its own emails by hand.' using errcode = 'P0001', hint = 'team_email';
  end if;
  update public.lost_emails l set person = person where l.id = current.id;
end;
$$;

-- `answer` is 'yes', 'no' or 'unreached'. `seen` is the account on the page, so nobody says yes to another one.
create function private.decide_lost_email(request uuid, seen uuid, answer text, how text, checks text[]) returns text
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.lost_emails := private.hold_lost(request);
  clock timestamptz := private.clock();
  who uuid := private.lost_match(current);
  was text;
  at timestamptz;
  change uuid;
begin
  if who is distinct from seen then
    raise exception 'This is about another account now.' using errcode = 'P0001', hint = 'changed';
  end if;

  if answer = 'unreached' then
    update public.lost_emails l set unreached_at = clock, person = who, decide_by = clock + interval '1 day', warned_at = null where l.id = request;
    perform private.add_note('unreached', current.new_email, request, null);
    return 'unreached';
  end if;

  if answer = 'no' then
    update public.lost_emails l set decided_at = clock, decided_by = (select auth.uid()), answer = 'no', person = who where l.id = request;
    update public.lost_email_photos f set delete_after = clock + interval '7 days' where f.lost_id = request;
    perform private.add_note('no', current.new_email, request, null);
    return 'no';
  end if;

  if answer is distinct from 'yes' or who is null or how is null or how not in ('phone', 'video') or not coalesce(checks, '{}') @> array['name', 'selfie', 'talked'] then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  if private.is_on_team(who) then
    raise exception 'The team changes its own emails by hand.' using errcode = 'P0001', hint = 'team_email';
  end if;
  if (select a.used from private.account_at(current.new_email) a) then
    raise exception 'The new email is in use.' using errcode = 'P0001', hint = 'email_taken';
  end if;
  if private.is_frozen(who) or exists (select 1 from public.email_changes c where c.person = who and c.changed_at is null and c.settled_at is null) then
    raise exception 'A change is waiting already.' using errcode = 'P0001', hint = 'change_waiting';
  end if;

  select lower(u.email) into was from auth.users u where u.id = who;
  -- Right away only after a call to a number that was there before all this.
  at := case when how = 'phone' and (select p.phone from public.profiles p where p.id = who) is not null
      and not exists (select 1 from private.phone_changes c where c.person = who and c.at > clock - interval '30 days')
    then clock else clock + interval '24 hours' end;
  update public.lost_emails l set decided_at = clock, decided_by = (select auth.uid()), answer = 'yes', person = who, how = how, checks = checks where l.id = request;
  update public.lost_email_photos f set delete_after = clock + interval '7 days' where f.lost_id = request;
  insert into public.email_changes (person, lost_id, old_email, new_email, made_at, change_at) values (who, request, was, current.new_email, clock, at) returning id into change;
  perform private.add_note('warning', was, request, change);
  if at > clock then perform private.add_note('soon', current.new_email, request, change); end if;
  return case when at > clock then 'soon' else 'yes' end;
end;
$$;

create function private.open_not_me(change uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  perform private.need_team();
  return (
    select jsonb_build_object('id', c.id, 'lost_id', c.lost_id, 'made_at', c.made_at, 'changed_at', c.changed_at, 'not_me_at', c.not_me_at, 'back_at', c.back_at, 'settled_at', c.settled_at, 'settled_as', c.settled_as,
      'old_email', c.old_email, 'new_email', c.new_email, 'account', private.account_facts(c.person))
    from public.email_changes c where c.id = change and (c.not_me_at is not null or c.settled_at is not null)
  );
end;
$$;

-- 'back': it was not them. 'keep': the warning was a mistake, and the new email is right.
create function private.settle_not_me(change uuid, answer text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.email_changes;
begin
  perform private.need_team();
  select * into current from public.email_changes c where c.id = change for update;
  if current.id is null or current.not_me_at is null or current.settled_at is not null or current.back_at is not null then
    raise exception 'Someone answered this already.' using errcode = 'P0001', hint = 'changed';
  end if;
  if answer = 'keep' then
    -- The link has done its work.
    update public.email_changes c set not_me_at = null, key_hash = null, change_at = least(c.change_at, private.clock()), taken_at = null where c.id = change;
    if current.changed_at is not null then update auth.users u set banned_until = null where u.id = current.person; end if;
  elsif answer = 'back' and current.changed_at is null then
    update public.email_changes c set settled_at = private.clock(), settled_as = 'stopped', settled_by = (select auth.uid()) where c.id = change;
  elsif answer = 'back' then
    if (select a.used from private.account_at(current.old_email) a where a.person <> current.person) then
      raise exception 'The old email is in use.' using errcode = 'P0001', hint = 'email_taken';
    end if;
    update public.email_changes c set back_at = private.clock(), settled_by = (select auth.uid()), taken_at = null, tries = 0 where c.id = change;
  else
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  perform private.call_lost_email();
end;
$$;

-- Every minute -------------------------------------------------------------------------------------------

create function private.call_lost_email() returns void
language plpgsql security definer set search_path = '' as $$
declare
  url text;
  secret text;
begin
  select decrypted_secret into url from vault.decrypted_secrets where name = 'lost_email_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'lost_email_secret';
  if coalesce(url, '') = '' or coalesce(secret, '') = '' then return; end if;
  perform net.http_post(url := url, headers := jsonb_build_object('Content-Type', 'application/json', 'x-lost-email-secret', secret), body := '{"do": "work"}'::jsonb, timeout_milliseconds := 30000);
end;
$$;

create function private.send_new_notes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.call_lost_email();
  return null;
exception when others then
  -- The job that runs each minute tries again.
  raise warning 'Could not send a note: %', sqlerrm;
  return null;
end;
$$;
create trigger send_new_notes after insert on private.email_notes for each statement execute function private.send_new_notes();

-- Our team hears about a request here and not when it is sent: looking for a booked day takes longer for a real account.
create function private.tend_lost_emails() returns void
language plpgsql security definer set search_path = '' as $$
declare
  clock timestamptz := private.clock();
  one record;
begin
  for one in
    update public.lost_emails l set announced_at = clock where l.sent_at is not null and l.decided_at is null and l.announced_at is null
    returning l.id, exists (select 1 from private.next_booked(private.lost_match(l)) x where x.starts_at < clock + interval '2 days') as soon
  loop
    perform private.tell_team(case when one.soon then 'Someone lost their email and has a day booked soon' else 'Someone lost their email' end, '/lost/' || one.id, one.soon);
  end loop;
  for one in
    update public.lost_emails l set warned_at = clock where l.sent_at is not null and l.decided_at is null and l.warned_at is null and l.decide_by <= clock + interval '6 hours' returning l.id
  loop
    perform private.tell_team('Answer this lost email within 6 hours. We promised.', '/lost/' || one.id, true);
  end loop;
  if exists (select 1 from private.email_notes n where n.tries < 5)
    or exists (select 1 from public.email_changes c where c.settled_at is null and (c.back_at is not null or (c.changed_at is null and c.not_me_at is null and c.change_at <= clock)))
  then perform private.call_lost_email(); end if;
exception when others then
  raise warning 'Could not look after the lost emails: %', sqlerrm;
  perform private.report_error('functions', 'looking after the lost emails', sqlerrm, sqlstate, null, null, null, false);
end;
$$;

create function private.forget_lost_emails() returns void
language sql security definer set search_path = '' as $$
  delete from public.lost_emails l where (l.sent_at is null and l.made_at < private.clock() - interval '3 days') or l.decided_at < private.clock() - interval '30 days';
  delete from public.email_changes c where coalesce(c.settled_at, c.changed_at) < private.clock() - interval '30 days' and (c.not_me_at is null or c.settled_at is not null);
  delete from private.email_codes c where c.made_at < private.clock() - interval '2 days';
  delete from private.email_swaps s where s.proven_at < private.clock() - interval '1 day';
  delete from private.email_notes n where n.made_at < private.clock() - interval '7 days';
  delete from private.phone_changes c where c.at < private.clock() - interval '30 days';
$$;

select cron.schedule('lost-emails', '* * * * *', 'select private.tend_lost_emails()');
select cron.schedule('forget-lost-emails', '15 9 * * *', 'select private.forget_lost_emails()');

-- What was there already ------------------------------------------------------------------------------------

create function private.keep_phone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.phone_changes (person, phone, at) values (old.id, old.phone, private.clock());
  return null;
end;
$$;
create trigger keep_phone after update of phone on public.profiles
  for each row when (old.phone is not null and old.phone is distinct from new.phone) execute function private.keep_phone();

-- A phone that was signed in can still ask for up to an hour. It may not change who we call.
create function private.refuse_when_frozen() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.is_frozen((select auth.uid())) then
    raise exception 'This account is closed for now.' using errcode = 'P0001', hint = 'frozen';
  end if;
  return new;
end;
$$;
create trigger refuse_when_frozen before update on public.profiles for each row execute function private.refuse_when_frozen();
create trigger refuse_when_frozen before update on public.schools for each row execute function private.refuse_when_frozen();
create trigger refuse_when_frozen before update on public.subs for each row execute function private.refuse_when_frozen();

-- As before, except for a frozen account.
create or replace function private.open_school() returns uuid
language sql stable security definer set search_path = '' as $$
  select h.id from public.schools h where h.owner_id = (select auth.uid()) and h.status = 'approved' and not private.is_held(h.owner_id) and not private.is_frozen(h.owner_id);
$$;
create or replace function private.open_sub() returns uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.subs s where s.user_id = (select auth.uid()) and s.status = 'approved' and not private.is_held(s.user_id) and not private.is_frozen(s.user_id);
$$;
create or replace function private.pay_school() returns uuid
language sql stable security definer set search_path = '' as $$ select h.id from public.schools h where h.owner_id = (select auth.uid()) and not private.is_frozen(h.owner_id); $$;
create or replace function private.pay_sub() returns uuid
language sql stable security definer set search_path = '' as $$ select s.id from public.subs s where s.user_id = (select auth.uid()) and not private.is_frozen(s.user_id); $$;

-- Only the lost-email function puts files here, through a link that is good for one photo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('lost-email', 'lost-email', false, 8388608, '{image/jpeg}')
on conflict (id) do nothing;
create policy "Admins read lost email photos that were sent" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'lost-email'
    and (select private.is_admin())
    and exists (select 1 from public.lost_email_photos f join public.lost_emails l on l.id = f.lost_id where f.path = objects.name and l.sent_at is not null)
  );

-- As before, and for the photos of someone who lost their email.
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
    union all
    select f.id, 'lost-email', f.path, f.delete_after, f.uploaded_at, null, null
    from public.lost_email_photos f
    where f.path is not null
  )
  select id, bucket, path, false from files where delete_after <= now()
  union all
  select id, bucket, path, true from files
  where (status in ('draft', 'needs_more') or (bucket = 'sub-documents' and status = 'waitlist'))
    and greatest(updated_at, uploaded_at) < now() - interval '30 days'
  union all
  select null, o.bucket_id, o.name, true
  from storage.objects o
  where o.bucket_id in ('school-documents', 'sub-documents', 'sub-credentials', 'lost-email')
    and o.created_at < now() - interval '1 day'
    and not exists (select 1 from files f where f.bucket = o.bucket_id and f.path = o.name)
  limit 500;
$$;

-- As before, but not in the week after our team changed the email. It also takes along the photos from that.
create or replace function public.prepare_account_deletion(person uuid) returns table (bucket text, path text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  kept integer;
begin
  -- Someone who took over an account must not be able to delete it before the old email had its say.
  if exists (select 1 from public.email_changes c where c.person = prepare_account_deletion.person and c.lost_id is not null and c.settled_at is null and coalesce(c.changed_at, private.clock()) > private.clock() - interval '7 days') then
    raise exception 'The email of this account just changed.' using errcode = 'P0001', hint = 'delete_later';
  end if;
  if private.is_held(person) then perform private.remember(person, 'paused'); end if;
  insert into private.kept_reports (id, report)
  select r.id, private.report_view(r.id)
  from public.match_reports r
  join public.matches m on m.id = r.match_id
  join public.schools home on home.id = m.school_id
  join public.subs s on s.id = m.sub_id
  where r.handled_at is null and person in (home.owner_id, s.user_id)
  on conflict do nothing;
  get diagnostics kept = row_count;
  if kept > 0 then
    begin
      perform private.post_to_discord('DISCORD_SIGNUPS_WEBHOOK_URL', jsonb_build_object(
        'embeds', jsonb_build_array(jsonb_build_object(
          'title', 'Someone with an open report deleted their account',
          'description', 'We kept the report for 90 days. The README says how to read it.',
          'color', 13189455, 'timestamp', now()
        ))
      ));
    exception when others then
      raise warning 'Could not announce a kept report: %', sqlerrm;
    end;
  end if;
  return query
    select o.bucket_id, o.name from storage.objects o
    where o.bucket_id in ('school-documents', 'sub-documents', 'sub-credentials')
      and (storage.foldername(o.name))[1] = person::text
    union all
    select 'lost-email', f.path from public.lost_email_photos f join public.lost_emails l on l.id = f.lost_id where l.person = prepare_account_deletion.person and f.path is not null;
end;
$$;

-- As before, with the emails.
create or replace function private.note_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  adds boolean := tg_op = 'INSERT';
  owner uuid;
  person uuid;
  day text;
  pay public.day_pay;
begin
  case tg_table_name
  when 'schools', 'subs' then
    if tg_op = 'DELETE' then
      perform private.note(null, null, null, 'gone', case tg_table_name when 'schools' then 'A school deleted its account' else 'A sub deleted their account' end);
      return null;
    end if;
    person := case tg_table_name when 'schools' then to_jsonb(new) ->> 'owner_id' else to_jsonb(new) ->> 'user_id' end;
    if adds then
      perform private.note(rtrim(tg_table_name, 's'), person, null, 'joining', 'started a sign-up');
    elsif new.status is distinct from old.status and new.status <> 'draft' then
      perform private.note(rtrim(tg_table_name, 's'), person, null, case when new.status in ('in_review', 'waitlist') then 'joining' else 'decision' end,
        case new.status
          when 'in_review' then case when old.status = 'needs_more' or old.reviewed_at is not null then 'sent their sign-up again' else 'sent their sign-up' end
          when 'waitlist' then 'joined the waitlist'
          when 'approved' then 'was approved'
          when 'needs_more' then 'was asked for one more thing'
          else 'was declined'
        end);
    end if;
    if tg_table_name = 'subs' and not adds then
      if (new.paused_at is null) <> (old.paused_at is null) then
        perform private.note('sub', person, null, 'pause', case when new.paused_at is null then 'is back from a break' else 'is taking a break' end);
      end if;
    end if;

  when 'school_reviews' then
    perform private.note('school', private.owner_of(new.school_id), null, 'decision', 'Our decision about their sign-up', 'email');
  when 'sub_reviews' then
    perform private.note('sub', private.user_of(new.sub_id), null, 'decision', 'Our decision about their sign-up', 'email');

  when 'sub_credentials' then
    person := private.user_of(new.sub_id);
    if adds then
      perform private.note('sub', person, null, 'credential', 'added a credential');
    elsif new.status in ('checked', 'not_confirmed') and new.status is distinct from old.status then
      perform private.note('sub', person, null, 'decision', case new.status when 'checked' then 'had a credential checked' else 'has a credential we could not confirm' end);
    end if;

  when 'sub_vouches' then
    select private.user_of(p.sub_id) into person from public.sub_places p where p.id = new.place_id;
    perform private.note(null, null, person, 'vouch', case when new.reminded_at is not null then 'Reminder: can you vouch for {other}?' else 'Can you vouch for {other}?' end, 'email',
      coalesce(nullif(private.first_name(new.name), ''), 'Someone'));
  when 'sub_vouch_answers' then
    perform private.note('sub', private.user_of(new.sub_id), null, 'vouch', 'got an answer from a past job');

  when 'known_invites' then
    perform private.note(null, null, private.owner_of(new.school_id), 'invite', case when new.reminded_at is not null then 'Reminder: {other} asks you to join' else '{other} asks you to join' end, 'email',
      coalesce(nullif(private.first_name(new.name), ''), 'Someone'));

  when 'matches' then
    owner := private.owner_of(new.school_id);
    person := private.user_of(new.sub_id);
    if adds then
      if new.status = 'talking' then
        perform private.note('school', owner, person, 'yes', 'said yes to {other}');
      else
        perform private.note('school', owner, person, 'invite', 'invited {other} to the bench');
      end if;
      return null;
    end if;
    if new.status is distinct from old.status then
      case new.status
      when 'talking' then perform private.note('sub', person, owner, 'yes', 'said yes to {other}');
      when 'declined' then perform private.note('sub', person, owner, 'no', 'said no to {other}');
      when 'bench' then perform private.note('sub', person, owner, 'bench', 'joined the bench of {other}');
      when 'ended' then
        if new.ended_by = 'sub' then
          perform private.note('sub', person, owner, 'no', case when old.status = 'bench' then 'left the bench of {other}' else 'stopped talking with {other}' end);
        elsif new.ended_by = 'school' then
          perform private.note('school', owner, person, 'no', case old.status when 'bench' then 'took {other} off the bench' when 'invited' then 'took back the invite to {other}' else 'stopped talking with {other}' end);
        else
          perform private.note('school', owner, person, 'no', 'is no longer matched with {other}');
        end if;
      else null;
      end case;
    end if;
    if new.status = 'bench' and old.status = 'bench' and (new.paused_at is null) <> (old.paused_at is null) then
      perform private.note('school', owner, person, 'pause', case when new.paused_at is null then 'can ask {other} again' else 'paused {other}' end);
    end if;
    if new.invite_emailed_at is not null and old.invite_emailed_at is null then
      perform private.note('sub', person, owner, 'invite', 'You are invited to a bench', 'email');
    end if;
    if new.answer_emailed_at is not null and old.answer_emailed_at is null then
      perform private.note('school', owner, person, 'invite', 'An answer to your invite', 'email');
    end if;
    if new.sub_news_emailed_at is not null and new.sub_news_emailed_at is distinct from old.sub_news_emailed_at then
      perform private.note('sub', person, owner, 'chat', 'News in your chat', 'email');
    end if;
    if new.school_news_emailed_at is not null and new.school_news_emailed_at is distinct from old.school_news_emailed_at then
      perform private.note('school', owner, person, 'chat', 'News in your chat', 'email');
    end if;

  when 'match_messages' then
    -- Once an hour is enough to see that they talk.
    if exists (
      select 1 from public.match_messages m
      where m.match_id = new.match_id and m.side = new.side and m.id <> new.id and m.created_at > new.created_at - interval '1 hour'
    ) then return null; end if;
    select private.owner_of(m.school_id), private.user_of(m.sub_id) into owner, person from public.matches m where m.id = new.match_id;
    if new.side = 'school' then
      perform private.note('school', owner, person, 'chat', 'wrote to {other}');
    else
      perform private.note('sub', person, owner, 'chat', 'wrote to {other}');
    end if;
  when 'match_reports' then
    perform private.note(null, null, null, 'problem', case when private.is_urgent(new) then 'A safety report came in' else 'A chat was reported' end);

  when 'team_pauses' then
    perform private.note(null, null, null, 'pause', case when adds then 'Our team paused an account' when new.ended_as = 'back' then 'Our team ended a pause' else 'Our team took a paused account off' end);
  when 'team_asks' then
    perform private.note(null, null, null, 'joining', case new.kind when 'call' then 'Someone asked us to call' else 'Someone asked us to look at their sign-up again' end);

  when 'lost_emails' then
    perform private.note(null, null, null, 'joining', 'Someone lost their email and asked us for help');
  when 'email_changes' then
    if new.not_me_at is not null and old.not_me_at is null then
      perform private.note(null, null, null, 'problem', 'Someone said a new email was not them');
    elsif new.settled_as = 'back' and old.settled_as is null then
      perform private.note(null, null, null, 'decision', 'Our team put an old email back');
    elsif new.changed_at is not null and old.changed_at is null then
      perform private.note((select p.role from public.profiles p where p.id = new.person), new.person, null, 'joining', case when new.lost_id is not null then 'got back in with a new email' else 'changed their email' end);
    end if;

  when 'bench_requests' then
    owner := private.owner_of(new.school_id);
    person := private.user_of(new.sub_id);
    if adds then
      perform private.note('sub', person, owner, 'invite', 'asked to join {other}');
      return null;
    end if;
    -- A yes makes a match, which has its own line.
    if new.status is distinct from old.status then
      if new.status = 'declined' then
        perform private.note('school', owner, person, 'no', 'said no to {other}');
      elsif new.status = 'taken_back' then
        perform private.note('sub', person, owner, 'no', 'took back the request to {other}');
      end if;
    end if;
    if new.emailed_at is not null and old.emailed_at is null then
      perform private.note('school', owner, person, 'invite', 'A sub wants to join your bench', 'email');
    end if;
    if new.answer_emailed_at is not null and old.answer_emailed_at is null then
      perform private.note('sub', person, owner, 'invite', 'An answer to your request', 'email');
    end if;

  when 'shifts' then
    owner := private.owner_of(new.school_id);
    day := private.day_name(new.day);
    if adds then
      perform private.note('school', owner, null, 'ask', 'needs a sub for ' || day);
      return null;
    end if;
    if new.status is not distinct from old.status then return null; end if;
    person := private.user_of(coalesce(new.sub_id, old.sub_id));
    case new.status
    when 'booked' then perform private.note('sub', person, owner, 'yes', 'said yes to {other} for ' || day);
    when 'nobody' then perform private.note('school', owner, null, 'problem', 'has no one for ' || day);
    when 'handled' then perform private.note('school', owner, null, 'day', 'found another way for ' || day);
    when 'cancelled' then
      if new.cancelled_by = 'school' and old.status = 'booked' then
        perform private.note('school', owner, person, 'no', 'cancelled ' || day || ' with {other}');
      elsif new.cancelled_by = 'school' then
        perform private.note('school', owner, null, 'day', 'needs no sub any more for ' || day);
      elsif person is null then
        perform private.note('school', owner, null, 'no', 'had ' || day || ' called off');
      else
        perform private.note('school', owner, person, 'no', 'had ' || day || ' with {other} called off');
      end if;
    else
      -- A sub who can't come after all has a mark, which has its own line.
      if old.status in ('nobody', 'handled') then
        perform private.note('school', owner, null, 'ask', 'is asking again for ' || day);
      end if;
    end case;

  when 'asks' then
    select private.owner_of(c.school_id) into owner from public.covers c where c.id = new.cover_id;
    perform private.note('sub', private.user_of(new.sub_id), owner, 'no', case new.status when 'passed' then 'passed on a day at {other}' else 'did not answer {other} in time' end);

  when 'shift_times' then
    owner := private.owner_of(new.school_id);
    person := private.user_of(new.sub_id);
    select private.day_name(x.day) into day from public.shifts x where x.id = new.shift_id;
    if new.sure_at is not null and old.sure_at is null then
      perform private.note('sub', person, owner, 'day', 'is sure about ' || day || ' at {other}');
    end if;
    if new.on_way is not null and new.on_way is distinct from old.on_way then
      perform private.note('sub', person, owner, 'clock', case new.on_way when 'almost' then 'is almost at {other}' else 'is running late for {other}' end);
    end if;
    if new.in_at is not null and old.in_at is null then
      if new.in_by = 'school' then
        perform private.note('school', owner, person, 'clock', 'says {other} is there');
      else
        perform private.note('sub', person, owner, 'clock', 'clocked in at {other}');
      end if;
    end if;
    if new.out_at is not null and old.out_at is null then
      perform private.note('sub', person, owner, 'clock', 'clocked out at {other}');
    end if;
    if new.went = 'happened' and old.went is distinct from new.went then
      perform private.note('sub', person, owner, 'problem', 'left {other} a note about something that happened');
    end if;
    if new.state is distinct from old.state then
      case new.state
      when 'changed' then perform private.note('school', owner, person, 'hours', 'changed the hours of {other} for ' || day);
      when 'answered' then perform private.note('sub', person, owner, 'hours', 'sees the hours at {other} differently for ' || day);
      when 'disputed' then perform private.note('school', owner, person, 'problem', 'asked our team about the hours of {other} for ' || day);
      when 'agreed' then perform private.note('school', owner, person, 'hours', 'and {other} have their hours for ' || day);
      else null;
      end case;
    end if;

  when 'school_closures' then
    -- One line for everything that was closed or opened in one tap.
    if exists (
      select 1 from public.school_closures c where c.school_id = new.school_id and c.day < new.day
        and case when adds then c.made_at = new.made_at else c.undone_at = new.undone_at end
    ) then return null; end if;
    select private.pay_days_words(array_agg(c.day order by c.day)) into day from public.school_closures c
    where c.school_id = new.school_id and case when adds then c.made_at = new.made_at else c.undone_at = new.undone_at end;
    perform private.note('school', private.owner_of(new.school_id), null, 'day', case when adds then 'is closed for ' else 'is open again for ' end || day);

  when 'day_pay' then
    perform private.note('school', private.owner_of(new.school_id), private.user_of(new.sub_id), 'pay', 'pays {other} for short notice on ' || private.day_name(new.day));

  when 'shift_leaves' then
    owner := private.owner_of(new.school_id);
    person := private.user_of(new.sub_id);
    if new.back_at is not null and (adds or old.back_at is null) then
      perform private.note('sub', person, owner, 'clock', 'can stay at {other} after all');
    elsif new.taken_at is not null and (adds or old.taken_at is null) then
      perform private.note('school', owner, person, 'clock', 'has someone with the kids, so {other} can go');
    elsif new.back_at is null and (adds or old.back_at is not null) then
      perform private.note('sub', person, owner, 'problem', 'has to leave {other} early');
    end if;

  when 'shift_reviews' then
    owner := private.owner_of(new.school_id);
    person := private.user_of(new.sub_id);
    if new.side = 'school' then
      perform private.note('school', owner, person, 'review', 'reviewed {other}');
    else
      perform private.note('sub', person, owner, 'review', 'reviewed {other}');
    end if;

  when 'shift_marks' then
    owner := private.owner_of(new.school_id);
    person := private.user_of(new.sub_id);
    if new.kind = 'cancel' then
      perform private.note('sub', person, owner, 'no', 'can not come to {other} on ' || private.day_name(new.day));
    else
      perform private.note('school', owner, person, 'problem', 'says {other} did not come on ' || private.day_name(new.day));
    end if;

  when 'day_payments' then
    select * into pay from public.day_pay d where d.id = new.pay_id;
    owner := private.owner_of(pay.school_id);
    person := private.user_of(pay.sub_id);
    day := private.day_name(pay.day);
    if not adds and new.status is not distinct from old.status then return null; end if;
    case new.status
    when 'marked' then perform private.note('school', owner, person, 'pay', 'marked ' || day || ' as paid for {other}');
    when 'undone' then perform private.note('school', owner, person, 'pay', 'took back that ' || day || ' was paid for {other}');
    when 'got' then
      -- Less than the school said comes with a problem, which has its own line.
      if new.cents >= new.said_cents then
        perform private.note('sub', person, owner, 'pay', 'got paid ' || case when owner is not null then 'by {other} ' else '' end || 'for ' || day);
      end if;
    else null;
    end case;

  when 'pay_problems' then
    select * into pay from public.day_pay d where d.id = new.pay_id;
    owner := private.owner_of(pay.school_id);
    person := private.user_of(pay.sub_id);
    perform private.note('sub', person, owner, case when adds then 'problem' else 'pay' end,
      case when adds then 'has a question about pay ' else 'has a settled pay question ' end
        -- The pay is kept when a school leaves.
        || case when owner is null then '' when adds then 'from {other} ' else 'with {other} ' end || 'for ' || private.day_name(pay.day));
  else null;
  end case;
  return null;
exception when others then
  raise warning 'Could not note activity on %: %', tg_table_name, sqlerrm;
  return null;
end;
$$;

create trigger note_activity after update of sent_at on public.lost_emails for each row when (new.sent_at is not null and old.sent_at is null) execute function private.note_activity();
create trigger note_activity after update of not_me_at, settled_as, changed_at on public.email_changes for each row execute function private.note_activity();

-- The API --------------------------------------------------------------------------------------------

create function public.waiting_lost_emails() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.waiting_lost_emails(); $$;
create function public.open_lost_email(request uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.open_lost_email(request); $$;
create function public.find_accounts(words text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.find_accounts(words); $$;
create function public.pick_account(request uuid, person uuid) returns void
language sql security invoker set search_path = '' as $$ select private.pick_account(request, person); $$;
create function public.decide_lost_email(request uuid, seen uuid, answer text, how text default null, checks text[] default '{}') returns text
language sql security invoker set search_path = '' as $$ select private.decide_lost_email(request, seen, answer, how, checks); $$;
create function public.open_not_me(change uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.open_not_me(change); $$;
create function public.settle_not_me(change uuid, answer text) returns void
language sql security invoker set search_path = '' as $$ select private.settle_not_me(change, answer); $$;
create function public.can_get_back() returns boolean
language sql stable security invoker set search_path = '' as $$ select private.can_get_back(); $$;
create function public.not_me_page(key text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.not_me_page(key); $$;
create function public.not_me(key text) returns text
language sql security invoker set search_path = '' as $$ select private.not_me(key); $$;

-- Access ---------------------------------------------------------------------------------------------

revoke execute on function
  private.lost_email_is_on(),
  private.hash_key(text),
  private.is_frozen(uuid),
  private.sign_out_phones(uuid, uuid),
  private.is_on_team(uuid),
  private.account_at(text),
  private.zone_of_person(uuid),
  private.moment_words(timestamptz, uuid),
  private.add_note(text, text, uuid, uuid),
  private.new_code(uuid, text, text),
  private.try_code(uuid, text, text),
  private.lost_of(uuid, text),
  public.start_lost_email(uuid, text, text, text, uuid),
  public.prove_lost_email(uuid, text, text),
  public.lost_email_photo(uuid, text, text),
  public.send_lost_email(uuid, text, text, text),
  public.look_lost_email(uuid, text),
  private.can_get_back(),
  private.may_swap(uuid),
  public.start_swap(uuid, text),
  public.prove_swap(uuid, text),
  public.swap_to(uuid, text, text),
  private.swap_id(uuid),
  public.finish_swap(uuid, text, uuid),
  public.swap_is_done(uuid),
  public.take_email_notes(),
  public.email_note_sent(uuid),
  public.save_warning_key(uuid, text),
  public.take_email_changes(),
  private.move_email(uuid, text, text),
  private.freeze(uuid),
  public.email_was_changed(uuid),
  private.change_of(text),
  private.not_me_page(text),
  private.not_me(text),
  private.lost_match(public.lost_emails),
  private.next_booked(uuid),
  private.waiting_lost_emails(),
  private.account_facts(uuid),
  private.open_lost_email(uuid),
  private.find_accounts(text),
  private.hold_lost(uuid),
  private.pick_account(uuid, uuid),
  private.decide_lost_email(uuid, uuid, text, text, text[]),
  private.open_not_me(uuid),
  private.settle_not_me(uuid, text),
  private.call_lost_email(),
  private.send_new_notes(),
  private.tend_lost_emails(),
  private.forget_lost_emails(),
  private.keep_phone(),
  private.refuse_when_frozen(),
  public.waiting_lost_emails(),
  public.open_lost_email(uuid),
  public.find_accounts(text),
  public.pick_account(uuid, uuid),
  public.decide_lost_email(uuid, uuid, text, text, text[]),
  public.open_not_me(uuid),
  public.settle_not_me(uuid, text),
  public.can_get_back(),
  public.not_me_page(text),
  public.not_me(text)
  from public, anon, authenticated;
-- For the lost-email function only.
grant execute on function
  public.start_lost_email(uuid, text, text, text, uuid),
  public.prove_lost_email(uuid, text, text),
  public.lost_email_photo(uuid, text, text),
  public.send_lost_email(uuid, text, text, text),
  public.look_lost_email(uuid, text),
  public.start_swap(uuid, text),
  public.prove_swap(uuid, text),
  public.swap_to(uuid, text, text),
  public.finish_swap(uuid, text, uuid),
  public.swap_is_done(uuid),
  public.take_email_notes(),
  public.email_note_sent(uuid),
  public.save_warning_key(uuid, text),
  public.take_email_changes(),
  public.email_was_changed(uuid)
  to service_role;
-- Each of these checks that it is our team.
grant execute on function
  private.waiting_lost_emails(),
  private.open_lost_email(uuid),
  private.find_accounts(text),
  private.pick_account(uuid, uuid),
  private.decide_lost_email(uuid, uuid, text, text, text[]),
  private.open_not_me(uuid),
  private.settle_not_me(uuid, text),
  public.waiting_lost_emails(),
  public.open_lost_email(uuid),
  public.find_accounts(text),
  public.pick_account(uuid, uuid),
  public.decide_lost_email(uuid, uuid, text, text, text[]),
  public.open_not_me(uuid),
  public.settle_not_me(uuid, text)
  to authenticated;
-- These go by a long key, or say nothing about anyone.
grant execute on function
  private.can_get_back(),
  private.not_me_page(text),
  private.not_me(text),
  public.can_get_back(),
  public.not_me_page(text),
  public.not_me(text)
  to anon, authenticated;

alter table public.lost_emails enable row level security;
alter table public.lost_email_photos enable row level security;
alter table public.email_changes enable row level security;
alter table private.email_notes enable row level security;
alter table private.email_codes enable row level security;
alter table private.email_swaps enable row level security;
alter table private.phone_changes enable row level security;
revoke all on public.lost_emails, public.lost_email_photos, public.email_changes from anon, authenticated;
revoke all on private.email_notes, private.email_codes, private.email_swaps, private.phone_changes from public, anon, authenticated;
grant all on public.lost_emails, public.lost_email_photos, public.email_changes to service_role;
-- The website finds a photo by its id, and the bucket needs to know if it was sent.
grant select on public.lost_email_photos, public.lost_emails to authenticated;
create policy "Admins read lost email photos" on public.lost_email_photos for select to authenticated using ((select private.is_admin()));
create policy "Admins read lost emails" on public.lost_emails for select to authenticated using ((select private.is_admin()));
