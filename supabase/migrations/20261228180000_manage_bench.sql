-- A school manages its bench: who to ask first, a pause, a private note, renewing a background check, and
-- adding someone it already knows.
--
-- Someone a school knows signs up and is checked by the team like everyone else. Only the interview and the
-- visit are skipped. Nobody is on a bench without a saved check, as before.

-- Tables ---------------------------------------------------------------------------------------

alter table public.matches
  -- The school doesn't want to ask them for now. The sub is not told.
  add column paused_at timestamptz,
  -- Only for the school. my_matches() never sends it to the sub.
  add column school_note text check (char_length(school_note) between 1 and 300),
  -- The school added them by email, so they have met.
  add column known boolean not null default false,
  add constraint matches_only_the_bench_is_kept check (status = 'bench' or (paused_at is null and school_note is null));

-- Who gets asked first on each weekday. Someone who isn't in it comes last. Someone who left the bench is
-- skipped when it is read.
create table public.bench_orders (
  school_id uuid not null references public.schools (id) on delete cascade,
  day text not null check (day in ('mon', 'tue', 'wed', 'thu', 'fri')),
  match_ids uuid[] not null check (cardinality(match_ids) <= 200),
  updated_at timestamptz not null default now(),
  primary key (school_id, day)
);
create trigger touch_updated_at before update on public.bench_orders
  for each row execute function private.touch_updated_at();

-- Someone a school knows, asked by email. It turns into a match once the team has approved them.
create table public.known_invites (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  knows text not null check (knows in ('worked_here', 'parent', 'other')),
  -- A check the school already has.
  check_company text check (char_length(check_company) between 2 and 80),
  check_finished_on date,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  -- Null means the email still has to go out.
  emailed_at timestamptz,
  reminded_at timestamptz,
  -- The school took it back.
  ended_at timestamptz,
  -- When it became a match. The match can be gone again after that.
  claimed_at timestamptz,
  match_id uuid references public.matches (id) on delete set null,
  constraint known_invites_check_is_whole check ((check_company is null) = (check_finished_on is null))
);
create unique index known_invites_one_open_idx on public.known_invites (school_id, email) where ended_at is null;
create index known_invites_email_idx on public.known_invites (email) where ended_at is null;
create index known_invites_match_id_idx on public.known_invites (match_id);

-- Reports about someone who deleted their account before the team had read them. Only reachable with SQL.
create table private.kept_reports (
  id uuid primary key,
  report jsonb not null,
  kept_at timestamptz not null default now()
);
comment on table private.kept_reports is 'Reports the team had not read when one side deleted their account. Rows go after 90 days.';
alter table private.kept_reports enable row level security;

-- Small helpers -----------------------------------------------------------------------------------

-- A check counts for one year. The app has the same rule in lib/bench.ts.
create function private.check_is_good(finished_on date) returns boolean
language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Chicago')::date < finished_on + interval '1 year';
$$;

-- Someone the school knows has been talked to and shown around long ago.
create or replace function private.talked(match uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.matches m where m.id = match and m.known)
    or exists (select 1 from public.match_times t where t.match_id = match and t.kind = 'interview' and t.done_at is not null);
$$;

-- Null when the visit is still open. The papers come after it.
create or replace function private.visited(match uuid) returns timestamptz
language sql stable set search_path = '' as $$
  select coalesce(
    (select coalesce(t.done_at, t.skipped_at) from public.match_times t where t.match_id = match and t.kind = 'visit'),
    (select m.answered_at from public.matches m where m.id = match and m.known)
  );
$$;

-- What the school kept about them goes when they leave.
create function private.clear_bench() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.paused_at := null;
  new.school_note := null;
  return new;
end;
$$;
create trigger clear_bench before update of status on public.matches
  for each row when (old.status = 'bench' and new.status <> 'bench') execute function private.clear_bench();

-- On the bench --------------------------------------------------------------------------------------

create function private.hold_bench(match uuid) returns public.matches
language plpgsql set search_path = '' as $$
declare
  current public.matches := private.hold_match(match, 'school');
