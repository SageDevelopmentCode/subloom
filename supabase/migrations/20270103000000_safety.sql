-- When someone is worried: a safety report, and a pause by our team while it looks.
--
-- There are three pauses, and they never mix. `subs.paused_at` is a sub taking a break. `matches.paused_at` is a
-- school pausing one sub on its own bench. `team_pauses` is this one: our team, for everyone at once. It never
-- touches `status`, because that would end every match they have.
--
-- Whoever is reported never learns who it was, or which day. Nothing here goes on a lock screen, to Discord or in
-- the Activity list with a name or a reason.

-- Tables -------------------------------------------------------------------------------------------

alter table public.match_reports
  drop constraint match_reports_reason_check,
  add constraint match_reports_reason_check check (reason in ('child', 'person', 'place', 'harass', 'unsafe', 'rude', 'money', 'fake', 'other')),
  drop constraint match_reports_note_check,
  add constraint match_reports_note_check check (char_length(note) between 1 and 2000),
  -- The day they were on when they told us, if there was one.
  add column shift_id uuid references public.shifts (id) on delete set null,
  -- "Someone is in danger now."
  add column danger boolean not null default false,
  -- When someone on the team opened it. Whoever sent it can see that.
  add column read_at timestamptz,
  add column checks text[] not null default '{}' check (checks <@ array['hotline', 'school', 'sub']),
  -- What we told whoever sent it.
  add column answer text check (char_length(answer) between 1 and 1000),
  -- Discord hears once before each promise runs out.
  add column read_warned_at timestamptz,
  add column decide_warned_at timestamptz;
create index match_reports_shift_id_idx on public.match_reports (shift_id);

-- "Add more details." `id` is made on the phone.
create table public.match_report_notes (
  id uuid primary key,
  report_id uuid not null references public.match_reports (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null
);
create index match_report_notes_report_id_idx on public.match_report_notes (report_id, created_at);

create table public.team_pauses (
  id uuid primary key default gen_random_uuid(),
  person uuid not null references public.profiles (id) on delete cascade,
  school_id uuid references public.schools (id) on delete cascade,
  sub_id uuid references public.subs (id) on delete cascade,
  -- What it is about. The person only hears that someone told us something.
  report_id uuid references public.match_reports (id) on delete set null,
  -- Who paused them. Null when the report did, before anyone read it.
  made_by uuid references public.profiles (id) on delete set null,
  made_at timestamptz not null,
  decide_by timestamptz not null,
  -- What we tell or ask them. Never who told us, or about which day.
  question text check (char_length(question) between 1 and 1000),
  asked_at timestamptz,
  -- Their side.
  words text check (char_length(words) between 1 and 2000),
  said_at timestamptz,
  call_at timestamptz,
  ended_at timestamptz,
  ended_as text check (ended_as in ('back', 'off')),
  ended_by uuid references public.profiles (id) on delete set null,
  answer text check (char_length(answer) between 1 and 1000),
  warned_at timestamptz,
  constraint team_pauses_one_side check ((school_id is null) <> (sub_id is null)),
  constraint team_pauses_ended check ((ended_at is null) = (ended_as is null))
);
comment on table public.team_pauses is 'Our team paused someone. Not a break (subs.paused_at), and not a school pausing one sub (matches.paused_at).';
create unique index team_pauses_open_idx on public.team_pauses (person) where ended_at is null;
create index team_pauses_person_idx on public.team_pauses (person, made_at desc);
create index team_pauses_school_id_idx on public.team_pauses (school_id);
create index team_pauses_sub_id_idx on public.team_pauses (sub_id);
create index team_pauses_report_id_idx on public.team_pauses (report_id);
create index team_pauses_made_by_idx on public.team_pauses (made_by);
create index team_pauses_ended_by_idx on public.team_pauses (ended_by);

-- The booked days a pause changed. 'off': someone else has to come, or the day is off. 'stop': they were there already.
create table public.pause_days (
  pause_id uuid not null references public.team_pauses (id) on delete cascade,
  shift_id uuid not null references public.shifts (id) on delete cascade,
  how text not null check (how in ('off', 'stop')),
  at timestamptz not null,
  primary key (pause_id, shift_id)
);
create index pause_days_shift_id_idx on public.pause_days (shift_id);

-- Someone who was not approved, or has to send one more thing, and wants a person to look or to call.
create table public.team_asks (
  id uuid primary key default gen_random_uuid(),
  person uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('look_again', 'not_me', 'call')),
  words text check (char_length(words) between 1 and 1000),
  made_at timestamptz not null,
  handled_at timestamptz,
  handled_by uuid references public.profiles (id) on delete set null
);
create unique index team_asks_open_idx on public.team_asks (person, kind) where handled_at is null;
create index team_asks_handled_by_idx on public.team_asks (handled_by);

-- Someone we paused or took off, so a new sign-up by the same person is noticed. The email and the phone can only be
-- compared, never read. Rows go after a year.
create table private.known_people (
  id uuid primary key default gen_random_uuid(),
  -- Not a key: it stays when the account is gone.
  person uuid not null,
  name text not null,
  email_key text,
  phone_key text,
  why text not null check (why in ('paused', 'off')),
  at timestamptz not null
);
create index known_people_person_idx on private.known_people (person);
alter table private.known_people enable row level security;
revoke all on private.known_people from public, anon, authenticated;

-- Someone had to stop in the middle of a day. They keep it with their hours, and the rest is a day of its own.
alter table public.shifts add column left_at timestamptz, add column rest_of uuid references public.shifts (id) on delete set null;
create index shifts_rest_of_idx on public.shifts (rest_of);
drop index public.shifts_one_per_teacher_idx;
create unique index shifts_one_per_teacher_idx on public.shifts (teacher_id, day) where status in ('asking', 'booked', 'nobody') and left_at is null;

-- Small helpers -----------------------------------------------------------------------------------

create function private.is_held(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_pauses p where p.person = is_held.person and p.ended_at is null);
$$;

create function private.sub_is_held(sub uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_pauses p where p.sub_id = sub and p.ended_at is null);
$$;

create function private.school_is_held(school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_pauses p where p.school_id = school and p.ended_at is null);
$$;

-- As before, except while our team has them paused. What they still need then, such as clocking out, their hours and
-- their pay, asks pay_school() and pay_sub(), which let everyone in who has something to settle.
create or replace function private.open_school() returns uuid
language sql stable security definer set search_path = '' as $$
  select h.id from public.schools h where h.owner_id = (select auth.uid()) and h.status = 'approved' and not private.is_held(h.owner_id);
$$;
create or replace function private.open_sub() returns uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.subs s where s.user_id = (select auth.uid()) and s.status = 'approved' and not private.is_held(s.user_id);
$$;

create function private.say_held() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.is_held((select auth.uid())) then
    raise exception 'Our team paused this account.' using errcode = 'P0001', hint = 'held';
  end if;
end;
$$;

create or replace function private.need_school() returns uuid
language plpgsql stable set search_path = '' as $$
declare
  school uuid := private.open_school();
begin
  perform private.say_held();
  if school is null then
    raise exception 'Only an approved school can do that.' using errcode = '42501';
  end if;
  return school;
end;
$$;

create or replace function private.hold_me() returns uuid
language plpgsql set search_path = '' as $$
declare
  me uuid := private.open_sub();
begin
  perform private.say_held();
  if me is null then
    raise exception 'Only an approved sub can do that.' using errcode = '42501';
  end if;
  perform 1 from public.subs s where s.id = me for update;
  return me;
end;
$$;

-- As before, for everyone with a day to settle: also someone our team paused or took off.
create or replace function private.hold_mine(shift uuid) returns public.shifts
language plpgsql set search_path = '' as $$
#variable_conflict use_variable
declare
  me uuid := private.pay_sub();
  current public.shifts;
begin
  perform 1 from public.covers c join public.shifts x on x.cover_id = c.id where x.id = shift and x.sub_id = me for no key update of c;
  select * into current from public.shifts x where x.id = shift and x.sub_id = me and x.status = 'booked';
  if current.id is null then
    raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
  end if;
  return current;
end;
$$;

create or replace function private.hold_shift(shift uuid) returns public.shifts
language plpgsql set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := private.pay_school();
  current public.shifts;
begin
  if school is null then
    raise exception 'Only a school can do that.' using errcode = '42501';
  end if;
  perform 1 from public.covers c join public.shifts x on x.cover_id = c.id where x.id = shift and x.school_id = school for no key update of c;
  select * into current from public.shifts x where x.id = shift and x.school_id = school;
  if current.id is null then
    raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
  end if;
  return current;
end;
$$;