begin
  if current.status <> 'bench' then perform private.out_of_step(); end if;
  return current;
end;
$$;

create function private.pause_sub(match uuid, paused boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.matches := private.hold_bench(match);
begin
  update public.matches m set paused_at = case when paused then coalesce(m.paused_at, now()) end where m.id = current.id;
end;
$$;

create function private.save_note(match uuid, note text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.matches := private.hold_bench(match);
begin
  update public.matches m set school_note = nullif(btrim(note, E' \t\r\n'), '') where m.id = current.id;
end;
$$;

-- `orders` holds the days that changed: {"mon": [match, match]}. Anyone who isn't on the bench is left out,
-- because they can leave while the school is sorting.
create function private.set_call_order(orders jsonb) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := private.open_school();
begin
  if school is null then
    raise exception 'Only an approved school can do that.' using errcode = '42501';
  end if;
  insert into public.bench_orders (school_id, day, match_ids)
  select school, wanted.key, coalesce((
    select array_agg(m.id order by one.place)
    from (select id, min(place) as place from jsonb_array_elements_text(wanted.value) with ordinality as e (id, place) group by id) as one
    join public.matches m on m.id = one.id::uuid
    where m.school_id = school and m.status = 'bench'
  ), '{}')
  from jsonb_each(orders) as wanted
  on conflict on constraint bench_orders_pkey do update set match_ids = excluded.match_ids;
end;
$$;

-- Also renews one on the bench.
create or replace function private.save_check(match uuid, company text, finished_on date) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.matches := private.hold_match(match, 'school');
  today date := (now() at time zone 'America/Chicago')::date;
begin
  if current.status = 'talking' and not private.talked(match) then perform private.out_of_step(); end if;
  if finished_on is null or finished_on > today or finished_on < today - 365 then
    raise exception 'That date does not work.' using errcode = 'P0001', hint = 'check_date';
  end if;
  update public.matches m
  set check_company = btrim(company), check_finished_on = finished_on, check_saved_at = coalesce(m.check_saved_at, now()),
      check_ordered_at = coalesce(m.check_ordered_at, now())
  where m.id = match;
  -- Fixing a typo is not news.
  if current.check_saved_at is null then
    perform private.tell_other(current, 'check_saved');
  elsif current.status = 'bench' and finished_on > current.check_finished_on then
    perform private.tell_other(current, 'check_renewed');
  end if;
end;
$$;

-- What a school may change after it is approved. The name, the address and the owner were matched to papers,
-- so those stay.
create function private.save_school_details(kid_count text, age_min integer, age_max integer, teaching_styles text[]) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := private.open_school();
begin
  if school is null then
    raise exception 'Only an approved school can do that.' using errcode = '42501';
  end if;
  if kid_count is null or age_min is null or age_max is null or coalesce(cardinality(teaching_styles), 0) = 0 then
    raise exception 'Subs need this answer.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  update public.schools s
  set kid_count = kid_count, age_min = age_min, age_max = age_max, teaching_styles = teaching_styles
  where s.id = school;
end;
$$;

-- Someone the school knows ---------------------------------------------------------------------------

-- Turns every open invite for this sub's email into a match. The sub still says yes or no.
create function private.claim_known_invites(sub uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  asked record;
  made uuid;
begin
  for asked in
    select i.id, i.school_id, i.expires_at, s.free_mornings || s.free_afternoons as free, s.hourly_rate
    from public.subs s
    join auth.users u on u.id = s.user_id
    join public.known_invites i on i.email = lower(u.email)
    join public.schools home on home.id = i.school_id and home.status = 'approved' and home.state = s.state
    where s.id = sub and s.status = 'approved'
      and i.ended_at is null and i.claimed_at is null and i.expires_at > now()
    for update of i
  loop
    made := null;
    insert into public.matches (school_id, sub_id, days, reasons, message, hourly_rate, expires_at, known, school_seen_at)
    values (
      asked.school_id, sub,
      array(select day from unnest(array['mon', 'tue', 'wed', 'thu', 'fri']) as day where day = any (asked.free)),
      '{same_day,planned}', 'We know each other already. Will you join our bench?', asked.hourly_rate, asked.expires_at, true, now()
    )
    -- They found each other another way. That one goes on.
    on conflict (school_id, sub_id) where status in ('invited', 'talking', 'bench') do nothing
    returning id into made;
    update public.known_invites i set claimed_at = now(), match_id = made where i.id = asked.id;
  end loop;
end;
$$;

create function private.claim_when_approved() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.claim_known_invites(new.id);
  return null;
exception when others then
  -- An invite that goes wrong must never stop an approval.
  raise warning 'Could not match the invites of sub %: %', new.id, sqlerrm;
  return null;
end;
$$;
create trigger claim_known_invites after update of status on public.subs
  for each row when (new.status = 'approved' and old.status <> 'approved') execute function private.claim_when_approved();

-- Gets one email ready for the ask-to-join function, which is the only one that can call this. It has already
-- checked who `person` is. With `invite` it is about one that is already there: the first email if that didn't
-- go out, or the one reminder.
create function public.prepare_known_invite(
  person uuid, invite uuid default null, who text default null, address text default null, knows text default null,
  company text default null, finished_on date default null
) returns table (invite_id uuid, to_name text, to_email text, school_name text, city text, person_name text, remind boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  home public.schools;
  asked public.known_invites;
  today date := (now() at time zone 'America/Chicago')::date;
begin
  -- Locked, so two at once can't both be the last one allowed.
  select * into home from public.schools s where s.owner_id = person and s.status = 'approved' for update;
  if home.id is null then
    raise exception 'Only an approved school can do that.' using errcode = 'P0001', hint = 'locked';
  end if;
  update public.known_invites i set ended_at = i.expires_at where i.school_id = home.id and i.ended_at is null and i.expires_at <= now();

  if invite is not null then
    select i.* into asked from public.known_invites i where i.id = invite and i.school_id = home.id and i.ended_at is null;
    if asked.id is null or exists (select 1 from public.matches m where m.id = asked.match_id and m.answered_at is not null) then
      raise exception 'This invite is over.' using errcode = 'P0001', hint = 'invite_gone';
    end if;
    if asked.emailed_at > now() - interval '3 days' or asked.reminded_at is not null then
      raise exception 'It is too early for a reminder.' using errcode = 'P0001', hint = 'too_soon';
    end if;
  else
    address := lower(btrim(address));
    if exists (select 1 from auth.users u where u.id = person and lower(u.email) = address) then
      raise exception 'That is your own email.' using errcode = 'P0001', hint = 'your_email';
    end if;
    -- The school already knows who these are.
    if exists (
      select 1 from public.matches m join public.subs s on s.id = m.sub_id join auth.users u on u.id = s.user_id
      where m.school_id = home.id and m.status in ('talking', 'bench') and lower(u.email) = address
    ) then
      raise exception 'You already have this one.' using errcode = 'P0001', hint = 'already_here';
    end if;
    select i.* into asked from public.known_invites i where i.school_id = home.id and i.email = address and i.ended_at is null;
    if asked.emailed_at is not null then
      raise exception 'You already invited them.' using errcode = 'P0001', hint = 'already_added';
    end if;
    if finished_on is not null and (finished_on > today or not private.check_is_good(finished_on)) then
      raise exception 'That date does not work.' using errcode = 'P0001', hint = 'check_date';
    end if;
    if asked.id is null then
      -- Taking one back and asking again is fine once. These are emails to people who may not know us.
      if (select count(*) from public.known_invites i where i.school_id = home.id and i.email = address and i.created_at > now() - interval '30 days') >= 2 then
        raise exception 'You asked them not long ago.' using errcode = 'P0001', hint = 'asked_recently';
      end if;
      if (select count(*) from public.known_invites i where i.school_id = home.id and i.created_at > now() - interval '1 day') >= 20 then
        raise exception 'That is a lot of emails.' using errcode = 'P0001', hint = 'too_many_emails';
      end if;
      if (
        select count(*) from public.known_invites i left join public.matches m on m.id = i.match_id
        where i.school_id = home.id and i.ended_at is null and m.answered_at is null
      ) >= 20 then
        raise exception 'Twenty open invites is the most.' using errcode = 'P0001', hint = 'too_many_invites';
      end if;
      insert into public.known_invites (school_id, name, email, knows, check_company, check_finished_on)
      values (home.id, btrim(who), address, knows, nullif(btrim(company), ''), finished_on)
      returning * into asked;
    else
      -- The first email never went out, and they try again with something fixed.
      update public.known_invites i
      set name = btrim(who), knows = knows, check_company = nullif(btrim(company), ''), check_finished_on = finished_on
      where i.id = asked.id returning * into asked;
    end if;
    -- They may be here already. The school hears nothing about that.
    perform private.claim_known_invites(s.id)
    from public.subs s join auth.users u on u.id = s.user_id where lower(u.email) = address and s.status = 'approved';
  end if;

  return query select asked.id, split_part(asked.name, ' ', 1), asked.email, home.name, home.city,
    (select split_part(btrim(coalesce(p.full_name, '')), ' ', 1) from public.profiles p where p.id = person), asked.emailed_at is not null;
end;
$$;

create function public.known_invite_sent(invite uuid) returns void
language sql set search_path = '' as $$
  update public.known_invites
  set emailed_at = coalesce(emailed_at, now()), reminded_at = case when emailed_at is not null then now() end
  where id = invite;
$$;

-- Everyone who was asked and has not said yes or no, newest first.
create function private.my_known_invites() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', i.id, 'name', i.name, 'email', i.email, 'knows', i.knows, 'created_at', i.created_at, 'expires_at', i.expires_at,
    'emailed_at', i.emailed_at, 'reminded_at', i.reminded_at
  ) order by i.created_at desc), '[]')
  from public.known_invites i left join public.matches m on m.id = i.match_id
  where i.school_id = private.open_school() and i.ended_at is null and i.expires_at > now() and m.answered_at is null;
$$;

create function private.take_back_known_invite(invite uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  asked public.known_invites;
begin
  select i.* into asked from public.known_invites i where i.id = invite and i.school_id = private.open_school() for update;
  if asked.id is null then
    raise exception 'There is no such invite.' using errcode = 'P0001', hint = 'invite_gone';
  end if;
  if asked.ended_at is not null then return; end if;
  if exists (select 1 from public.matches m where m.id = asked.match_id and m.answered_at is not null) then
    raise exception 'They already answered.' using errcode = 'P0001', hint = 'invite_gone';
  end if;
  update public.known_invites set ended_at = now() where id = invite;
  update public.matches set status = 'ended', ended_by = 'school', ended_at = now() where id = asked.match_id and status = 'invited';
end;
$$;

-- The same as before, with the check the school already had.
create or replace function private.answer_invite(match uuid, yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  current public.matches;
  asked public.known_invites;
  wanted text := case when yes then 'talking' else 'declined' end;
begin
  select m.* into current from public.matches m where m.id = match and m.sub_id = private.open_sub() for update;
  if current.id is null or yes is null then
    raise exception 'There is no such invite.' using errcode = 'P0001', hint = 'invite_gone';
  end if;
  if current.status = wanted then return; end if;
  if private.match_status(current) <> 'invited' then
    raise exception 'This invite is closed.' using errcode = 'P0001', hint = 'invite_gone';
  end if;
  update public.matches set status = wanted, answered_at = now(), sub_seen_at = now(), places_open = yes where id = match;
  if not (yes and current.known) then return; end if;

  -- A check the school had before it asked. One that ran out since then has to be run again.
  select i.* into asked from public.known_invites i where i.match_id = match;
  if asked.check_finished_on is not null and private.check_is_good(asked.check_finished_on) then
    update public.matches
    set check_company = asked.check_company, check_finished_on = asked.check_finished_on, check_ordered_at = now(), check_saved_at = now()
    where id = match;
  end if;
end;
$$;

-- The same as before, except for someone who was also added by email.
create or replace function private.send_invite(sub uuid, days text[], reasons text[], message text, seen_rate integer) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  home public.schools;
  person public.subs;
  made uuid;
begin
  -- Locked, so two invites at once can't both be the last one allowed.
  select * into home from public.schools s where s.id = private.open_school() for update;
  if home.id is null then
    raise exception 'Only an approved school can do that.' using errcode = '42501';
  end if;
  select * into person from public.subs s where s.id = sub and s.status = 'approved' and s.state = home.state for share;
  if person.id is null then
    raise exception 'This sub is not here anymore.' using errcode = 'P0001', hint = 'sub_gone';
  end if;

  -- They were also added by email, and the school is not told that it is the same person. This invite
  -- takes the place of that one.
  delete from public.matches m where m.school_id = home.id and m.sub_id = sub and m.known and m.status = 'invited';

  update public.matches m set status = 'expired'
  where m.school_id = home.id and m.status = 'invited' and m.expires_at <= now();

  if exists (select 1 from public.matches m where m.school_id = home.id and m.sub_id = sub and m.status in ('invited', 'talking', 'bench')) then
    raise exception 'You already invited this sub.' using errcode = 'P0001', hint = 'already_invited';
  end if;
  if private.ask_again_at(home.id, sub) is not null then
    raise exception 'You asked this sub not long ago.' using errcode = 'P0001', hint = 'asked_recently';
  end if;
  if (select count(*) from public.matches m where m.school_id = home.id and m.status = 'invited' and not m.known) >= 20 then
    raise exception 'Twenty open invites is the most.' using errcode = 'P0001', hint = 'too_many_invites';
  end if;
  -- The sub can change these while the school is writing.
  if person.hourly_rate is distinct from seen_rate
    or not days <@ (person.free_mornings || person.free_afternoons)
    or private.zip_miles(home.zip, person.zip) > person.miles
  then
    raise exception 'This sub changed something.' using errcode = 'P0001', hint = 'sub_changed';
  end if;

  insert into public.matches (school_id, sub_id, days, reasons, message, hourly_rate, school_seen_at)
  values (home.id, sub, days, reasons, btrim(message), person.hourly_rate, now())
  returning id into made;
  return made;
end;
$$;

-- The same as before, without giving away that someone added by email is this sub.
create or replace function private.sub_view(sub uuid, school uuid, whole boolean default false) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id,
    'name', case when whole then p.full_name else private.public_name(p.full_name) end,
    'phone', case when whole then p.phone end,
    'rate', s.hourly_rate,
    'miles', private.zip_miles(home.zip, s.zip),
    'mornings', s.free_mornings,
    'afternoons', s.free_afternoons,
    'age_groups', s.age_groups,
    'experience', s.experience,
    'training', s.training,
    'great_at', s.great_at,
    'hello', s.hello,
    'places', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', job.id, 'kind', job.kind, 'title', job.title, 'years', job.years, 'age_groups', job.age_groups, 'created_at', job.created_at,
        'place_name', case when job.kind not in ('childcare', 'homeschool') and not private.has_contact(job.place_name) and exists (
          select 1 from public.matches m where m.school_id = school and m.sub_id = s.id and m.places_open
            and private.match_status(m) in ('talking', 'bench')
        ) then job.place_name end,
        'vouched', exists (select 1 from public.sub_vouches v where v.place_id = job.id and v.vouched_at is not null)
      ) order by job.created_at)
      from public.sub_places job where job.sub_id = s.id
    ), '[]'),
    'credentials', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'kind', c.kind, 'title', c.title, 'good_until', c.good_until,
        -- Waiting for the team looks the same as never asked. Schools only learn what is checked.
        'status', case when c.status = 'checked' then 'checked' else 'added' end
      ) order by c.created_at)
      from public.sub_credentials c
      where c.sub_id = s.id and c.status <> 'not_confirmed'
        and (c.good_until is null or c.good_until >= (now() at time zone 'America/Chicago')::date)
    ), '[]'),
    'saved', exists (select 1 from public.saved_subs k where k.school_id = school and k.sub_id = s.id),
    'match', (
      select jsonb_build_object('id', m.id, 'status', m.status) from public.matches m
      where m.school_id = school and m.sub_id = s.id
        and private.match_status(m) in ('invited', 'talking', 'bench')
        and (not m.known or m.answered_at is not null)
    ),
    'ask_again_at', private.ask_again_at(school, s.id)
  )
  from public.subs s
  join public.profiles p on p.id = s.user_id
  join public.schools home on home.id = school
  where s.id = sub;
$$;

-- As before, plus what the school keeps about its bench.
create or replace function private.my_matches() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as materialized (
    select private.open_school() as school, private.open_sub() as sub
  ), mine as (
    select m.*, private.match_status(m) as now_status, me.school is not null as as_school
    from public.matches m, me
    where (m.school_id = me.school or m.sub_id = me.sub)
      -- Someone added by email shows in my_known_invites() until they answer. Before that, the school is
      -- not told that they have an account.
      and (me.school is null or not m.known or m.answered_at is not null)
      and (
        private.match_status(m) in ('invited', 'talking', 'bench')
        or coalesce(m.ended_at, m.answered_at, m.expires_at) > now() - interval '30 days'
      )
    order by m.invited_at desc
    limit 200
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', mine.id,
    'status', mine.now_status,
    'days', mine.days,
    'reasons', mine.reasons,
    'message', mine.message,
    'rate', mine.hourly_rate,
    'invited_at', mine.invited_at,
    'expires_at', mine.expires_at,
    'answered_at', mine.answered_at,
    'benched_at', mine.benched_at,
    'ended_at', mine.ended_at,
    'ended_by', mine.ended_by,
    'emailed', case when mine.answered_at is null then mine.invite_emailed_at else mine.answer_emailed_at end is not null,
    'known', mine.known,
    -- What only the school knows about someone on its bench. The sub never gets any of it.
    'bench', case when mine.as_school and mine.now_status = 'bench' then jsonb_build_object(
      'paused_at', mine.paused_at,
      'note', mine.school_note,
      'order', (
        select coalesce(jsonb_object_agg(o.day, array_position(o.match_ids, mine.id)), '{}')
        from public.bench_orders o where o.school_id = mine.school_id and mine.id = any (o.match_ids)
      )
    ) end,
    'unseen', case
      when mine.as_school then coalesce(greatest(mine.answered_at, mine.school_news_at, case when mine.ended_by <> 'school' then mine.ended_at end) > coalesce(mine.school_seen_at, '-infinity'), false)
      else coalesce(greatest(mine.invited_at, mine.sub_news_at, mine.benched_at, case when mine.ended_by <> 'sub' then mine.ended_at end) > coalesce(mine.sub_seen_at, '-infinity'), false)
    end,
    'last', (
      select jsonb_build_object('body', t.body, 'mine', (t.side = 'school') = mine.as_school, 'at', t.created_at)
      from public.match_messages t where t.match_id = mine.id order by t.place desc limit 1
    ),
    'interview', private.time_view(mine.id, 'interview'),
    'visit', private.time_view(mine.id, 'visit'),
    'check', jsonb_build_object(
      'ordered_at', mine.check_ordered_at, 'company', mine.check_company, 'finished_on', mine.check_finished_on, 'saved_at', mine.check_saved_at
    ),
    -- Only the school ticks these off.
    'hire', case when mine.as_school then jsonb_build_object(
      'list', mine.hire_list_at is not null, 'papers', mine.hire_papers_at is not null, 'pay', mine.hire_pay_at is not null
    ) end,
    'sub', case when mine.as_school then case
      when mine.now_status in ('invited', 'talking', 'bench') then private.sub_view(mine.sub_id, mine.school_id, mine.now_status = 'bench')
      else (
        select jsonb_build_object('id', s.id, 'name', private.public_name(p.full_name), 'ask_again_at', private.ask_again_at(mine.school_id, s.id))
        from public.subs s join public.profiles p on p.id = s.user_id where s.id = mine.sub_id
      ) end
    end,
    'school', case when not mine.as_school then (
      select jsonb_build_object(
        'name', home.name, 'city', home.city, 'miles', private.zip_miles(home.zip, s.zip),
        'age_min', home.age_min, 'age_max', home.age_max, 'kid_count', home.kid_count, 'teaching_styles', home.teaching_styles,
        'person', split_part(btrim(coalesce(p.full_name, '')), ' ', 1)
      ) || case when mine.now_status = 'bench' or (mine.now_status = 'talking' and exists (
        select 1 from public.match_times t where t.match_id = mine.id and t.kind = 'visit' and t.picked is not null
      )) then jsonb_build_object(
        'street', home.street, 'street2', home.street2, 'state', home.state, 'zip', home.zip
      ) else '{}' end || case when mine.now_status = 'bench' then jsonb_build_object('person', p.full_name, 'phone', p.phone) else '{}' end
      from public.schools home
      join public.profiles p on p.id = home.owner_id
      join public.subs s on s.id = mine.sub_id
      where home.id = mine.school_id
    ) end
  ) order by mine.invited_at desc), '[]')
  from mine;