create or replace function private.answer_mark(mark uuid, answer text, words text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shift_marks;
begin
  select * into current from public.shift_marks m where m.id = mark and m.sub_id = private.pay_sub() for update;
  if current.id is null or current.counted is not true then
    raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
  end if;
  if answer is null or answer not in ('was_there', 'told_first', 'they_cancelled', 'right') then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  if current.answer is not null then return; end if;
  if current.counted_at + interval '2 days' <= private.clock() then
    raise exception 'The two days are over.' using errcode = 'P0001', hint = 'answer_late';
  end if;
  update public.shift_marks m set answer = answer, words = nullif(btrim(words), ''), answered_at = private.clock() where m.id = mark;
end;
$$;

create or replace function private.count_mark(mark uuid, counts boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shift_marks;
begin
  select * into current from public.shift_marks m where m.id = mark and m.school_id = private.pay_school() for update;
  if current.id is null or counts is null or not current.short then
    raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
  end if;
  if current.counted is not null then return; end if;
  update public.shift_marks m set counted = counts, counted_at = private.clock() where m.id = mark;
  if counts then
    perform private.alert(s.user_id, 'mark', 'Your side counts too', format('%s says you cancelled late for %s.', h.name, private.day_words(current.day, private.zone_of(h.zip))), '/day/mark/' || mark, false, private.clock() + interval '2 days')
    from public.subs s, public.schools h where s.id = current.sub_id and h.id = current.school_id;
  end if;
end;
$$;

-- What someone gets when there is news about their account. It is the same for all of it, so a lock screen, Discord and
-- the Activity list never say what it is about.
create function private.quiet_alert(person uuid, href text) returns void
language sql security definer set search_path = '' as $$
  select private.alert(person, 'account', 'News from Subloom', 'Please open the app to read it.', href, true, private.clock() + interval '7 days');
$$;

create function private.team_page(path text) returns text
language sql stable security definer set search_path = '' as $$
  select rtrim(coalesce(nullif((select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'admin_url'), ''), 'http://localhost:3000'), '/') || path;
$$;

-- A post in the sign-ups channel. It never has a name or what was said, and never stops anyone.
create function private.tell_team(title text, path text, urgent boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.post_to_discord('DISCORD_SIGNUPS_WEBHOOK_URL', jsonb_build_object('embeds', jsonb_build_array(jsonb_build_object(
    'title', title, 'description', private.team_page(path), 'color', case when urgent then 13189455 else 14723100 end, 'timestamp', now()
  ))));
exception when others then
  raise warning 'Could not tell the team: %', sqlerrm;
end;
$$;

-- Knowing someone again ------------------------------------------------------------------------------

-- The key is made here, for this database only.
do $$
begin
  if not exists (select 1 from vault.secrets s where s.name = 'people_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'people_key', 'Scrambles the email and phone of someone we paused or took off.');
  end if;
end;
$$;

create function private.scramble(value text) returns text
language sql stable security definer set search_path = '' as $$
  select encode(extensions.hmac(value, (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'people_key'), 'sha256'), 'hex') where value <> '';
$$;

create function private.remember(person uuid, why text) returns void
language sql security definer set search_path = '' as $$
  insert into private.known_people (person, name, email_key, phone_key, why, at)
  select p.id, lower(regexp_replace(btrim(coalesce(p.full_name, '')), '\s+', ' ', 'g')), private.scramble(lower(u.email)), private.scramble(right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 10)), why, private.clock()
  from public.profiles p join auth.users u on u.id = p.id where p.id = person;
$$;

-- Others we paused or took off who may be the same person. A name alone can be two people, so it says what matches.
create function private.look_alikes(person uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('why', k.why, 'at', k.at, 'same', k.same) order by k.at desc), '[]')
  from (
    select distinct on (n.person) n.why, n.at,
      array_remove(array[case when n.email_key = me.email_key then 'email' end, case when n.phone_key = me.phone_key then 'phone' end, case when n.name = me.name then 'name' end], null) as same
    from private.known_people n, (
      select lower(regexp_replace(btrim(coalesce(p.full_name, '')), '\s+', ' ', 'g')) as name, private.scramble(lower(u.email)) as email_key,
        private.scramble(right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 10)) as phone_key
      from public.profiles p join auth.users u on u.id = p.id where p.id = look_alikes.person
    ) as me
    where n.person <> look_alikes.person and (n.email_key = me.email_key or n.phone_key = me.phone_key or (n.name = me.name and n.name like '% %'))
    order by n.person, n.why = 'off' desc, n.at desc
  ) as k;
$$;

select cron.schedule('forget-known-people', '35 9 * * *', $$delete from private.known_people where at < now() - interval '1 year'$$);

-- Asking the bench, without anyone our team paused -----------------------------------------------------

create or replace function private.line_up(school uuid, hours tstzrange[]) returns table (match_id uuid, sub_id uuid, place bigint, state text)
language sql stable security definer set search_path = '' as $$
  with own as (
    select private.zone_of_school(school) as zone, private.clock() at time zone private.zone_of_school(school) as clock
  ), first as (
    select (min(lower(h)) at time zone own.zone)::date as day from own, unnest(hours) as h group by own.zone
  )
  select m.id, s.id,
    row_number() over (order by array_position(o.match_ids, m.id) nulls last, m.benched_at, m.id),
    case
      when m.paused_at is not null then 'paused'
      when s.paused_at is not null then 'away'
      when exists (select 1 from unnest(hours) as h where private.is_taken(s.id, school, h) or not private.is_free(s, h, own.zone)) then 'busy'
      -- Good on the day itself, not only today.
      when exists (select 1 from unnest(hours) as h where (lower(h) at time zone own.zone)::date >= m.check_finished_on + interval '1 year') then 'check'
      when exists (
        select 1 from public.asks a
        join public.ask_days d on d.ask_id = a.id
        join public.shifts x on x.id = d.shift_id
        join unnest(hours) as h on private.with_travel(tstzrange(x.starts_at, x.ends_at), x.school_id <> school) && h
        where a.sub_id = s.id and a.status = 'waiting' and a.answer_by > private.clock()
          and x.status in ('asking', 'nobody') and (a.pace = 'today' or x.school_id = school)
      ) then 'held'
      when first.day = own.clock::date and own.clock::time < time '07:00' and s.early_alerts is not true then 'asleep'
      else 'ok'
    end
  from own, first, public.matches m
  join public.subs s on s.id = m.sub_id and s.status = 'approved' and not private.is_held(s.user_id)
  left join public.bench_orders o on o.school_id = m.school_id
    and o.day = (select (array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])[extract(isodow from first.day)::integer] from first)
  where m.school_id = school and m.status = 'bench';
$$;