$$;

-- Telling the team --------------------------------------------------------------------------------------

-- The same as before, plus which school asked them to sign up.
create or replace function private.announce_sub() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  person public.profiles;
  person_email text;
  site text;
  inviters text;
begin
  select * into person from public.profiles where id = new.user_id;
  select email into person_email from auth.users where id = new.user_id;
  select decrypted_secret into site from vault.decrypted_secrets where name = 'admin_url';
  select string_agg(distinct home.name, ', ') into inviters
  from public.known_invites i join public.schools home on home.id = i.school_id
  where i.email = lower(person_email) and i.ended_at is null and i.expires_at > now();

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
      ) || case when inviters is null then '[]' else jsonb_build_array(
        jsonb_build_object('name', 'Invited by', 'value', private.discord_text(inviters), 'inline', true)
      ) end
    ))
  ));
  return null;
exception when others then
  -- A sub that can't be announced must still be sent.
  raise warning 'Could not announce sub %: %', new.id, sqlerrm;
  return null;
end;
$$;

-- For the team's website. Subs and schools never see these two.
create function private.sub_inviters(sub uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', home.id, 'name', home.name, 'knows', i.knows) order by i.created_at)
    from public.subs s join auth.users u on u.id = s.user_id
    join public.known_invites i on i.email = lower(u.email) and i.ended_at is null
    join public.schools home on home.id = i.school_id
    where s.id = sub
  ), '[]');
end;
$$;

create function private.school_bench(school uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'subs', count(*) filter (where m.status = 'bench'),
      'ran_out', count(*) filter (where m.status = 'bench' and not private.check_is_good(m.check_finished_on)),
      'on_their_way', count(*) filter (where m.status = 'talking'),
      'invites', count(*) filter (where private.match_status(m) = 'invited' and not m.known) + (
        select count(*) from public.known_invites i left join public.matches k on k.id = i.match_id
        where i.school_id = school and i.ended_at is null and i.expires_at > now() and k.answered_at is null
      )
    )
    from public.matches m where m.school_id = school
  );
end;
$$;

-- Deleting an account ------------------------------------------------------------------------------------

-- Everything about one report. It doesn't check who asks, so only the functions below may call it.
create function private.report_view(report uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'side', r.side, 'reason', r.reason, 'note', r.note, 'created_at', r.created_at, 'handled_at', r.handled_at,
    'status', private.match_status(m), 'ended_by', m.ended_by, 'invited_at', m.invited_at, 'invite', m.message,
    'school', jsonb_build_object('id', home.id, 'name', home.name, 'person', owner.full_name, 'phone', owner.phone),
    'sub', jsonb_build_object('id', s.id, 'name', p.full_name, 'phone', p.phone),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'side', t.side, 'body', t.body, 'at', t.created_at) order by t.place)
      from (select * from public.match_messages x where x.match_id = m.id order by x.place desc limit 500) as t
    ), '[]')
  )
  from public.match_reports r
  join public.matches m on m.id = r.match_id
  join public.schools home on home.id = m.school_id
  join public.profiles owner on owner.id = home.owner_id
  join public.subs s on s.id = m.sub_id
  join public.profiles p on p.id = s.user_id
  where r.id = report;