-- As before, except that a school we paused or took off asks nobody. What it was asking waits until it is back.
create or replace function private.move_on(cover uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.covers;
  clock timestamptz := private.clock();
  open uuid[];
  one uuid;
  lost public.shifts;
  owner uuid;
  zone text;
begin
  select * into current from public.covers c where c.id = cover for no key update;
  if current.id is null then return; end if;
  update public.asks a set status = 'no_answer', answered_at = clock where a.cover_id = cover and a.status = 'waiting' and a.answer_by <= clock;
  update public.shifts x set status = 'nobody', nobody_at = clock, nobody_again_at = clock where x.cover_id = cover and x.status = 'asking' and x.ends_at <= clock;
  if exists (select 1 from public.schools h where h.id = current.school_id and (h.status <> 'approved' or private.is_held(h.owner_id))) then
    update public.asks a set status = 'closed', answered_at = clock where a.cover_id = cover and a.status = 'waiting';
    return;
  end if;
  perform private.close_asks(cover);
  open := array(select x.id from public.shifts x where x.cover_id = cover and x.status = 'asking' order by x.starts_at);
  if cardinality(open) = 0 then return; end if;

  if cardinality(open) > 1 and not current.split then
    if private.ask_next(current, open) then return; end if;
    update public.covers c set split = true where c.id = cover returning * into current;
  end if;

  select h.owner_id, private.zone_of(h.zip) into owner, zone from public.schools h where h.id = current.school_id;
  foreach one in array open loop
    if private.ask_next(current, array[one]) then continue; end if;
    update public.shifts x set status = 'nobody', nobody_at = clock, nobody_seen_at = null, nobody_again_at = null where x.id = one returning * into lost;
    perform private.alert(owner, 'nobody', format('No one can cover %s', private.day_words(lost.day, zone)), 'We asked everyone who is free. Pick a backup plan.', '/day/' || one, true, lost.ends_at);
  end loop;
end;
$$;

-- As before. A sub who left in the middle keeps that day, and it doesn't stand in the way of the rest of it.
create or replace function private.ask_again(shift uuid, offer integer) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_shift(shift);
begin
  perform private.need_school();
  -- Somebody said yes in the meantime, or it is already going on.
  if current.status in ('booked', 'asking') then return; end if;
  if current.ends_at <= private.clock() + interval '30 minutes' then
    raise exception 'That day is over.' using errcode = 'P0001', hint = 'day_over';
  end if;
  if exists (
    select 1 from public.shifts x where x.teacher_id = current.teacher_id and x.day = current.day and x.id <> shift and x.left_at is null and x.status in ('asking', 'booked', 'nobody')
  ) then
    raise exception 'This teacher is already out that day.' using errcode = 'P0001', hint = 'already_out';
  end if;
  update public.covers c set round = c.round + 1, offer = coalesce(offer, c.offer) where c.id = current.cover_id;
  update public.shifts x
  set status = 'asking', plan_b = null, cancelled_at = null, cancelled_by = null, match_id = null, sub_id = null, hourly_rate = null, booked_at = null, nobody_at = null
  where x.id = shift or (x.cover_id = current.cover_id and x.status = 'nobody');
  perform private.move_on(current.cover_id);
end;
$$;

create or replace function private.search_subs(
  days text[], age_from integer, age_to integer, must text[], within integer, top_rate integer, skip integer, take integer
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  home public.schools;
  result jsonb;
begin
  perform private.say_held();
  select * into home from public.schools s where s.id = private.open_school();
  if home.id is null then
    raise exception 'Only an approved school can do that.' using errcode = '42501';
  end if;

  with near as materialized (
    select s.id, s.created_at, private.zip_miles(home.zip, s.zip) as miles, s.miles as goes,
      s.week_confirmed_at > now() - interval '14 days' as fresh,
      (select count(*) from unnest(days) as d (day) where d.day = any (s.free_mornings) or d.day = any (s.free_afternoons)) as fits
    from public.subs s
    where s.status = 'approved' and s.state = home.state and s.paused_at is null and not private.is_held(s.user_id)
      and (top_rate is null or s.hourly_rate <= top_rate)
      and (coalesce(cardinality(days), 0) = 0 or s.free_mornings && days or s.free_afternoons && days)
      and (age_from is null or age_to is null or exists (
        select 1 from unnest(s.age_groups) as g (span)
        where split_part(replace(g.span, '+', '-18'), '-', 1)::integer <= age_to
          and split_part(replace(g.span, '+', '-18'), '-', 2)::integer >= age_from
      ))
      -- Only what the team has checked counts as having it.
      and not exists (
        select 1 from unnest(must) as want (kind)
        where not exists (
          select 1 from public.sub_credentials c
          where c.sub_id = s.id and c.kind = want.kind and c.status = 'checked'
            and (c.good_until is null or c.good_until >= (now() at time zone 'America/Chicago')::date)
        )
      )
      and not exists (select 1 from public.matches m where m.school_id = home.id and m.sub_id = s.id and m.status = 'bench')
  ), found as (
    select n.* from near n
    -- As far as the school wants to look, and never further than the sub wants to go.
    where (n.miles is null or n.miles <= least(coalesce(within, n.goes), n.goes))
      and private.ask_again_at(home.id, n.id) is null
  ), page as (
    select f.*, row_number() over (order by f.fits desc, f.fresh desc, f.miles nulls last, f.created_at, f.id) as place
    from found f
    order by place
    offset greatest(coalesce(skip, 0), 0) limit least(greatest(coalesce(take, 20), 0), 50)
  )
  select jsonb_build_object(
    'total', (select count(*) from found),
    'subs', coalesce((select jsonb_agg(private.sub_view(page.id, home.id) order by page.place) from page), '[]')
  ) into result;
  return result;
end;
$$;

create or replace function private.find_schools() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.subs;
begin
  perform private.say_held();
  select * into me from public.subs s where s.id = private.open_sub();
  if me.id is null then
    raise exception 'Only an approved sub can do that.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(private.school_card(near.id, me.id) order by near.again is not null, near.fits desc, near.miles nulls last, near.id)
    from (
      select * from (
        select home.id, private.zip_miles(home.zip, me.zip) as miles, private.ask_school_again_at(home.id, me.id) as again,
          cardinality(private.shared_days(o.days, me.free_mornings || me.free_afternoons)) as fits
        from public.school_openings o join public.schools home on home.id = o.school_id
        where o.on_at is not null and home.status = 'approved' and not private.is_held(home.owner_id) and home.state = me.state
          and coalesce(private.zip_miles(home.zip, me.zip) <= me.miles, true)
          and not exists (
            select 1 from public.matches m where m.school_id = home.id and m.sub_id = me.id
              and private.match_status(m) in ('invited', 'talking', 'bench')
          )
      ) as listed
      order by listed.again is not null, listed.fits desc, listed.miles nulls last, listed.id
      limit 100
    ) as near
  ), '[]');
end;
$$;

-- As before, and nobody can start something with a sub our team paused. It doesn't say why.
create or replace function private.refuse_when_paused() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.subs s where s.id = new.sub_id and s.paused_at is not null) then
    raise exception 'This sub is taking a break.' using errcode = 'P0001', hint = 'sub_paused';
  end if;
  if private.sub_is_held(new.sub_id) then
    raise exception 'This sub is not available.' using errcode = 'P0001', hint = 'sub_away';
  end if;
  return new;
end;
$$;

create function private.refuse_when_held() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches;
begin
  if tg_table_name = 'bench_requests' then
    if private.school_is_held(new.school_id) then
      raise exception 'This school is not looking right now.' using errcode = 'P0001', hint = 'school_gone';
    end if;
    return new;
  end if;
  -- They could not read it.
  select * into m from public.matches x where x.id = new.match_id;
  if (new.side = 'school' and private.sub_is_held(m.sub_id)) or (new.side = 'sub' and private.school_is_held(m.school_id)) then
    raise exception 'They are not available.' using errcode = 'P0001', hint = 'not_available';
  end if;
  return new;
end;
$$;
create trigger refuse_when_held before insert on public.bench_requests for each row execute function private.refuse_when_held();
create trigger refuse_when_held before insert on public.match_messages for each row execute function private.refuse_when_held();

-- Someone who has to stop in the middle of a day --------------------------------------------------------

-- Asks the bench for what is left of a day. Whoever was there keeps their own part and their hours. Null when less than
-- an hour is left, because nobody can come for that. The cover has to be locked.
create function private.cover_rest(x public.shifts) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  starts timestamptz := greatest(x.starts_at, date_bin('15 minutes', private.clock() + interval '14 minutes 59 seconds', timestamptz '2020-01-01'));
  cover uuid;
  made uuid;
begin
  select r.id into made from public.shifts r where r.rest_of = x.id and r.status <> 'cancelled';
  if made is not null then return made; end if;
  if x.ends_at - starts < interval '1 hour' then return null; end if;
  update public.shifts w set left_at = private.clock() where w.id = x.id;
  insert into public.covers (school_id, teacher_id, request, part, offer)
  select x.school_id, x.teacher_id, gen_random_uuid(), 'day', c.offer from public.covers c where c.id = x.cover_id returning id into cover;
  insert into public.shifts (cover_id, school_id, teacher_id, day, starts_at, ends_at, rest_of)
  values (cover, x.school_id, x.teacher_id, x.day, starts, x.ends_at, x.id) returning id into made;
  perform private.move_on(cover);
  return made;
end;
$$;

-- A pause ---------------------------------------------------------------------------------------------

-- Lets go of the booked days that are close: from now until three days from now. The ones after that wait, so a report
-- that was not true costs little. The job runs this each minute, so they go one by one as they come near.
create function private.let_go(pause uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  p public.team_pauses;
  x public.shifts;
  t public.shift_times;
  one record;
  zone text;
  rest uuid;
begin
  select * into p from public.team_pauses w where w.id = pause and w.ended_at is null;
  if p.id is null then return; end if;
  for one in
    select s.id, s.cover_id from public.shifts s
    where s.status = 'booked' and (s.sub_id = p.sub_id or s.school_id = p.school_id)
      and s.ends_at > private.clock() and s.starts_at <= private.clock() + interval '3 days'
      and not exists (select 1 from public.pause_days d where d.pause_id = pause and d.shift_id = s.id and d.how = 'stop')
    order by s.cover_id, s.id
  loop
    perform 1 from public.covers c where c.id = one.cover_id for no key update;
    select * into x from public.shifts s where s.id = one.id and s.status = 'booked' and (s.sub_id = p.sub_id or s.school_id = p.school_id);
    select * into t from public.shift_times s where s.shift_id = one.id;
    if x.id is null or t.out_at is not null then continue; end if;
    zone := private.zone_of_school(x.school_id);
    if t.in_at is not null then
      -- A sub who is teaching finishes at a school we paused: nobody leaves kids alone because of us.
      if p.sub_id is null then continue; end if;
      insert into public.pause_days (pause_id, shift_id, how, at) values (pause, x.id, 'stop', private.clock());
      rest := private.cover_rest(x);
      perform private.alert(h.owner_id, 'sub_stop', 'Someone has to take over now',
        format('%s has to stop. ', private.name_of_sub(x.sub_id)) || case when rest is not null then 'We are asking for the rest of the day.' else 'The day is almost over.' end, '/day/' || x.id, true, x.ends_at)
      from public.schools h where h.id = x.school_id;
      continue;
    end if;
    insert into public.pause_days (pause_id, shift_id, how, at) values (pause, x.id, 'off', private.clock()) on conflict on constraint pause_days_pkey do update set at = excluded.at;
    if p.sub_id is not null then
      -- It never counts against them, and they can be asked again if they are back in time.
      delete from public.ask_days d using public.asks a where d.shift_id = x.id and a.id = d.ask_id and a.sub_id = p.sub_id;
      perform private.reopen(x, private.name_of_sub(x.sub_id));
      perform private.move_on(x.cover_id);
    else
      update public.shifts s set status = 'cancelled', cancelled_at = private.clock(), cancelled_by = 'team' where s.id = x.id;
      perform private.alert(s.user_id, 'cancelled', format('Your shift %s is off', private.day_words(x.day, zone)), 'This never counts against you.', '/day/' || x.id, true, x.ends_at)
      from public.subs s where s.id = x.sub_id;
    end if;
  end loop;
end;
$$;

-- Pauses a school or a sub, or finds the pause that is there. `report` is what it is about.
create function private.hold_person(school uuid, sub uuid, report uuid, by_whom uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  who uuid := coalesce(private.owner_of(school), private.user_of(sub));
  made uuid;
  cover uuid;
begin
  insert into public.team_pauses (person, school_id, sub_id, report_id, made_by, made_at, decide_by)
  values (who, school, sub, report, by_whom, private.clock(), private.clock() + interval '3 days')
  on conflict (person) where ended_at is null do nothing returning id into made;
  if made is null then
    return (select p.id from public.team_pauses p where p.person = who and p.ended_at is null);
  end if;
  -- What was only a question is taken back.
  for cover in
    select distinct a.cover_id from public.asks a join public.covers c on c.id = a.cover_id
    where a.status = 'waiting' and (a.sub_id = sub or c.school_id = school) order by 1
  loop
    perform 1 from public.covers c where c.id = cover for no key update;
    update public.asks a set status = 'closed', answered_at = private.clock() where a.cover_id = cover and a.status = 'waiting' and (sub is null or a.sub_id = sub);
    perform private.move_on(cover);
  end loop;
  perform private.let_go(made);
  perform private.quiet_alert(who, '/paused');
  return made;
end;
$$;

create function private.release(pause uuid, how text, words text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  p public.team_pauses;
  cover uuid;
  one record;
begin
  update public.team_pauses w set ended_at = private.clock(), ended_as = how, ended_by = (select auth.uid()), answer = nullif(btrim(words), '')
  where w.id = pause and w.ended_at is null returning w.* into p;
  if p.id is null or how <> 'back' then return; end if;
  -- A day nobody took is asked for again, and they can be the one. A day someone else took stays with them.
  for cover in
    select distinct x.cover_id from public.shifts x join public.covers c on c.id = x.cover_id
    where x.status in ('asking', 'nobody') and x.ends_at > private.clock() + interval '30 minutes'
      and (x.school_id = p.school_id or exists (select 1 from public.pause_days d where d.pause_id = pause and d.shift_id = x.id and d.how = 'off'))
    order by 1
  loop
    perform 1 from public.covers c where c.id = cover for no key update;
    update public.shifts x set status = 'asking', nobody_at = null, nobody_seen_at = null, nobody_again_at = null
    where x.cover_id = cover and x.status = 'nobody' and x.starts_at > private.clock();
    perform private.move_on(cover);
  end loop;
  -- A sub who is still with the kids can stay, unless someone already said yes to the rest of the day.
  for one in
    select x.id, x.school_id, x.ends_at, r.id as rest, r.cover_id from public.pause_days d
    join public.shifts x on x.id = d.shift_id and x.status = 'booked' and x.ends_at > private.clock()
    join public.shift_times t on t.shift_id = x.id and t.out_at is null
    left join public.shifts r on r.rest_of = x.id and r.status <> 'cancelled'
    where d.pause_id = pause and d.how = 'stop' order by r.cover_id
  loop
    if one.rest is not null then
      perform 1 from public.covers c where c.id = one.cover_id for no key update;
      update public.shifts r set status = 'cancelled', cancelled_at = private.clock(), cancelled_by = 'team' where r.id = one.rest and r.status in ('asking', 'nobody');
      if not found then continue; end if;
      perform private.move_on(one.cover_id);
      update public.shifts x set left_at = null where x.id = one.id;
    end if;
    perform private.alert(h.owner_id, 'sub_stop', format('%s can stay today', private.name_of_sub(p.sub_id)), 'You do not need anyone else for this day.', '/day/' || one.id, false, one.ends_at)
    from public.schools h where h.id = one.school_id;
  end loop;
  perform private.quiet_alert(p.person, '/home');
end;
$$;

-- Taking someone off ends a pause too, whichever page of the website did it.
create function private.taken_off() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := case tg_table_name when 'schools' then to_jsonb(new) ->> 'owner_id' else to_jsonb(new) ->> 'user_id' end;
begin
  -- Someone who was not paused first can be with the kids right now, or booked tomorrow. A pause tells the school.
  perform private.hold_person(case tg_table_name when 'schools' then new.id end, case tg_table_name when 'subs' then new.id end, null, (select auth.uid()));
  perform private.release(p.id, 'off', null) from public.team_pauses p where p.person = who and p.ended_at is null;
  perform private.remember(who, 'off');
  return null;
end;
$$;
-- The name puts it before close_matches, so the pause is over by the time their matches end.
create trigger a_taken_off after update of status on public.schools for each row when (old.status = 'approved' and new.status = 'declined') execute function private.taken_off();
create trigger a_taken_off after update of status on public.subs for each row when (old.status = 'approved' and new.status = 'declined') execute function private.taken_off();

-- The phone of whoever is paused looks again, and so do those of everyone who works with them.
create function private.ping_pause() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'account', 'person:' || new.person, true);
  perform realtime.send('{}'::jsonb, 'days', 'person:' || new.person, true);
  if tg_op = 'INSERT' or (new.ended_at is not null and old.ended_at is null) then
    perform realtime.send(jsonb_build_object('match', m.id), 'match', 'person:' || case when new.sub_id is not null then private.owner_of(m.school_id) else private.user_of(m.sub_id) end, true)
    from public.matches m where (m.sub_id = new.sub_id or m.school_id = new.school_id) and m.status in ('talking', 'bench');
  end if;
  return null;
exception when others then
  -- The app also looks again whenever it is opened.
  raise warning 'Could not ping about a pause: %', sqlerrm;
  return null;
end;
$$;
create trigger ping_pause after insert or update on public.team_pauses for each row execute function private.ping_pause();

-- The phone of whoever told us looks again once a person read it or decided. Nobody else hears a thing.
create function private.ping_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'match', 'person:' || case new.side when 'school' then private.owner_of(m.school_id) else private.user_of(m.sub_id) end, true)
  from public.matches m where m.id = new.match_id;
  return null;
exception when others then
  -- The app also looks again whenever it is opened.
  raise warning 'Could not ping about a report: %', sqlerrm;
  return null;
end;
$$;
create trigger ping_report after update of read_at, handled_at on public.match_reports for each row
  when (old.read_at is distinct from new.read_at or old.handled_at is distinct from new.handled_at) execute function private.ping_report();

-- Reporting -------------------------------------------------------------------------------------------

-- One report about the other side, from a chat or a day. `id` is made on the phone, so sending it twice is still one.
-- Returns whether the other side is paused because of it.
--
-- Only real danger pauses someone before our team has read it: a child, or someone in danger now, and only from
-- someone who had a day with them. Someone with an open report against them never pauses the other side by answering
-- with one, and nobody can pause the same person again after our team let them back.
create function private.send_report(id uuid, match uuid, shift uuid, reason text, danger boolean, note text, and_end boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  m public.matches;
  side text;
  other text;
  serious boolean := reason = 'child' or coalesce(danger, false);
  pauses boolean := false;
begin
  select w.* into m from public.matches w where w.id = match and (w.school_id = private.pay_school() or w.sub_id = private.pay_sub());
  if m.id is null then
    raise exception 'There is no such match.' using errcode = 'P0001', hint = 'match_gone';
  end if;
  side := case when m.school_id = private.pay_school() then 'school' else 'sub' end;
  other := case side when 'school' then 'sub' else 'school' end;
  if exists (select 1 from public.match_reports r where r.id = id) then
    return private.pauses_other(id);
  end if;
  -- Nothing about danger is ever turned away.
  if (select count(*) from public.match_reports r where r.match_id = match and r.side = side and r.handled_at is null) >= (case when serious then 50 else 5 end) then
    raise exception 'We are already reading your reports.' using errcode = 'P0001', hint = 'already_reported';
  end if;
  insert into public.match_reports (id, match_id, side, shift_id, reason, danger, note, created_at)
  values (id, match, side, (select x.id from public.shifts x where x.id = shift and x.school_id = m.school_id and (x.sub_id = m.sub_id or x.match_id = match)),
    reason, coalesce(danger, false), nullif(btrim(note), ''), private.clock());

  pauses := serious
    and exists (
      select 1 from public.shifts x join public.shift_times t on t.shift_id = x.id
      where x.school_id = m.school_id and x.sub_id = m.sub_id and x.status = 'booked' and t.state <> 'missed'
        and (x.starts_at <= private.clock() or t.in_at is not null)
    )
    and not exists (select 1 from public.match_reports r where r.match_id = match and r.side = other and r.handled_at is null)
    and not exists (
      select 1 from public.team_pauses p join public.match_reports r on r.id = p.report_id
      where r.match_id = match and r.side = side and p.ended_as = 'back'
    )
    and exists (select 1 from public.schools h, public.subs s where h.id = m.school_id and s.id = m.sub_id and case side when 'school' then s.status else h.status end = 'approved');
  if pauses then
    perform private.hold_person(case when side = 'sub' then m.school_id end, case when side = 'school' then m.sub_id end, id, null);
  end if;
  perform private.announce_report(id, pauses);
  if coalesce(and_end, false) then
    update public.matches w set status = 'ended', ended_by = side, ended_at = now() where w.id = match and w.status in ('invited', 'talking', 'bench');
  end if;
  return private.pauses_other(id);
end;
$$;

-- Whether this report paused the other side, for whoever sent it. A pause for another reason is not theirs to know.
create function private.pauses_other(report uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_pauses p where p.report_id = report and p.ended_at is null);
$$;

-- The older way in. It works as it did.
create or replace function private.report_match(match uuid, reason text, note text, and_end boolean) returns void
language sql security definer set search_path = '' as $$
  select private.send_report(gen_random_uuid(), match, null, reason, false, note, and_end);
$$;

create function private.is_urgent(r public.match_reports) returns boolean
language sql immutable set search_path = '' as $$ select r.danger or r.reason in ('child', 'person', 'place', 'harass', 'unsafe'); $$;

-- Says that there is something to read, never what was said, or about whom.
drop trigger announce_report on public.match_reports;
drop function private.announce_report();
create function private.announce_report(report uuid, pauses boolean) returns void
language sql security definer set search_path = '' as $$
  select private.tell_team(
    case when pauses then 'Safety report. Someone is paused until you decide. Read it now.' when private.is_urgent(r) then 'Safety report. Read it now.' else 'New report about a chat' end,
    '/reports/' || r.id, private.is_urgent(r)
  ) from public.match_reports r where r.id = report;
$$;

create function private.add_to_report(id uuid, report uuid, words text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  r public.match_reports;
begin
  select w.* into r from public.match_reports w join public.matches m on m.id = w.match_id
  where w.id = report and ((w.side = 'school' and m.school_id = private.pay_school()) or (w.side = 'sub' and m.sub_id = private.pay_sub()));
  if r.id is null or r.handled_at is not null then
    raise exception 'This report is closed.' using errcode = 'P0001', hint = 'report_closed';
  end if;
  if coalesce(btrim(words), '') = '' then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  if exists (select 1 from public.match_report_notes n where n.id = id) then return; end if;
  if (select count(*) from public.match_report_notes n where n.report_id = report) >= 20 then
    raise exception 'We are already reading your reports.' using errcode = 'P0001', hint = 'already_reported';
  end if;
  insert into public.match_report_notes (id, report_id, body, created_at) values (id, report, btrim(words), private.clock());
  perform private.tell_team('Someone added to a report', '/reports/' || report, private.is_urgent(r));
end;
$$;

-- What someone reported, and how far we are. The newest first.
create function private.my_reports() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'match_id', r.match_id, 'shift_id', r.shift_id, 'reason', r.reason, 'danger', r.danger, 'made_at', r.created_at,
    'read_by', r.created_at + interval '1 day', 'read_at', r.read_at, 'decide_by', r.created_at + interval '3 days', 'told_at', r.handled_at, 'answer', r.answer,
    'pauses', private.pauses_other(r.id), 'added', (select count(*) from public.match_report_notes n where n.report_id = r.id),
    'name', case r.side when 'school' then private.name_of_sub(m.sub_id) else (select h.name from public.schools h where h.id = m.school_id) end,
    'owes', r.side = 'sub'
  ) order by r.created_at desc), '[]')
  from public.match_reports r join public.matches m on m.id = r.match_id
  where ((r.side = 'school' and m.school_id = private.pay_school()) or (r.side = 'sub' and m.sub_id = private.pay_sub()))
    and (r.handled_at is null or r.handled_at > private.clock() - interval '30 days');