$$;

create or replace function private.open_report(report uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  return private.report_view(report);
end;
$$;

-- For the delete-account function: lists the files to remove first, and keeps what the team has not read yet.
-- Deleting an account must never make a report disappear.
create function public.prepare_account_deletion(person uuid) returns table (bucket text, path text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  kept integer;
begin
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
      and (storage.foldername(o.name))[1] = person::text;
end;
$$;

select cron.schedule('forget-old-invites-and-reports', '40 9 * * *', $$
  delete from public.known_invites where coalesce(ended_at, expires_at) < now() - interval '30 days';
  delete from private.kept_reports where kept_at < now() - interval '90 days';
$$);

-- What the app calls --------------------------------------------------------------------------------

create function public.pause_sub(match uuid, paused boolean) returns void
language sql security invoker set search_path = '' as $$ select private.pause_sub(match, paused); $$;
create function public.save_note(match uuid, note text) returns void
language sql security invoker set search_path = '' as $$ select private.save_note(match, note); $$;
create function public.set_call_order(orders jsonb) returns void
language sql security invoker set search_path = '' as $$ select private.set_call_order(orders); $$;
create function public.save_school_details(kid_count text, age_min integer, age_max integer, teaching_styles text[]) returns void
language sql security invoker set search_path = '' as $$ select private.save_school_details(kid_count, age_min, age_max, teaching_styles); $$;
create function public.my_known_invites() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.my_known_invites(); $$;
create function public.take_back_known_invite(invite uuid) returns void
language sql security invoker set search_path = '' as $$ select private.take_back_known_invite(invite); $$;
create function public.sub_inviters(sub uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.sub_inviters(sub); $$;
create function public.school_bench(school uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.school_bench(school); $$;

-- Access ---------------------------------------------------------------------------------------------

revoke execute on function
  private.check_is_good(date), private.clear_bench(), private.hold_bench(uuid), private.claim_known_invites(uuid),
  private.claim_when_approved(), private.report_view(uuid),
  private.pause_sub(uuid, boolean), private.save_note(uuid, text), private.set_call_order(jsonb),
  private.save_school_details(text, integer, integer, text[]), private.my_known_invites(), private.take_back_known_invite(uuid),
  private.sub_inviters(uuid), private.school_bench(uuid),
  public.prepare_known_invite(uuid, uuid, text, text, text, text, date), public.known_invite_sent(uuid),
  public.prepare_account_deletion(uuid),
  public.pause_sub(uuid, boolean), public.save_note(uuid, text), public.set_call_order(jsonb),
  public.save_school_details(text, integer, integer, text[]), public.my_known_invites(), public.take_back_known_invite(uuid),
  public.sub_inviters(uuid), public.school_bench(uuid)
  from public, anon, authenticated;
-- Each of these works out who is asking by itself.
grant execute on function
  private.pause_sub(uuid, boolean), private.save_note(uuid, text), private.set_call_order(jsonb),
  private.save_school_details(text, integer, integer, text[]), private.my_known_invites(), private.take_back_known_invite(uuid),
  private.sub_inviters(uuid), private.school_bench(uuid),
  public.pause_sub(uuid, boolean), public.save_note(uuid, text), public.set_call_order(jsonb),
  public.save_school_details(text, integer, integer, text[]), public.my_known_invites(), public.take_back_known_invite(uuid),
  public.sub_inviters(uuid), public.school_bench(uuid)
  to authenticated;
grant execute on function
  public.prepare_known_invite(uuid, uuid, text, text, text, text, date), public.known_invite_sent(uuid),
  public.prepare_account_deletion(uuid)
  to service_role;

-- No policies on purpose. The functions above are the only way in.
alter table public.bench_orders enable row level security;
alter table public.known_invites enable row level security;
revoke all on public.bench_orders, public.known_invites from anon, authenticated;
grant all on public.bench_orders, public.known_invites to service_role;