$$;

-- Someone who is paused ----------------------------------------------------------------------------------

-- Their own pause while it lasts, and how it ended for two weeks after. Never who told us, or about which day.
create function private.my_pause() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'at', p.made_at, 'decide_by', p.decide_by, 'told', p.report_id is not null, 'question', p.question, 'asked_at', p.asked_at,
    'words', p.words, 'said_at', p.said_at, 'call_at', p.call_at, 'ended_at', p.ended_at, 'ended_as', p.ended_as, 'answer', p.answer,
    'off', (select count(*) from public.pause_days d where d.pause_id = p.id and d.how = 'off')
  )
  from public.team_pauses p
  where p.person = (select auth.uid()) and (p.ended_at is null or (p.ended_as = 'back' and p.ended_at > private.clock() - interval '14 days'))
  order by p.ended_at is null desc, p.made_at desc limit 1;
$$;

create function private.tell_side(words text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  p public.team_pauses;
begin
  if coalesce(btrim(words), '') = '' then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  select * into p from public.team_pauses w where w.person = (select auth.uid()) and w.ended_at is null for update;
  if p.id is null then
    raise exception 'This pause is over.' using errcode = 'P0001', hint = 'pause_over';
  end if;
  if p.words is not distinct from btrim(words) then return; end if;
  update public.team_pauses w set words = btrim(words), said_at = private.clock() where w.id = p.id;
  perform private.tell_team('Someone who is paused told us their side', private.pause_page(p), false);
end;
$$;

create function private.ask_for_call() returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.team_pauses;
begin
  update public.team_pauses w set call_at = private.clock() where w.person = (select auth.uid()) and w.ended_at is null and w.call_at is null returning w.* into p;
  if p.id is null then return; end if;
  perform private.tell_team('Someone who is paused asks us to call', private.pause_page(p), false);
end;
$$;

create function private.pause_page(p public.team_pauses) returns text
language sql immutable set search_path = '' as $$
  select case when p.report_id is not null then '/reports/' || p.report_id when p.school_id is not null then '/schools/' || p.school_id else '/subs/' || p.sub_id end;
$$;

-- Not approved, or one more thing -------------------------------------------------------------------------

create function private.ask_team(what text, words text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  me uuid := (select auth.uid());
  path text;
  status text;
  made uuid;
begin
  select '/schools/' || h.id, h.status into path, status from public.schools h where h.owner_id = me;
  if path is null then select '/subs/' || s.id, s.status into path, status from public.subs s where s.user_id = me; end if;
  if status is null or status not in ('needs_more', 'declined') or (what <> 'call' and status <> 'declined') then
    raise exception 'Something changed.' using errcode = 'P0001', hint = 'out_of_step';
  end if;
  insert into public.team_asks (person, kind, words, made_at) values (me, what, nullif(btrim(words), ''), private.clock())
  on conflict (person, kind) where handled_at is null do nothing returning id into made;
  if made is null then return; end if;
  perform private.tell_team(case what when 'call' then 'Someone asks us to call' when 'not_me' then 'Someone says a match on the list is not them' else 'Someone asks us to look again' end, path, false);
end;
$$;

create function private.my_asks() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', a.kind, 'at', a.made_at) order by a.made_at), '[]')
  from public.team_asks a where a.person = (select auth.uid()) and a.handled_at is null;
$$;

-- An answer about the sign-up is an answer to these.
create function private.asks_answered() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.team_asks a set handled_at = private.clock(), handled_by = (select auth.uid())
  where a.handled_at is null and a.person = (case tg_table_name when 'schools' then to_jsonb(new) ->> 'owner_id' else to_jsonb(new) ->> 'user_id' end)::uuid;
  return null;
end;
$$;
create trigger asks_answered after update of status on public.schools for each row when (old.status in ('declined', 'needs_more') and new.status <> old.status) execute function private.asks_answered();
create trigger asks_answered after update of status on public.subs for each row when (old.status in ('declined', 'needs_more') and new.status <> old.status) execute function private.asks_answered();

-- What the job does -----------------------------------------------------------------------------------

-- One that goes wrong must never stop the others.
create function private.tend_pause(pause uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  p public.team_pauses;
begin
  perform private.let_go(pause);
  -- One with a report is reminded about there.
  update public.team_pauses w set warned_at = private.clock()
  where w.id = pause and w.ended_at is null and w.warned_at is null and w.decide_by - interval '12 hours' <= private.clock()
    and not exists (select 1 from public.match_reports r where r.id = w.report_id and r.handled_at is null)
  returning w.* into p;
  if p.id is not null then perform private.tell_team('Decide about a pause within 12 hours. We promised.', private.pause_page(p), true); end if;
exception when others then
  raise warning 'Could not look after pause %: %', pause, sqlerrm;
  perform private.report_error('functions', 'looking after a pause', sqlerrm, sqlstate, null, null, null, false);
end;
$$;

-- We promise to read a report in a day and to answer in three. Discord hears it while there is still time.
create function private.tend_reports() returns void
language plpgsql security definer set search_path = '' as $$
declare
  one uuid;
begin
  for one in
    update public.match_reports r set read_warned_at = private.clock()
    where r.handled_at is null and r.read_at is null and r.read_warned_at is null and r.created_at <= private.clock() - interval '18 hours' returning r.id
  loop
    perform private.tell_team('Read this report within 6 hours. We promised.', '/reports/' || one, true);
  end loop;
  for one in
    update public.match_reports r set decide_warned_at = private.clock()
    where r.handled_at is null and r.decide_warned_at is null and r.created_at <= private.clock() - interval '60 hours' returning r.id
  loop
    perform private.tell_team('Decide about this report within 12 hours. We promised.', '/reports/' || one, true);
  end loop;
exception when others then
  raise warning 'Could not look after the reports: %', sqlerrm;
  perform private.report_error('functions', 'looking after the reports', sqlerrm, sqlstate, null, null, null, false);
end;
$$;

-- Reports from before this are not late now.
update public.match_reports set read_warned_at = now(), decide_warned_at = now() where handled_at is null;

create or replace procedure private.run_days()
language plpgsql as $$
declare
  one uuid;
begin
  -- First, so nobody is asked for a day a pause just opened with an old answer.
  for one in select p.id from public.team_pauses p where p.ended_at is null loop
    perform private.tend_pause(one);
    commit;
  end loop;
  perform private.tend_reports();
  commit;
  for one in select distinct x.cover_id from public.shifts x where x.status in ('asking', 'nobody') and x.ends_at > private.clock() - interval '1 hour' loop
    perform private.tend_cover(one);
    commit;
  end loop;
  for one in
    select x.id from public.shifts x join public.shift_times t on t.shift_id = x.id
    where x.status = 'booked' and x.starts_at < private.clock() + interval '2 days' and x.starts_at > private.clock() - interval '14 days'
      and (x.ends_at > private.clock() - interval '1 day' or t.state in ('open', 'changed', 'answered'))
    order by x.starts_at
  loop
    perform private.tend_shift(one);
    commit;
  end loop;
  perform private.tend_pay();
  commit;
  if exists (select 1 from public.alerts a where a.sent_at is null and a.tries < 5 and a.expires_at > private.clock())
    or exists (select 1 from private.push_tickets t where t.created_at < now() - interval '15 minutes')
  then
    perform private.call_send_alerts();
  end if;
end;
$$;

-- What each side sees -------------------------------------------------------------------------------

-- Who a day was lost to because of a pause, for the school. 'stop' is someone who was there and had to stop. They stop
-- also when they are back by then, if someone else has the rest of the day.
create function private.lost_view(x public.shifts) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', private.name_of_sub(p.sub_id),
    'match_id', (select m.id from public.matches m where m.school_id = x.school_id and m.sub_id = p.sub_id order by m.invited_at desc limit 1), 'how', d.how, 'at', d.at, 'paused', p.ended_at is null, 'back', p.ended_as is not distinct from 'back' and (d.how = 'off' or x.left_at is null))
  from public.pause_days d join public.team_pauses p on p.id = d.pause_id
  where d.shift_id = x.id and p.sub_id is not null and (d.how = 'stop' or x.sub_id is distinct from p.sub_id)
  order by d.at desc limit 1;
$$;

-- As before, also for a school with something to settle, and with what a pause changed. `again` is a day that lost its
-- sub and found another. `off_by_team` went off while the school itself was paused. They
-- can always call a sub who is there, also after we took them off.
create or replace function private.school_days() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', private.clock(), 'offset', private.offset_of(private.clock(), private.zone_of(h.zip)), 'days', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', x.id, 'cover_id', x.cover_id, 'day', x.day, 'starts_at', x.starts_at, 'ends_at', x.ends_at,
      'offset', private.offset_of(x.starts_at, private.zone_of(h.zip)),
      'status', x.status, 'teacher', jsonb_build_object('id', t.id, 'name', t.name, 'room', t.room),
      'has_plan', exists (select 1 from public.teacher_plans p where p.teacher_id = t.id),
      'cover_days', (select count(*) from public.shifts y where y.cover_id = c.id and y.status <> 'cancelled'), 'split', c.split,
      'match_id', x.match_id, 'name', p.full_name, 'phone', case when private.is_on_shift(x) then p.phone end, 'rate', x.hourly_rate, 'booked_at', x.booked_at,
      'asked_at', c.created_at, 'offer', c.offer, 'plan_b', x.plan_b, 'cancelled_at', x.cancelled_at, 'nobody_at', x.nobody_at,
      'quiet_until', case when x.status = 'asking' then private.quiet_until(x, private.zone_of(h.zip)) end,
      'line', private.line_of(x, c),
      'times', private.times_view(x), 'review', private.review_view(x, 'school', 'school'), 'their_review', private.review_view(x, 'sub', 'school'),
      'can_review', private.can_review(x),
      'lost', private.lost_view(x), 'off_by_team', x.status = 'cancelled' and x.cancelled_by = 'team', 'left_at', x.left_at, 'rest_of', x.rest_of, 'rest', (select r.id from public.shifts r where r.rest_of = x.id and r.status <> 'cancelled'),
      'again', x.status = 'booked' and (x.rest_of is not null or exists (select 1 from public.pause_days d where d.shift_id = x.id and d.how = 'off')
        or exists (select 1 from public.shift_marks k where k.shift_id = x.id and k.sub_id <> x.sub_id)),
      'marks', coalesce((select jsonb_agg(private.mark_view(m) order by m.made_at desc) from public.shift_marks m where m.shift_id = x.id), '[]')
    ) order by x.starts_at, t.name, x.id)
    from public.shifts x
    join public.covers c on c.id = x.cover_id
    join public.teachers t on t.id = x.teacher_id
    left join public.subs s on s.id = x.sub_id
    left join public.profiles p on p.id = s.user_id
    where x.school_id = h.id and x.day >= (private.clock() at time zone private.zone_of(h.zip))::date - 8
      and (x.status <> 'cancelled' or x.cancelled_at > private.clock() - interval '1 day' or (x.cancelled_by = 'team' and x.ends_at > private.clock()))
      and not (x.status = 'cancelled' and x.cancelled_by = 'team' and x.rest_of is not null)
  ), '[]'))
  from public.schools h where h.id = private.pay_school();
$$;

-- As before, also for a sub with something to settle. `stop`: our team asked them to stop while they were there. They
-- can always call the school they are at, also when a pause closed their chats.
create or replace function private.sub_shifts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', private.clock(), 'offset', null,
    'asks', coalesce((
      select jsonb_agg(private.ask_view(a) order by a.status = 'waiting' desc, a.answer_by, a.id) from public.asks a
      where a.sub_id = s.id and not private.asked_again(a) and a.asked_at > private.clock() - interval '3 days'
        and exists (select 1 from public.ask_days d join public.shifts x on x.id = d.shift_id where d.ask_id = a.id and x.ends_at > private.clock())
    ), '[]'),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'match_id', x.match_id, 'day', x.day, 'starts_at', x.starts_at, 'ends_at', x.ends_at,
        'offset', private.offset_of(x.starts_at, private.zone_of(h.zip)), 'status', x.status, 'rate', x.hourly_rate, 'booked_at', x.booked_at,
        'school', h.name, 'city', h.city, 'miles', private.zip_miles(h.zip, s.zip), 'cancelled_at', x.cancelled_at,
        'arrive', case when private.plan_is_open(x) then p.arrive end,
        'phone', case when private.is_on_shift(x) then (select o.phone from public.profiles o where o.id = h.owner_id) end,
        'has_plan', p.teacher_id is not null,
        'times', private.times_view(x), 'review', private.review_view(x, 'sub', 'sub'), 'their_review', private.review_view(x, 'school', 'sub'),
        'can_review', private.can_review(x),
        'stop', exists (select 1 from public.pause_days d join public.team_pauses p on p.id = d.pause_id where d.shift_id = x.id and d.how = 'stop' and (p.ended_as is distinct from 'back' or x.left_at is not null)),
        'school_paused', x.status = 'cancelled' and exists (select 1 from public.pause_days d join public.team_pauses p on p.id = d.pause_id where d.shift_id = x.id and p.school_id = x.school_id and p.ended_at is null)
      ) order by x.starts_at)
      from public.shifts x join public.schools h on h.id = x.school_id left join public.teacher_plans p on p.teacher_id = x.teacher_id
      where x.sub_id = s.id and x.status in ('booked', 'cancelled') and x.day >= private.today() - 8
        and (x.status = 'booked' or x.cancelled_at > private.clock() - interval '3 days')
    ), '[]'),
    'marks', coalesce((
      select jsonb_agg(private.mark_view(m) order by m.counted_at desc) from public.shift_marks m
      where m.sub_id = s.id and m.counted and greatest(m.counted_at, m.answered_at, m.settled_at) > private.clock() - interval '7 days'
    ), '[]'),
    'done', (select count(*) from public.shift_times t where t.sub_id = s.id and (t.out_at is not null or t.state = 'agreed') and t.state <> 'missed'),
    'rating', private.sub_rating(s.id)
  )
  from public.subs s where s.id = private.pay_sub();
$$;

-- As before. Someone who is paused only keeps the plan of a class they are with right now.
create or replace function private.day_plan(shift uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'teacher', t.name, 'room', t.room, 'steps', private.steps_during(coalesce(p.steps, '[]'), x.starts_at, x.ends_at, private.zone_of(h.zip)), 'arrive', p.arrive, 'places', p.places, 'emergency', p.emergency,
    'has_kids', k.teacher_id is not null,
    'kids', case when k.teacher_id is not null and private.is_on_shift(x) then jsonb_build_object('allergies', k.allergies, 'pickup', k.pickup) end
  )
  from public.shifts x join public.schools h on h.id = x.school_id join public.teachers t on t.id = x.teacher_id
  left join public.teacher_plans p on p.teacher_id = t.id left join public.teacher_kids k on k.teacher_id = t.id
  where x.id = shift and x.sub_id = private.pay_sub() and case when private.open_sub() is null then private.is_on_shift(x) else private.plan_is_open(x) end;
$$;

-- As before, and whether they can be reached at all right now. It never says why.
alter function private.my_matches() rename to my_matches_base;
create function private.my_matches() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(one || jsonb_build_object('unavailable', case when m.school_id = private.open_school() then private.sub_is_held(m.sub_id) else private.school_is_held(m.school_id) end) order by place), '[]')
  from jsonb_array_elements(private.my_matches_base()) with ordinality as l (one, place) join public.matches m on m.id = (one ->> 'id')::uuid;
$$;
create or replace function private.sub_view(sub uuid, school uuid, whole boolean default false) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.sub_view_base(sub, school, whole) || jsonb_build_object('rating', private.sub_rating(sub), 'unavailable', private.sub_is_held(sub));
$$;

-- For our team ----------------------------------------------------------------------------------------

create function private.need_team() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
end;
$$;

create function private.pause_view(p public.team_pauses) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'side', case when p.school_id is not null then 'school' else 'sub' end, 'at', p.made_at, 'by_team', p.made_by is not null, 'report_id', p.report_id, 'decide_by', p.decide_by,
    'question', p.question, 'asked_at', p.asked_at, 'words', p.words, 'said_at', p.said_at, 'call_at', p.call_at, 'ended_at', p.ended_at, 'ended_as', p.ended_as, 'answer', p.answer,
    'off', (select count(*) from public.pause_days d where d.pause_id = p.id and d.how = 'off'),
    'here', exists (select 1 from public.pause_days d join public.shift_times t on t.shift_id = d.shift_id where d.pause_id = p.id and d.how = 'stop' and t.out_at is null)
  );
$$;

-- As before, plus the day, what was added, the pause it led to, and other reports between or about the same people.
create or replace function private.report_view(report uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'side', r.side, 'reason', r.reason, 'danger', r.danger, 'note', r.note, 'created_at', r.created_at, 'handled_at', r.handled_at,
    'read_at', r.read_at, 'read_by', r.created_at + interval '1 day', 'decide_by', r.created_at + interval '3 days', 'checks', r.checks, 'answer', r.answer,
    'status', private.match_status(m), 'ended_by', m.ended_by, 'invited_at', m.invited_at, 'invite', m.message,
    'day', (select jsonb_build_object('id', x.id, 'day', x.day, 'starts_at', x.starts_at, 'ends_at', x.ends_at, 'zone', private.zone_of(home.zip)) from public.shifts x where x.id = r.shift_id),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'at', n.created_at) order by n.created_at) from public.match_report_notes n where n.report_id = r.id), '[]'),
    'school', jsonb_build_object('id', home.id, 'name', home.name, 'person', owner.full_name, 'phone', owner.phone, 'status', home.status),
    'sub', jsonb_build_object('id', s.id, 'name', p.full_name, 'phone', p.phone, 'status', s.status),
    -- Of the one it is about.
    'pause', (
      select private.pause_view(w) from public.team_pauses w
      where w.person = case r.side when 'school' then s.user_id else home.owner_id end and (w.ended_at is null or w.report_id = r.id) order by w.ended_at is null desc, w.made_at desc limit 1
    ),
    'others', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'reason', o.reason, 'at', o.created_at, 'open', o.handled_at is null, 'back', o.side <> r.side and o.match_id = r.match_id) order by o.created_at desc)
      from public.match_reports o join public.matches n on n.id = o.match_id
      where o.id <> r.id and (o.match_id = r.match_id or (o.side = r.side and case r.side when 'school' then n.sub_id = m.sub_id else n.school_id = m.school_id end))
    ), '[]'),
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

create or replace function private.waiting_reports() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', r.id, 'side', r.side, 'reason', r.reason, 'danger', r.danger, 'created_at', r.created_at, 'read_at', r.read_at, 'decide_by', r.created_at + interval '3 days', 'pauses', private.pauses_other(r.id), 'school', home.name, 'sub', p.full_name
    ) order by r.created_at)
    from public.match_reports r
    join public.matches m on m.id = r.match_id
    join public.schools home on home.id = m.school_id
    join public.subs s on s.id = m.sub_id
    join public.profiles p on p.id = s.user_id
    where r.handled_at is null
  ), '[]');
end;
$$;

-- Whoever sent it sees that someone has read it.
create function private.read_report(report uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  perform private.need_team();
  update public.match_reports r set read_at = private.clock() where r.id = report and r.read_at is null;
end;
$$;

create or replace function private.review_school(
  school uuid,
  seen_submitted_at timestamptz,
  decision text,
  message text,
  reasons text[],
  checks text[],
  private_note text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  current public.schools;
  review_id uuid;
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;

  select * into current from public.schools where id = school for update;

  -- An owner can take their answers back, or send new ones, while the page is open.
  if current.id is null
    or current.submitted_at is distinct from seen_submitted_at
    or not (
      current.status = 'in_review'
      -- A declined owner is stuck in the app until the team lets them try again.
      or (current.status = 'declined' and decision = 'needs_more')
      -- Someone can be a danger after they were let in.
      or (current.status = 'approved' and decision = 'declined')
    )
  then
    raise exception 'This school changed since you opened it.' using errcode = 'P0001', hint = 'changed';
  end if;

  insert into public.school_reviews (school_id, reviewer_id, decision, reasons, checks, message, private_note)
  values (
    school, (select auth.uid()), decision, coalesce(reasons, '{}'), coalesce(checks, '{}'),
    nullif(btrim(message), ''), nullif(btrim(private_note), '')
  )
  returning id into review_id;

  update public.schools
  set status = decision, status_note = nullif(btrim(message), '')
  where id = school;

  -- A decline put a delete date on the files. They are in use again now.
  if decision = 'needs_more' then
    update public.school_documents set delete_after = null where school_id = school;
  end if;

  return review_id;
end;
$$;

-- 'none': there is nothing to do. 'back': let them back in. 'keep': pause them, or keep the pause, and go on looking.
-- 'off': take them off. Whoever sent it hears that we looked, never more than `to_sender` says. Returns the review whose
-- email has to go out, or null.
create function private.decide_report(report uuid, decision text, checks text[], to_sender text, to_other text) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  r public.match_reports;
  m public.matches;
  pause uuid;
  review uuid;
begin
  perform private.need_team();
  if decision is null or decision not in ('none', 'back', 'keep', 'off') or (decision = 'off' and coalesce(btrim(to_other), '') = '') then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  select * into r from public.match_reports w where w.id = report for update;
  if r.id is null or r.handled_at is not null then
    raise exception 'This report changed since you opened it.' using errcode = 'P0001', hint = 'changed';
  end if;
  select * into m from public.matches w where w.id = r.match_id;
  update public.match_reports w set checks = coalesce(checks, '{}'), read_at = coalesce(w.read_at, private.clock()) where w.id = report;
  select p.id into pause from public.team_pauses p
  where p.ended_at is null and p.person = case r.side when 'school' then private.user_of(m.sub_id) else private.owner_of(m.school_id) end;

  if decision = 'keep' then
    if pause is null then
      pause := private.hold_person(case when r.side = 'sub' then m.school_id end, case when r.side = 'school' then m.sub_id end, report, (select auth.uid()));
      if coalesce(btrim(to_other), '') <> '' then
        update public.team_pauses p set question = btrim(to_other), asked_at = private.clock() where p.id = pause;
      end if;
    elsif coalesce(btrim(to_other), '') <> '' then
      perform private.tell_paused(pause, to_other);
    end if;
    return null;
  end if;

  if decision = 'back' and pause is not null then
    perform private.release(pause, 'back', to_other);
  elsif decision = 'off' then
    if r.side = 'school' then
      review := private.review_sub(m.sub_id, (select s.submitted_at from public.subs s where s.id = m.sub_id), 'declined', to_other, '{safety}', '{}', null);
    else
      review := private.review_school(m.school_id, (select h.submitted_at from public.schools h where h.id = m.school_id), 'declined', to_other, '{safety}', '{}', null);
    end if;
  end if;
  update public.match_reports w set handled_at = private.clock(), handled_by = (select auth.uid()), answer = nullif(btrim(to_sender), '') where w.id = report;
  perform private.quiet_alert(case r.side when 'school' then private.owner_of(m.school_id) else private.user_of(m.sub_id) end, '/reported/' || report);
  return review;
end;
$$;

-- `about` is a school or a sub.
create function private.start_pause(about uuid, words text) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := (select h.id from public.schools h where h.id = about and h.status = 'approved');
  sub uuid := (select s.id from public.subs s where s.id = about and s.status = 'approved');
  pause uuid;
begin
  perform private.need_team();
  if school is null and sub is null then
    raise exception 'This one changed since you opened it.' using errcode = 'P0001', hint = 'changed';
  end if;
  pause := private.hold_person(school, sub, null, (select auth.uid()));
  if coalesce(btrim(words), '') <> '' then
    update public.team_pauses p set question = btrim(words), asked_at = private.clock() where p.id = pause;
  end if;
  return pause;
end;
$$;

create function private.tell_paused(pause uuid, words text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  p public.team_pauses;
begin
  perform private.need_team();
  if coalesce(btrim(words), '') = '' then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  update public.team_pauses w set question = btrim(words), asked_at = private.clock() where w.id = pause and w.ended_at is null returning w.* into p;
  if p.id is null then
    raise exception 'This pause is over.' using errcode = 'P0001', hint = 'changed';
  end if;
  perform private.quiet_alert(p.person, '/paused');
end;
$$;

create function private.end_pause(pause uuid, words text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  perform private.need_team();
  perform private.release(pause, 'back', words);
end;
$$;

-- Pauses with no report left to open, and the sign-ups someone asked about.
create function private.waiting_people() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_team();
  return coalesce((
    select jsonb_agg(jsonb_build_object('kind', w.kind, 'since', w.since, 'decide_by', w.decide_by, 'side', case when h.id is not null then 'school' else 'sub' end,
      'page_id', coalesce(h.id, s.id), 'name', coalesce(h.name, p.full_name)) order by w.since)
    from (
      select t.person, 'pause' as kind, t.made_at as since, t.decide_by from public.team_pauses t
      where t.ended_at is null and not exists (select 1 from public.match_reports r where r.id = t.report_id and r.handled_at is null)
      union all
      select a.person, a.kind, a.made_at, null from public.team_asks a where a.handled_at is null
    ) w
    join public.profiles p on p.id = w.person left join public.schools h on h.owner_id = w.person left join public.subs s on s.user_id = w.person and h.id is null
  ), '[]');
end;
$$;

-- Everything about safety for the page of one school or sub.
create function private.safety_of(about uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  who uuid := coalesce(private.owner_of(about), private.user_of(about));
begin
  perform private.need_team();
  return jsonb_build_object(
    'pause', (select private.pause_view(p) from public.team_pauses p where p.person = who order by p.ended_at is null desc, p.made_at desc limit 1),
    'pauses', (select count(*) from public.team_pauses p where p.person = who),
    'asks', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'words', a.words, 'at', a.made_at) order by a.made_at) from public.team_asks a where a.person = who and a.handled_at is null), '[]'),
    'alike', private.look_alikes(who),
    'reports', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'at', r.created_at, 'open', r.handled_at is null) order by r.created_at desc)
      from public.match_reports r join public.matches m on m.id = r.match_id
      where (m.school_id = about and r.side = 'sub') or (m.sub_id = about and r.side = 'school')
    ), '[]')
  );
end;
$$;

create function private.settle_ask(ask uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  perform private.need_team();
  update public.team_asks a set handled_at = private.clock(), handled_by = (select auth.uid()) where a.id = ask and a.handled_at is null;
end;
$$;

-- Deleting an account ------------------------------------------------------------------------------------

-- As before. Someone who leaves during a pause is remembered.
create or replace function public.prepare_account_deletion(person uuid) returns table (bucket text, path text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  kept integer;
begin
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
      and (storage.foldername(o.name))[1] = person::text;
end;
$$;

-- Activity ---------------------------------------------------------------------------------------------

-- As before, plus this. Never a name with a report or a pause: this list and Discord are read by more people than the report.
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
-- "Our team paused an account" next to an alert with a name would say who it was, so these alerts are left out.
drop trigger note_alert on public.alerts;
create trigger note_alert after insert on public.alerts for each row when (new.kind not in ('account', 'sub_stop')) execute function private.note_alert();
create trigger note_activity after insert on public.team_pauses for each row execute function private.note_activity();
create trigger note_activity_end after update of ended_at on public.team_pauses for each row when (new.ended_at is not null and old.ended_at is null) execute function private.note_activity();
create trigger note_activity after insert on public.team_asks for each row execute function private.note_activity();

-- What the apps call --------------------------------------------------------------------------------

create function public.send_report(id uuid, match uuid, reason text, danger boolean default false, note text default null, shift uuid default null, and_end boolean default false) returns boolean
language sql security invoker set search_path = '' as $$ select private.send_report(id, match, shift, reason, danger, note, and_end); $$;
create function public.add_to_report(id uuid, report uuid, words text) returns void
language sql security invoker set search_path = '' as $$ select private.add_to_report(id, report, words); $$;
create function public.my_reports() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.my_reports(); $$;
create function public.my_pause() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.my_pause(); $$;
create function public.tell_side(words text) returns void
language sql security invoker set search_path = '' as $$ select private.tell_side(words); $$;
create function public.ask_for_call() returns void
language sql security invoker set search_path = '' as $$ select private.ask_for_call(); $$;
create function public.ask_team(kind text, words text default null) returns void
language sql security invoker set search_path = '' as $$ select private.ask_team(kind, words); $$;
create function public.my_asks() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.my_asks(); $$;
create function public.read_report(report uuid) returns void
language sql security invoker set search_path = '' as $$ select private.read_report(report); $$;
create function public.decide_report(report uuid, decision text, checks text[] default '{}', to_sender text default null, to_other text default null) returns uuid
language sql security invoker set search_path = '' as $$ select private.decide_report(report, decision, checks, to_sender, to_other); $$;
create function public.start_pause(about uuid, words text default null) returns uuid
language sql security invoker set search_path = '' as $$ select private.start_pause(about, words); $$;
create function public.tell_paused(pause uuid, words text) returns void
language sql security invoker set search_path = '' as $$ select private.tell_paused(pause, words); $$;
create function public.end_pause(pause uuid, words text default null) returns void
language sql security invoker set search_path = '' as $$ select private.end_pause(pause, words); $$;
create function public.waiting_people() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.waiting_people(); $$;
create function public.safety_of(about uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.safety_of(about); $$;
create function public.settle_ask(ask uuid) returns void
language sql security invoker set search_path = '' as $$ select private.settle_ask(ask); $$;

-- Access ---------------------------------------------------------------------------------------------

revoke execute on function
  private.is_held(uuid), private.sub_is_held(uuid), private.school_is_held(uuid), private.say_held(), private.quiet_alert(uuid, text), private.team_page(text), private.tell_team(text, text, boolean),
  private.scramble(text), private.remember(uuid, text), private.look_alikes(uuid), private.refuse_when_held(), private.cover_rest(public.shifts), private.let_go(uuid),
  private.hold_person(uuid, uuid, uuid, uuid), private.release(uuid, text, text), private.taken_off(), private.ping_pause(), private.pauses_other(uuid), private.is_urgent(public.match_reports),
  private.announce_report(uuid, boolean), private.pause_page(public.team_pauses), private.asks_answered(), private.tend_pause(uuid), private.tend_reports(), private.lost_view(public.shifts),
  private.my_matches_base(), private.my_matches(), private.need_team(), private.pause_view(public.team_pauses),
  private.send_report(uuid, uuid, uuid, text, boolean, text, boolean), private.add_to_report(uuid, uuid, text), private.my_reports(), private.my_pause(), private.tell_side(text),
  private.ask_for_call(), private.ask_team(text, text), private.my_asks(), private.read_report(uuid), private.decide_report(uuid, text, text[], text, text), private.start_pause(uuid, text),
  private.tell_paused(uuid, text), private.end_pause(uuid, text), private.waiting_people(), private.safety_of(uuid), private.settle_ask(uuid),
  public.send_report(uuid, uuid, text, boolean, text, uuid, boolean), public.add_to_report(uuid, uuid, text), public.my_reports(), public.my_pause(), public.tell_side(text),
  public.ask_for_call(), public.ask_team(text, text), public.my_asks(), public.read_report(uuid), public.decide_report(uuid, text, text[], text, text), public.start_pause(uuid, text),
  public.tell_paused(uuid, text), public.end_pause(uuid, text), public.waiting_people(), public.safety_of(uuid), public.settle_ask(uuid)
  from public, anon, authenticated;
-- Each of these works out who is asking by itself.
grant execute on function
  private.my_matches(),
  private.send_report(uuid, uuid, uuid, text, boolean, text, boolean), private.add_to_report(uuid, uuid, text), private.my_reports(), private.my_pause(), private.tell_side(text),
  private.ask_for_call(), private.ask_team(text, text), private.my_asks(), private.read_report(uuid), private.decide_report(uuid, text, text[], text, text), private.start_pause(uuid, text),
  private.tell_paused(uuid, text), private.end_pause(uuid, text), private.waiting_people(), private.safety_of(uuid), private.settle_ask(uuid),
  public.send_report(uuid, uuid, text, boolean, text, uuid, boolean), public.add_to_report(uuid, uuid, text), public.my_reports(), public.my_pause(), public.tell_side(text),
  public.ask_for_call(), public.ask_team(text, text), public.my_asks(), public.read_report(uuid), public.decide_report(uuid, text, text[], text, text), public.start_pause(uuid, text),
  public.tell_paused(uuid, text), public.end_pause(uuid, text), public.waiting_people(), public.safety_of(uuid), public.settle_ask(uuid)
  to authenticated;

-- No policies on purpose. The functions above are the only way in.
alter table public.match_report_notes enable row level security;
alter table public.team_pauses enable row level security;
alter table public.pause_days enable row level security;
alter table public.team_asks enable row level security;
revoke all on public.match_report_notes, public.team_pauses, public.pause_days, public.team_asks from anon, authenticated;
grant all on public.match_report_notes, public.team_pauses, public.pause_days, public.team_asks to service_role;
