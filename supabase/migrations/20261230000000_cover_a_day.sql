-- Covering a day: a teacher is out, the school asks its bench in its own order, and a sub says yes.
--
-- The database does the asking, so it goes on while every phone is asleep. A job runs each minute, and a yes
-- or a pass moves on at once. Whoever changes a request locks it first, so two subs can never both get a day.
-- What a sub may read opens in steps: hours and pay when asked, the plan after a yes. Nothing about the kids
-- opens here.

create extension if not exists btree_gist with schema extensions;

-- Tables ---------------------------------------------------------------------------------------

create table public.teachers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  room text check (char_length(room) between 1 and 60),
  -- In the time of the school.
  starts time not null,
  ends time not null,
  created_at timestamptz not null default now(),
  -- The school took them off the list. Their old days stay.
  hidden_at timestamptz,
  constraint teachers_hours_in_order check (ends >= starts + interval '1 hour')
);
create index teachers_school_id_idx on public.teachers (school_id);

-- What a sub needs to know to teach that room. Opens after a yes.
create table public.teacher_plans (
  teacher_id uuid primary key references public.teachers (id) on delete cascade,
  -- [{"at": "08:30", "what": "Circle"}], in order. A sub who is asked sees `what` and nothing else.
  steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 30),
  arrive text check (char_length(arrive) between 1 and 200),
  places text check (char_length(places) between 1 and 500),
  emergency text check (char_length(emergency) between 1 and 500),
  updated_at timestamptz not null default now()
);
create trigger touch_updated_at before update on public.teacher_plans
  for each row execute function private.touch_updated_at();

-- Kept apart from the plan, so nothing that reads a plan can send it along by accident.
create table public.teacher_kids (
  teacher_id uuid primary key references public.teachers (id) on delete cascade,
  allergies text check (char_length(allergies) between 1 and 1000),
  pickup text check (char_length(pickup) between 1 and 2000),
  updated_at timestamptz not null default now()
);
comment on table public.teacher_kids is 'About children. Never in an email, an alert, an error report or a log.';
create trigger touch_updated_at before update on public.teacher_kids
  for each row execute function private.touch_updated_at();

-- One teacher who is out, for one or more days.
create table public.covers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  -- Made on the phone, so trying again never asks twice.
  request uuid not null,
  part text not null check (part in ('day', 'morning', 'afternoon')),
  -- Goes up each time the school asks everyone again.
  round smallint not null default 1,
  -- More than a sub's own rate, when the school offers that.
  offer smallint check (offer between 10 and 100),
  -- Nobody could do all the days, so each day is asked by itself.
  split boolean not null default false,
  created_at timestamptz not null default now(),
  unique (request, teacher_id)
);
create index covers_school_id_idx on public.covers (school_id);
create index covers_teacher_id_idx on public.covers (teacher_id);

-- One day of it.
create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  cover_id uuid not null references public.covers (id) on delete cascade,
  school_id uuid not null references public.schools (id) on delete cascade,
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  day date not null check (extract(isodow from day) < 6),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  -- 'nobody': everyone was asked. 'handled': the school solved it another way.
  status text not null default 'asking' check (status in ('asking', 'booked', 'nobody', 'handled', 'cancelled')),
  -- Who comes. A day that was cancelled keeps them, so they can read about it.
  match_id uuid references public.matches (id) on delete set null,
  sub_id uuid references public.subs (id) on delete set null,
  -- What they said yes to. Pay needs it later.
  hourly_rate smallint check (hourly_rate between 10 and 100),
  booked_at timestamptz,
  plan_b text check (plan_b in ('join', 'teach', 'call', 'other')),
  cancelled_at timestamptz,
  cancelled_by text check (cancelled_by in ('school', 'team')),
  nobody_at timestamptz,
  -- The school looked, so the second alert is not needed.
  nobody_seen_at timestamptz,
  nobody_again_at timestamptz,
  created_at timestamptz not null default now(),
  constraint shifts_hours_in_order check (ends_at > starts_at),
  -- The last word on double bookings. Travel time is checked when someone says yes.
  constraint shifts_no_double_booking exclude using gist (
    sub_id extensions.gist_uuid_ops with =, tstzrange(starts_at, ends_at) with &&
  ) where (status = 'booked')
);
comment on column public.shifts.hourly_rate is 'Whole US dollars.';
-- One sub for a teacher on one day, also when two people report it.
create unique index shifts_one_per_teacher_idx on public.shifts (teacher_id, day) where status in ('asking', 'booked', 'nobody');
create index shifts_cover_id_idx on public.shifts (cover_id);
create index shifts_school_id_idx on public.shifts (school_id, day);
create index shifts_sub_id_idx on public.shifts (sub_id, starts_at);
create index shifts_match_id_idx on public.shifts (match_id);
create index shifts_open_idx on public.shifts (cover_id) where status in ('asking', 'nobody');

-- One sub, asked about one day or all of them.
create table public.asks (
  id uuid primary key default gen_random_uuid(),
  cover_id uuid not null references public.covers (id) on delete cascade,
  match_id uuid not null references public.matches (id) on delete cascade,
  sub_id uuid not null references public.subs (id) on delete cascade,
  round smallint not null,
  -- 'closed' means something else settled it: another yes, or the school doesn't need anyone.
  status text not null default 'waiting' check (status in ('waiting', 'yes', 'passed', 'no_answer', 'closed')),
  -- 'today' is ten minutes on hold. 'all' is everyone who is left at once.
  pace text not null check (pace in ('today', 'all', 'tomorrow', 'later')),
  hourly_rate smallint not null check (hourly_rate between 10 and 100),
  asked_at timestamptz not null,
  answer_by timestamptz not null,
  answered_at timestamptz
);
create index asks_cover_id_idx on public.asks (cover_id, round);
create index asks_match_id_idx on public.asks (match_id);
create index asks_sub_id_idx on public.asks (sub_id, asked_at desc);
create index asks_waiting_idx on public.asks (sub_id) where status = 'waiting';

create table public.ask_days (
  ask_id uuid not null references public.asks (id) on delete cascade,
  shift_id uuid not null references public.shifts (id) on delete cascade,
  -- They said yes and then could not come. Those hours stay closed.
  backed_out_at timestamptz,
  primary key (ask_id, shift_id)
);
create index ask_days_shift_id_idx on public.ask_days (shift_id);

-- A phone that may get alerts. It belongs to whoever signed in last.
create table public.devices (
  token text primary key check (char_length(token) between 10 and 200),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);
create index devices_user_id_idx on public.devices (user_id);

-- What the send-alerts function still has to send. Never an address, a teacher or anything about kids: it
-- shows on a locked phone.
create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  -- Where a tap goes, inside the app.
  href text not null,
  urgent boolean not null default false,
  created_at timestamptz not null default now(),
  -- After this it helps nobody.
  expires_at timestamptz not null,
  taken_at timestamptz,
  tries smallint not null default 0,
  sent_at timestamptz
);
create index alerts_user_id_idx on public.alerts (user_id);
create index alerts_waiting_idx on public.alerts (created_at) where sent_at is null;

-- Expo says a while later whether a phone still wants alerts.
create table private.push_tickets (
  id text primary key,
  token text not null,
  created_at timestamptz not null default now()
);
alter table private.push_tickets enable row level security;

-- Small helpers -----------------------------------------------------------------------------------

-- The time. Tests replace it to be somewhere else in the day.
create function private.clock() returns timestamptz
language sql stable set search_path = '' as $$ select now(); $$;

-- Where the clock of a school stands. The far west of Texas is an hour behind the rest. Add the other time
-- zones before a new state opens.
create function private.zone_of(zip text) returns text
language sql immutable set search_path = '' as $$
  select case
    when left(zip, 3) in ('799', '885')
      or left(zip, 5) in ('79821', '79835', '79836', '79837', '79838', '79839', '79847', '79849', '79851', '79853')
    then 'America/Denver' else 'America/Chicago'
  end;
$$;

create function private.zone_of_school(school uuid) returns text
language sql stable security definer set search_path = '' as $$
  select private.zone_of(home.zip) from public.schools home where home.id = school;
$$;

-- "8:00"
create function private.time_words(at timestamptz, zone text) returns text
language sql stable set search_path = '' as $$ select to_char(at at time zone zone, 'FMHH12:MI'); $$;

-- "today", "tomorrow" or "Thu, Jan 7"
create function private.day_words(day date, zone text) returns text
language sql stable set search_path = '' as $$
  select case day - (private.clock() at time zone zone)::date
    when 0 then 'today' when 1 then 'tomorrow' else to_char(day, 'Dy, Mon FMDD')
  end;
$$;

-- "$175" or "$87.50"
create function private.pay_words(rate integer, hours tstzrange) returns text
language sql immutable set search_path = '' as $$
  select '$' || regexp_replace(to_char(rate * extract(epoch from upper(hours) - lower(hours)) / 3600, 'FM99990.00'), '\.00$', '');
$$;

create function private.first_name(full_name text) returns text
language sql immutable set search_path = '' as $$ select split_part(btrim(coalesce(full_name, '')), ' ', 1); $$;

-- Half an hour to get from one school to the next. None inside the same one.
create function private.with_travel(hours tstzrange, travels boolean) returns tstzrange
language sql immutable set search_path = '' as $$
  select case when travels then tstzrange(lower(hours) - interval '30 minutes', upper(hours) + interval '30 minutes') else hours end;
$$;

-- Whether a sub has another day at these hours, or said they can't come then.
create function private.is_taken(sub uuid, school uuid, hours tstzrange) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.shifts x
    where x.sub_id = sub and x.status = 'booked'
      and private.with_travel(tstzrange(x.starts_at, x.ends_at), x.school_id <> school) && hours
  ) or exists (
    select 1 from public.asks a
    join public.ask_days d on d.ask_id = a.id and d.backed_out_at is not null
    join public.shifts x on x.id = d.shift_id
    where a.sub_id = sub and tstzrange(x.starts_at, x.ends_at) && hours
  );
$$;

-- Free in their usual week, or for what they said about that one day. Noon splits it.
create function private.is_free(s public.subs, hours tstzrange, zone text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select d.free from public.sub_days d where d.sub_id = s.id and d.day = own.day),
    (own.starts >= time '12:00' or own.weekday = any (s.free_mornings))
      and (own.ends <= time '12:30' or own.weekday = any (s.free_afternoons))
  )
  from (
    select (lower(hours) at time zone zone)::date as day, (lower(hours) at time zone zone)::time as starts, (upper(hours) at time zone zone)::time as ends,
      (array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])[extract(isodow from lower(hours) at time zone zone)::integer] as weekday
  ) as own;
$$;

-- Everyone on a bench in the order this school asks them, and whether each can do all of `hours`.
--   ok      can be asked now
--   asleep  asked for quiet until 7:00
--   held    another request has them for a few minutes
--   busy    not free, for a reason the school is not told
--   paused, away, check   the school paused them, they are on a break, or their check runs out before then
-- The app has the same order in lib/bench.ts.
create function private.line_up(school uuid, hours tstzrange[]) returns table (match_id uuid, sub_id uuid, place bigint, state text)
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
  join public.subs s on s.id = m.sub_id and s.status = 'approved'
  left join public.bench_orders o on o.school_id = m.school_id
    and o.day = (select (array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])[extract(isodow from first.day)::integer] from first)
  where m.school_id = school and m.status = 'bench';
$$;

-- Alerts -------------------------------------------------------------------------------------------

-- Someone who is deleting their account has no row any more.
create function private.alert(
  person uuid, kind text, title text, body text, href text, urgent boolean, expires_at timestamptz
) returns void
language sql security definer set search_path = '' as $$
  insert into public.alerts (user_id, kind, title, body, href, urgent, created_at, expires_at)
  select p.id, kind, title, body, href, urgent, private.clock(), expires_at from public.profiles p where p.id = person;
$$;

-- The address and secret of the send-alerts function come from Vault. The README lists them. Without them
-- the app still shows everything, and nothing is sent.
create function private.call_send_alerts() returns void
language plpgsql security definer set search_path = '' as $$
declare
  url text;
  secret text;
begin
  select decrypted_secret into url from vault.decrypted_secrets where name = 'send_alerts_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'send_alerts_secret';
  if coalesce(url, '') = '' or coalesce(secret, '') = '' then return; end if;
  perform net.http_post(
    url := url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-alerts-secret', secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end;
$$;

create function private.send_new_alerts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.call_send_alerts();
  return null;
exception when others then
  -- The job that runs each minute tries again. A yes must never fail because of this.
  raise warning 'Could not send alerts: %', sqlerrm;
  return null;
end;
$$;
create trigger send_new_alerts after insert on public.alerts
  for each statement execute function private.send_new_alerts();

-- For the send-alerts function: what to send now, and where. Taking one hides it for two minutes, so two
-- runs at once never send it twice.
create function public.take_alerts() returns table (
  id uuid, kind text, title text, body text, href text, urgent boolean, expires_at timestamptz, tries smallint,
  tokens text[], to_email text, to_name text
)
language sql security definer set search_path = '' as $$
  with due as (
    select a.id from public.alerts a
    where a.sent_at is null and a.expires_at > private.clock() and a.tries < 5
      and (a.taken_at is null or a.taken_at < private.clock() - interval '2 minutes')
    order by a.urgent desc, a.created_at
    limit 100
    for update skip locked
  ), taken as (
    update public.alerts a set taken_at = private.clock(), tries = a.tries + 1 from due where a.id = due.id returning a.*
  )
  select t.id, t.kind, t.title, t.body, t.href, t.urgent, t.expires_at, t.tries,
    array(select d.token from public.devices d where d.user_id = t.user_id), u.email::text, private.first_name(p.full_name)
  from taken t join public.profiles p on p.id = t.user_id join auth.users u on u.id = t.user_id;
$$;

create function public.alerts_sent(ids uuid[], tickets jsonb default '[]') returns void
language sql security definer set search_path = '' as $$
  update public.alerts set sent_at = private.clock() where id = any (ids);
  insert into private.push_tickets (id, token)
  select t ->> 'id', t ->> 'token' from jsonb_array_elements(tickets) as t on conflict do nothing;
$$;

-- Tickets old enough to ask about. Expo forgets them after a day.
create function public.take_tickets() returns table (id text, token text)
language sql security definer set search_path = '' as $$
  delete from private.push_tickets t
  where t.id in (
    select k.id from private.push_tickets k where k.created_at < now() - interval '15 minutes' order by k.created_at limit 300 for update skip locked
  )
  returning t.id, t.token;
$$;

create function public.drop_devices(gone text[]) returns void
language sql security definer set search_path = '' as $$ delete from public.devices where token = any (gone); $$;

create function private.save_device(token text, platform text) returns void
language sql security definer set search_path = '' as $$
  insert into public.devices (token, user_id, platform)
  select token, p.id, platform from public.profiles p where p.id = (select auth.uid())
  on conflict on constraint devices_pkey do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
$$;

-- When someone signs out, so the next person on this phone never reads their alerts.
create function private.forget_device(token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.devices d where d.token = forget_device.token and d.user_id = (select auth.uid());
$$;

-- Asking ------------------------------------------------------------------------------------------

-- How long someone gets. Time at night doesn't count: whoever is asked in the evening about tomorrow still
-- has ten minutes once alerts start again.
create function private.answer_by(pace text, first_start timestamptz, zone text, early boolean) returns timestamptz
language sql stable set search_path = '' as $$
  select case pace
    when 'today' then own.now + interval '10 minutes'
    when 'all' then greatest(first_start, own.now + interval '10 minutes')
    when 'later' then own.now + interval '1 day'
    when 'tomorrow' then case
      when (own.now at time zone zone) + interval '1 hour' <= (own.now at time zone zone)::date + time '21:00' then own.now + interval '1 hour'
      else ((first_start at time zone zone)::date + case when early then time '05:40' else time '07:10' end) at time zone zone
    end
  end
  from (select private.clock() as now) as own;
$$;

-- Asks one sub and tells their phone.
create function private.ask(cover public.covers, days uuid[], match uuid, pace text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  zone text := private.zone_of_school(cover.school_id);
  m public.matches;
  s public.subs;
  home_name text;
  rate integer;
  first public.shifts;
  made public.asks;
  many integer := cardinality(days);
begin
  select * into m from public.matches x where x.id = match;
  select * into s from public.subs x where x.id = m.sub_id;
  select x.name into home_name from public.schools x where x.id = cover.school_id;
  select * into first from public.shifts x where x.id = any (days) order by x.starts_at limit 1;
  rate := greatest(m.hourly_rate, coalesce(cover.offer, 0));

  insert into public.asks (cover_id, match_id, sub_id, round, pace, hourly_rate, asked_at, answer_by)
  values (cover.id, m.id, s.id, cover.round, pace, rate, private.clock(), private.answer_by(pace, first.starts_at, zone, coalesce(s.early_alerts, false)))
  returning * into made;
  insert into public.ask_days (ask_id, shift_id) select made.id, d from unnest(days) as d;

  perform private.alert(
    s.user_id, 'ask',
    case when many > 1 then format('Can you cover %s days?', many) else format('Can you cover %s?', private.day_words(first.day, zone)) end,
    home_name || case
      when many > 1 then format('. Starts %s, $%s an hour.', private.day_words(first.day, zone), rate)
      else format('. %s to %s, %s.', private.time_words(first.starts_at, zone), private.time_words(first.ends_at, zone),
        private.pay_words(rate, tstzrange(first.starts_at, first.ends_at)))
    end || case
      when pace = 'all' then ' The first yes gets it.'
      when pace = 'later' then format(' Answer by %s.', private.day_words((made.answer_by at time zone zone)::date, zone))
      else format(' Answer by %s.', private.time_words(made.answer_by, zone))
    end,
    '/day/ask/' || made.id, pace in ('today', 'all'), made.answer_by
  );
end;
$$;

-- Asks the next one for these days. False when there is nobody left to ask or to wait for.
create function private.ask_next(cover public.covers, days uuid[]) returns boolean
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  zone text := private.zone_of_school(cover.school_id);
  clock timestamptz := private.clock();
  local_now timestamp := clock at time zone zone;
  hours tstzrange[];
  first_start timestamptz;
  away integer;
  pace text;
  alerts_on boolean;
  waiting boolean;
  hope boolean := false;
  pick record;
begin
  select array_agg(tstzrange(x.starts_at, x.ends_at) order by x.starts_at), min(x.starts_at) into hours, first_start
  from public.shifts x where x.id = any (days);
  away := (first_start at time zone zone)::date - local_now::date;
  pace := case
    when away <= 0 and first_start - clock < interval '1 hour' then 'all'
    when away <= 0 then 'today' when away = 1 then 'tomorrow' else 'later'
  end;
  waiting := exists (
    select 1 from public.asks a join public.ask_days d on d.ask_id = a.id
    where a.cover_id = cover.id and a.status = 'waiting' and d.shift_id = any (days)
  );
  if waiting and pace <> 'all' then return true; end if;
  alerts_on := local_now::time >= case when away <= 0 then time '05:30' else time '07:00' end and local_now::time < time '21:00';

  for pick in
    select l.match_id, l.sub_id, case when exists (
      -- One question at a time, also when the days are asked one by one.
      select 1 from public.asks a where a.cover_id = cover.id and a.sub_id = l.sub_id and a.status = 'waiting'
    ) then 'held' else l.state end as state
    from private.line_up(cover.school_id, hours) as l
    where l.state in ('ok', 'asleep', 'held') and not exists (
      select 1 from public.asks a join public.ask_days d on d.ask_id = a.id
      where a.cover_id = cover.id and a.round = cover.round and a.sub_id = l.sub_id and a.status in ('waiting', 'yes', 'passed', 'no_answer')
        and d.shift_id = any (days)
        -- Someone who could not do all the days may still do one.
        and (not cover.split or (select count(*) from public.ask_days e where e.ask_id = a.id) = 1)
    )
    order by l.place
  loop
    hope := true;
    if not alerts_on then exit; end if;
    if pick.state <> 'ok' then continue; end if;
    -- Another school can be asking them at this same moment.
    perform 1 from public.subs s where s.id = pick.sub_id for no key update;
    if (select l.state from private.line_up(cover.school_id, hours) as l where l.sub_id = pick.sub_id) is distinct from 'ok' then continue; end if;
    perform private.ask(cover, days, pick.match_id, pace);
    if pace <> 'all' then return true; end if;
  end loop;
  return waiting or hope;
end;
$$;

-- Requests that no longer ask for anything.
create function private.close_asks(cover uuid) returns void
language sql security definer set search_path = '' as $$
  update public.asks a set status = 'closed', answered_at = private.clock()
  where a.cover_id = cover and a.status = 'waiting' and not exists (
    select 1 from public.ask_days d join public.shifts x on x.id = d.shift_id
    where d.ask_id = a.id and x.status in ('asking', 'nobody')
  );
$$;

-- Does whatever is next for one teacher who is out: closes what ran out of time, asks the next sub, or tells
-- the school that nobody is left. Safe to run at any moment.
create function private.move_on(cover uuid) returns void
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

-- What the job does for one of them. One that goes wrong must never stop the others.
create function private.tend_cover(cover uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  missed public.shifts;
begin
  perform private.move_on(cover);
  -- Said once more, five minutes later, if nobody looked and it is soon.
  for missed in
    update public.shifts x set nobody_again_at = private.clock()
    where x.cover_id = cover and x.status = 'nobody' and x.nobody_seen_at is null and x.nobody_again_at is null
      and x.nobody_at <= private.clock() - interval '5 minutes' and x.starts_at < private.clock() + interval '1 day' and x.ends_at > private.clock()
    returning x.*
  loop
    perform private.alert(h.owner_id, 'nobody', format('Still no one for %s', private.day_words(missed.day, private.zone_of(h.zip))), 'Pick a backup plan.', '/day/' || missed.id, true, missed.ends_at)
    from public.schools h where h.id = missed.school_id;
  end loop;
exception when others then
  raise warning 'Could not move on with cover %: %', cover, sqlerrm;
  perform private.report_error('functions', 'asking the next sub', sqlerrm, sqlstate, null, null, null, false);
end;
$$;

-- Each one is saved by itself, so a long list never keeps a sub waiting. That is also why this has no
-- `set search_path`: Postgres doesn't allow both.
create procedure private.run_days()
language plpgsql as $$
declare
  one uuid;
begin
  for one in select distinct x.cover_id from public.shifts x where x.status in ('asking', 'nobody') and x.ends_at > private.clock() - interval '1 hour' loop
    perform private.tend_cover(one);
    commit;
  end loop;
  if exists (select 1 from public.alerts a where a.sent_at is null and a.tries < 5 and a.expires_at > private.clock())
    or exists (select 1 from private.push_tickets t where t.created_at < now() - interval '15 minutes')
  then
    perform private.call_send_alerts();
  end if;
end;
$$;
revoke execute on procedure private.run_days() from public, anon, authenticated;

select cron.schedule('cover-days', '* * * * *', 'call private.run_days()');
select cron.schedule('forget-old-alerts', '55 9 * * *', $$
  delete from public.alerts where created_at < now() - interval '30 days';
  delete from private.push_tickets where created_at < now() - interval '1 day';
  delete from public.devices where updated_at < now() - interval '270 days';
  delete from cron.job_run_details where end_time < now() - interval '14 days';
$$);

-- A school that needs someone ----------------------------------------------------------------------

create function private.need_school() returns uuid
language plpgsql stable set search_path = '' as $$
declare
  school uuid := private.open_school();
begin
  if school is null then
    raise exception 'Only an approved school can do that.' using errcode = '42501';
  end if;
  return school;
end;
$$;

create function private.my_teachers() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'name', t.name, 'room', t.room, 'starts', to_char(t.starts, 'HH24:MI'), 'ends', to_char(t.ends, 'HH24:MI'),
    'plan', case when p.teacher_id is not null then jsonb_build_object('steps', p.steps, 'arrive', p.arrive, 'places', p.places, 'emergency', p.emergency) end,
    'kids', case when k.teacher_id is not null then jsonb_build_object('allergies', k.allergies, 'pickup', k.pickup) end
  ) order by t.created_at, t.id), '[]')
  from public.teachers t
  left join public.teacher_plans p on p.teacher_id = t.id
  left join public.teacher_kids k on k.teacher_id = t.id
  where t.school_id = private.open_school() and t.hidden_at is null;
$$;

-- `id` is made on the phone for a new one, so trying again never adds them twice.
create function private.save_teacher(id uuid, name text, room text, starts time, ends time) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := private.need_school();
begin
  if (select count(*) from public.teachers t where t.school_id = school and t.hidden_at is null and t.id <> id) >= 40 then
    raise exception 'Forty teachers is the most.' using errcode = 'P0001', hint = 'too_many_teachers';
  end if;
  insert into public.teachers (id, school_id, name, room, starts, ends)
  values (id, school, btrim(name), nullif(btrim(room), ''), starts, ends)
  on conflict on constraint teachers_pkey do update
  set name = excluded.name, room = excluded.room, starts = excluded.starts, ends = excluded.ends
  where public.teachers.school_id = school;
end;
$$;

create function private.remove_teacher(teacher uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := private.need_school();
begin
  if exists (
    select 1 from public.shifts x where x.teacher_id = teacher and x.school_id = school and x.status in ('asking', 'booked', 'nobody') and x.ends_at > private.clock()
  ) then
    raise exception 'This teacher has a day that is still open.' using errcode = 'P0001', hint = 'teacher_has_day';
  end if;
  update public.teachers t set hidden_at = now() where t.id = teacher and t.school_id = school;
  -- Nobody needs what it says about the kids any more.
  delete from public.teacher_kids k using public.teachers t where k.teacher_id = teacher and t.id = teacher and t.school_id = school;
end;
$$;

create function private.save_plan(teacher uuid, steps jsonb, arrive text, places text, emergency text, allergies text, pickup text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := private.need_school();
  clean jsonb;
begin
  if not exists (select 1 from public.teachers t where t.id = teacher and t.school_id = school) then
    raise exception 'There is no such teacher.' using errcode = 'P0001', hint = 'teacher_gone';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('at', to_char((s ->> 'at')::time, 'HH24:MI'), 'what', left(btrim(s ->> 'what'), 120)) order by (s ->> 'at')::time, place), '[]')
  into clean from jsonb_array_elements(steps) with ordinality as l (s, place) where btrim(coalesce(s ->> 'what', '')) <> '' and s ->> 'at' is not null;
  insert into public.teacher_plans (teacher_id, steps, arrive, places, emergency)
  values (teacher, clean, nullif(btrim(arrive), ''), nullif(btrim(places), ''), nullif(btrim(emergency), ''))
  on conflict on constraint teacher_plans_pkey do update
  set steps = excluded.steps, arrive = excluded.arrive, places = excluded.places, emergency = excluded.emergency;
  if coalesce(btrim(allergies), '') = '' and coalesce(btrim(pickup), '') = '' then
    delete from public.teacher_kids k where k.teacher_id = teacher;
  else
    insert into public.teacher_kids (teacher_id, allergies, pickup) values (teacher, nullif(btrim(allergies), ''), nullif(btrim(pickup), ''))
    on conflict on constraint teacher_kids_pkey do update set allergies = excluded.allergies, pickup = excluded.pickup;
  end if;
end;
$$;

-- When a day starts and ends for one teacher. A day that is already going starts at the next quarter of an hour.
create function private.hours_on(t public.teachers, day date, part text, zone text) returns tstzrange
language plpgsql stable set search_path = '' as $$
declare
  starts timestamptz := (day + case when part = 'afternoon' then greatest(t.starts, time '12:00') else t.starts end) at time zone zone;
  ends timestamptz := (day + case when part = 'morning' then least(t.ends, time '12:00') else t.ends end) at time zone zone;
begin
  if starts < private.clock() then
    starts := date_bin('15 minutes', private.clock() + interval '14 minutes 59 seconds', timestamptz '2020-01-01');
  end if;
  if ends - starts < interval '30 minutes' then return null; end if;
  return tstzrange(starts, ends);
end;
$$;

-- What the school sees before it asks. `all` is everyone who can do every day, first to ask first. `any` counts
-- who can do at least one.
create function private.who_can(teacher uuid, days date[], part text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := private.need_school();
  zone text := private.zone_of_school(school);
  t public.teachers;
  hours tstzrange[];
begin
  select * into t from public.teachers x where x.id = teacher and x.school_id = school;
  hours := array(select h from (select private.hours_on(t, d, part, zone) as h from unnest(days[1:10]) as d) as l where h is not null order by h);
  if t.id is null or cardinality(hours) = 0 then return jsonb_build_object('line', '[]'::jsonb, 'any', 0); end if;
  return jsonb_build_object(
    'line', (select coalesce(jsonb_agg(jsonb_build_object('match_id', l.match_id, 'state', l.state) order by l.place), '[]') from private.line_up(school, hours) as l),
    'any', (select count(distinct l.match_id) from unnest(hours) as h, private.line_up(school, array[h]) as l where l.state in ('ok', 'asleep', 'held'))
  );
end;
$$;

-- `request` is made on the phone. Asking twice with the same one changes nothing.
create function private.ask_bench(request uuid, teachers uuid[], days date[], part text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := private.need_school();
  zone text := private.zone_of_school(school);
  today date := (private.clock() at time zone zone)::date;
  t public.teachers;
  dates date[] := array(select distinct d from unnest(days) as d where d is not null order by d);
  one date;
  hours tstzrange;
  made uuid;
  all_made uuid[] := '{}';
begin
  -- Two phones of the same school at once.
  perform 1 from public.schools h where h.id = school for no key update;
  if exists (select 1 from public.covers c where c.request = request and c.school_id = school) then return; end if;
  if coalesce(cardinality(teachers), 0) = 0 or cardinality(teachers) > 10 or cardinality(dates) = 0 or cardinality(dates) > 10
    or part is null or part not in ('day', 'morning', 'afternoon')
  then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  if dates[1] < today or dates[cardinality(dates)] > today + 60 or exists (select 1 from unnest(dates) as d where extract(isodow from d) > 5) then
    raise exception 'That day can not be asked for.' using errcode = 'P0001', hint = 'day_closed';
  end if;

  for t in
    select x.* from public.teachers x join unnest(teachers) with ordinality as w (id, place) on w.id = x.id
    where x.school_id = school and x.hidden_at is null order by w.place
  loop
    if exists (select 1 from public.shifts x where x.teacher_id = t.id and x.day = any (dates) and x.status in ('asking', 'booked', 'nobody')) then
      raise exception 'This teacher is already out that day.' using errcode = 'P0001', hint = 'already_out';
    end if;
    insert into public.covers (school_id, teacher_id, request, part) values (school, t.id, request, part) returning id into made;
    foreach one in array dates loop
      hours := private.hours_on(t, one, part, zone);
      if hours is null then
        raise exception 'That day is over.' using errcode = 'P0001', hint = 'day_over';
      end if;
      insert into public.shifts (cover_id, school_id, teacher_id, day, starts_at, ends_at) values (made, school, t.id, one, lower(hours), upper(hours));
    end loop;
    all_made := all_made || made;
  end loop;
  if cardinality(all_made) <> cardinality(teachers) then
    raise exception 'There is no such teacher.' using errcode = 'P0001', hint = 'teacher_gone';
  end if;
  foreach made in array all_made loop
    perform private.move_on(made);
  end loop;
end;
$$;

-- A day of the caller's school, with its cover locked. Null for a day that is not theirs.
create function private.hold_shift(shift uuid) returns public.shifts
language plpgsql set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := private.need_school();
  current public.shifts;
begin
  perform 1 from public.covers c join public.shifts x on x.cover_id = c.id where x.id = shift and x.school_id = school for no key update of c;
  select * into current from public.shifts x where x.id = shift and x.school_id = school;
  if current.id is null then
    raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
  end if;
  return current;
end;
$$;

-- The school doesn't need anyone after all.
create function private.cancel_day(shift uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_shift(shift);
  zone text := private.zone_of_school(current.school_id);
begin
  if current.status = 'cancelled' then return; end if;
  if current.ends_at <= private.clock() then
    raise exception 'That day is over.' using errcode = 'P0001', hint = 'day_over';
  end if;
  update public.shifts x set status = 'cancelled', cancelled_at = private.clock(), cancelled_by = 'school' where x.id = shift;
  if current.status = 'booked' then
    perform private.alert(s.user_id, 'cancelled', format('Your shift %s is off', private.day_words(current.day, zone)),
      h.name || ' does not need a sub. This never counts against you.', '/day/' || shift, true, current.ends_at)
    from public.subs s, public.schools h where s.id = current.sub_id and h.id = current.school_id;
  end if;
  perform private.move_on(current.cover_id);
end;
$$;

-- "Join two rooms", "I will teach" and so on.
create function private.use_plan_b(shift uuid, plan text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_shift(shift);
begin
  if current.status = 'handled' and current.plan_b = plan then return; end if;
  if current.status not in ('asking', 'nobody', 'handled') then perform private.out_of_step(); end if;
  update public.shifts x set status = 'handled', plan_b = plan where x.id = shift;
  perform private.move_on(current.cover_id);
end;
$$;

-- Everyone gets asked again, with more pay if the school offers it. Not whoever said they can't come.
create function private.ask_again(shift uuid, offer integer) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_shift(shift);
begin
  -- Somebody said yes in the meantime, or it is already going on.
  if current.status in ('booked', 'asking') then return; end if;
  if current.ends_at <= private.clock() + interval '30 minutes' then
    raise exception 'That day is over.' using errcode = 'P0001', hint = 'day_over';
  end if;
  if exists (
    select 1 from public.shifts x where x.teacher_id = current.teacher_id and x.day = current.day and x.id <> shift and x.status in ('asking', 'booked', 'nobody')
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

create function private.see_day(shift uuid) returns void
language sql security definer set search_path = '' as $$
  update public.shifts x set nobody_seen_at = private.clock()
  where x.id = shift and x.school_id = private.open_school() and x.status = 'nobody' and x.nobody_seen_at is null;
$$;

-- A sub who answers -----------------------------------------------------------------------------------

-- Returns 'yes', 'passed', or 'closed' when the day is taken or no longer needed. Too late is normal, so it is
-- an answer and not an error. A yes after the time ran out still works while the day is open.
-- Asked again, for more pay for example. Only the newest request counts.
create function private.asked_again(a public.asks) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.asks n join public.ask_days d on d.ask_id = n.id join public.ask_days mine on mine.shift_id = d.shift_id
    where mine.ask_id = a.id and n.sub_id = a.sub_id and n.asked_at > a.asked_at
  );
$$;

create function private.answer_ask(ask uuid, yes boolean) returns text
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  me uuid := private.open_sub();
  asked public.asks;
  s public.subs;
  m public.matches;
  mine uuid[];
  first public.shifts;
  zone text;
begin
  -- The request is locked before the person, the same way everywhere.
  perform 1 from public.covers c join public.asks a on a.cover_id = c.id where a.id = ask and a.sub_id = me for no key update of c;
  select * into asked from public.asks a where a.id = ask and a.sub_id = me;
  if asked.id is null or yes is null then
    raise exception 'There is no such request.' using errcode = 'P0001', hint = 'ask_gone';
  end if;
  if not yes then
    if asked.status = 'waiting' then
      update public.asks a set status = 'passed', answered_at = private.clock() where a.id = ask;
      perform private.move_on(asked.cover_id);
    end if;
    return case when asked.status = 'yes' then 'yes' when asked.status = 'closed' then 'closed' else 'passed' end;
  end if;
  if asked.status = 'yes' then return 'yes'; end if;
  -- Someone who passed, or let the time run out, can still change their mind while the day is open.
  if asked.status not in ('waiting', 'no_answer', 'passed') or private.asked_again(asked) then return 'closed'; end if;

  select * into s from public.subs x where x.id = me for no key update;
  select * into m from public.matches x where x.id = asked.match_id for key share;
  mine := array(
    select x.id from public.ask_days d join public.shifts x on x.id = d.shift_id
    where d.ask_id = ask and x.status in ('asking', 'nobody') and x.ends_at > private.clock() order by x.starts_at
  );
  if m.status <> 'bench' or cardinality(mine) = 0 then
    update public.asks a set status = 'closed', answered_at = private.clock() where a.id = ask;
    return 'closed';
  end if;
  if exists (select 1 from public.shifts x where x.id = any (mine) and private.is_taken(me, x.school_id, tstzrange(x.starts_at, x.ends_at))) then
    raise exception 'You have another day at that time.' using errcode = 'P0001', hint = 'already_booked';
  end if;
  if exists (select 1 from public.shifts x where x.id = any (mine) and x.day >= m.check_finished_on + interval '1 year') then
    raise exception 'The background check runs out before then.' using errcode = 'P0001', hint = 'check_ran_out';
  end if;

  update public.shifts x
  set status = 'booked', match_id = asked.match_id, sub_id = me, hourly_rate = asked.hourly_rate, booked_at = private.clock(), nobody_at = null
  where x.id = any (mine);
  update public.asks a set status = 'yes', answered_at = private.clock() where a.id = ask;
  perform private.close_asks(asked.cover_id);
  -- Other schools that were asking about the same hours. Their turn moves on within a minute.
  update public.asks a set status = 'closed', answered_at = private.clock()
  where a.sub_id = me and a.status = 'waiting' and exists (
    select 1 from public.ask_days d join public.shifts x on x.id = d.shift_id
    where d.ask_id = a.id and private.is_taken(me, x.school_id, tstzrange(x.starts_at, x.ends_at))
  );

  select * into first from public.shifts x where x.id = mine[1];
  zone := private.zone_of_school(first.school_id);
  perform private.alert(
    h.owner_id, 'covered',
    case when cardinality(mine) > 1 then format('%s days are covered!', cardinality(mine)) when private.day_words(first.day, zone) = 'today' then 'Your day is covered!'
      else format('%s is covered!', initcap(private.day_words(first.day, zone))) end,
    format('%s is coming%s.', private.first_name(p.full_name), case when cardinality(mine) = 1 then format(', %s to %s', private.time_words(first.starts_at, zone), private.time_words(first.ends_at, zone)) else '' end),
    '/day/' || first.id, first.starts_at < private.clock() + interval '1 day', first.ends_at
  )
  from public.schools h, public.profiles p where h.id = first.school_id and p.id = s.user_id;
  perform private.move_on(asked.cover_id);
  return 'yes';
end;
$$;

-- Opens a day again and tells the school. `who` is who can't come.
create function private.reopen(shift public.shifts, who text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  update public.shifts x set status = 'asking', match_id = null, sub_id = null, hourly_rate = null, booked_at = null where x.id = shift.id;
  perform private.alert(h.owner_id, 'sub_out', format('%s cannot come %s', who, private.day_words(shift.day, private.zone_of(h.zip))), 'We are asking the next sub now.', '/day/' || shift.id, true, shift.ends_at)
  from public.schools h where h.id = shift.school_id;
end;
$$;

-- "I cannot make it."
create function private.back_out(shift uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  me uuid := private.open_sub();
  current public.shifts;
begin
  perform 1 from public.covers c join public.shifts x on x.cover_id = c.id where x.id = shift for no key update of c;
  select * into current from public.shifts x where x.id = shift;
  if me is null or current.id is null then
    raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
  end if;
  if current.status <> 'booked' or current.sub_id is distinct from me then
    -- They did this already, and the phone tries again.
    if exists (select 1 from public.asks a join public.ask_days d on d.ask_id = a.id where a.sub_id = me and d.shift_id = shift) then return; end if;
    raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
  end if;
  if current.starts_at <= private.clock() then
    raise exception 'This day already started.' using errcode = 'P0001', hint = 'day_started';
  end if;
  update public.ask_days d set backed_out_at = private.clock()
  from public.asks a where d.shift_id = shift and a.id = d.ask_id and a.sub_id = me and a.status = 'yes';
  perform private.reopen(current, (select private.first_name(p.full_name) from public.subs s join public.profiles p on p.id = s.user_id where s.id = me));
  perform private.move_on(current.cover_id);
end;
$$;

-- When a bench changes under a booked day -----------------------------------------------------------

-- Someone left the bench, or was taken off. Their days open again. When it is the school that is gone, the days
-- are off, and the sub hears it.
create function private.free_days(m public.matches) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school_open boolean := exists (select 1 from public.schools h where h.id = m.school_id and h.status = 'approved');
  who text := coalesce((select private.first_name(p.full_name) from public.subs s join public.profiles p on p.id = s.user_id where s.id = m.sub_id), 'Your sub');
  one public.shifts;
  cover uuid;
  touched uuid[] := '{}';
begin
  update public.asks a set status = 'closed', answered_at = private.clock() where a.match_id = m.id and a.status = 'waiting';
  touched := array(select distinct a.cover_id from public.asks a join public.covers c on c.id = a.cover_id where a.match_id = m.id and a.status = 'closed');
  for one in select x.* from public.shifts x where x.match_id = m.id and x.status = 'booked' and x.ends_at > private.clock() loop
    if school_open then
      perform private.reopen(one, who);
      touched := touched || one.cover_id;
    else
      update public.shifts x set status = 'cancelled', cancelled_at = private.clock(), cancelled_by = 'team' where x.id = one.id;
    end if;
    if not school_open or m.ended_by = 'school' then
      perform private.alert(s.user_id, 'cancelled', format('Your shift %s is off', private.day_words(one.day, coalesce(private.zone_of_school(one.school_id), 'America/Chicago'))), 'This never counts against you.', '/days', true, one.ends_at)
      from public.subs s where s.id = one.sub_id;
    end if;
  end loop;
  if not school_open then return; end if;
  for cover in select distinct c from unnest(touched) as c loop
    perform private.move_on(cover);
  end loop;
end;
$$;

create function private.bench_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform private.free_days(old);
    return old;
  end if;
  perform private.free_days(new);
  return null;
end;
$$;
create trigger free_days after update of status on public.matches
  for each row when (old.status = 'bench' and new.status <> 'bench') execute function private.bench_changed();
create trigger free_days_of_deleted before delete on public.matches
  for each row when (old.status = 'bench') execute function private.bench_changed();

-- A school that leaves. Its days go with it, so whoever was coming hears it before that.
create function private.school_leaves() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.alert(s.user_id, 'cancelled', format('Your shift %s is off', private.day_words(x.day, private.zone_of(old.zip))), old.name || ' left Subloom. This never counts against you.', '/days', true, x.ends_at)
  from public.shifts x join public.subs s on s.id = x.sub_id
  where x.school_id = old.id and x.status = 'booked' and x.ends_at > private.clock();
  update public.shifts x set status = 'cancelled', cancelled_at = private.clock(), cancelled_by = 'team'
  where x.school_id = old.id and x.status in ('booked', 'asking', 'nobody') and x.ends_at > private.clock();
  return old;
end;
$$;
create trigger school_leaves before delete on public.schools
  for each row execute function private.school_leaves();

-- A pause or a break takes back what was only a question. Booked days stay.
create function private.stop_asking() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  cover uuid;
begin
  for cover in
    with stopped as (
      update public.asks a set status = 'closed', answered_at = private.clock()
      where a.status = 'waiting' and case when tg_table_name = 'subs' then a.sub_id = new.id else a.match_id = new.id end
      returning a.cover_id
    ) select distinct s.cover_id from stopped s
  loop
    perform private.move_on(cover);
  end loop;
  return null;
end;
$$;
create trigger stop_asking after update of paused_at on public.subs
  for each row when (old.paused_at is null and new.paused_at is not null) execute function private.stop_asking();
create trigger stop_asking after update of paused_at on public.matches
  for each row when (old.paused_at is null and new.paused_at is not null) execute function private.stop_asking();

-- As before, except that a booked day can't be switched off by accident.
create or replace function private.set_day(day date, free boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  me uuid := private.hold_me();
  usual boolean;
begin
  if day is null or free is null or day < private.today() or day > private.today() + 60 or extract(isodow from day) > 5 then
    raise exception 'That day can not be changed.' using errcode = 'P0001', hint = 'day_closed';
  end if;
  if not free and exists (select 1 from public.shifts x where x.sub_id = me and x.day = day and x.status = 'booked') then
    raise exception 'You are booked that day.' using errcode = 'P0001', hint = 'day_booked';
  end if;
  select private.usually_free(s, day) into usual from public.subs s where s.id = me;
  if free = usual then
    delete from public.sub_days d where d.sub_id = me and d.day = day;
  else
    insert into public.sub_days (sub_id, day, free) values (me, day, free)
    on conflict on constraint sub_days_pkey do update set free = excluded.free;
  end if;
end;
$$;

-- What each side sees -------------------------------------------------------------------------------

-- Minutes between UTC and the school's clock on that day. The phone may be somewhere else.
create function private.offset_of(at timestamptz, zone text) returns integer
language sql stable set search_path = '' as $$
  select (extract(epoch from (at at time zone zone) - (at at time zone 'UTC')) / 60)::integer;
$$;

-- Who was asked for a day, who is asked now and who is next. Only for the school.
create function private.line_of(x public.shifts, c public.covers) returns jsonb
language sql stable security definer set search_path = '' as $$
  with asked as (
    select distinct on (a.match_id) a.match_id, a.asked_at, a.answered_at, a.answer_by,
      case when d.backed_out_at is not null then 'out' else a.status end as state,
      -- Someone who could not do all the days may still be asked for this one.
      c.split and a.status in ('passed', 'no_answer') and (select count(*) from public.ask_days e where e.ask_id = a.id) > 1 as may_do_one
    from public.asks a join public.ask_days d on d.ask_id = a.id
    where d.shift_id = x.id and a.cover_id = c.id and a.round = c.round and a.status <> 'closed'
    order by a.match_id, a.asked_at desc, a.status = 'waiting' desc
  ), next as (
    select l.match_id, l.state, l.place
    from private.line_up(x.school_id, case when c.split then array[tstzrange(x.starts_at, x.ends_at)] else (
      select array_agg(tstzrange(y.starts_at, y.ends_at) order by y.starts_at) from public.shifts y where y.cover_id = c.id and (y.id = x.id or y.status = 'asking')
    ) end) as l
    where x.status = 'asking' and l.state in ('ok', 'asleep', 'held') and not exists (
      select 1 from asked a where a.match_id = l.match_id and not a.may_do_one
    )
  ), both_lists as (
    select a.match_id, a.state, a.asked_at, a.answered_at, a.answer_by, 0 as part, extract(epoch from a.asked_at) as place from asked a
    where not exists (select 1 from next n where n.match_id = a.match_id)
    union all
    select n.match_id, case n.state when 'ok' then 'next' else 'later' end, null, null, null, 1, n.place from next n
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'match_id', b.match_id, 'name', p.full_name, 'state', b.state, 'asked_at', b.asked_at, 'answered_at', b.answered_at, 'answer_by', b.answer_by
  ) order by b.part, b.place), '[]')
  from both_lists b join public.matches m on m.id = b.match_id join public.subs s on s.id = m.sub_id join public.profiles p on p.id = s.user_id;
$$;

-- When alerts start again, if they are quiet now. Null while someone can be asked.
create function private.quiet_until(x public.shifts, zone text) returns timestamptz
language sql stable set search_path = '' as $$
  select case
    when own.at::time < own.opens then (own.at::date + own.opens) at time zone zone
    when own.at::time >= time '21:00' then (own.at::date + 1 + case when x.day = own.at::date + 1 then time '05:30' else time '07:00' end) at time zone zone
  end
  from (
    select private.clock() at time zone zone as at,
      case when x.day = (private.clock() at time zone zone)::date then time '05:30' else time '07:00' end as opens
  ) as own;
$$;

create function private.school_days() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', private.clock(), 'offset', private.offset_of(private.clock(), private.zone_of(h.zip)), 'days', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', x.id, 'cover_id', x.cover_id, 'day', x.day, 'starts_at', x.starts_at, 'ends_at', x.ends_at,
      'offset', private.offset_of(x.starts_at, private.zone_of(h.zip)),
      'status', x.status, 'teacher', jsonb_build_object('id', t.id, 'name', t.name, 'room', t.room),
      'has_plan', exists (select 1 from public.teacher_plans p where p.teacher_id = t.id),
      'cover_days', (select count(*) from public.shifts y where y.cover_id = c.id and y.status <> 'cancelled'), 'split', c.split,
      'match_id', x.match_id, 'name', p.full_name, 'rate', x.hourly_rate, 'booked_at', x.booked_at,
      'asked_at', c.created_at, 'offer', c.offer, 'plan_b', x.plan_b, 'cancelled_at', x.cancelled_at, 'nobody_at', x.nobody_at,
      'quiet_until', case when x.status = 'asking' then private.quiet_until(x, private.zone_of(h.zip)) end,
      'line', private.line_of(x, c)
    ) order by x.starts_at, t.name, x.id)
    from public.shifts x
    join public.covers c on c.id = x.cover_id
    join public.teachers t on t.id = x.teacher_id
    left join public.subs s on s.id = x.sub_id
    left join public.profiles p on p.id = s.user_id
    where x.school_id = h.id and x.day >= (private.clock() at time zone private.zone_of(h.zip))::date - 7
      and (x.status <> 'cancelled' or x.cancelled_at > private.clock() - interval '1 day')
  ), '[]'))
  from public.schools h where h.id = private.open_school();
$$;

-- The steps of a plan that fall in the hours someone is there. The one already going when they come in counts.
create function private.steps_during(steps jsonb, starts timestamptz, ends timestamptz, zone text) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(step order by place), '[]') from (
    select step, place, step ->> 'at' as at, lead(step ->> 'at') over (order by place) as next from jsonb_array_elements(steps) with ordinality as l (step, place)
  ) s
  where at < to_char(ends at time zone zone, 'HH24:MI') and (next is null or next > to_char(starts at time zone zone, 'HH24:MI'));
$$;

-- Everything a sub may know about the school before a yes.
create function private.ask_view(a public.asks) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', a.id, 'match_id', a.match_id, 'status', a.status, 'pace', a.pace, 'rate', a.hourly_rate, 'asked_at', a.asked_at, 'answer_by', a.answer_by,
    'school', h.name, 'city', h.city, 'miles', private.zip_miles(h.zip, s.zip), 'age_min', h.age_min, 'age_max', h.age_max,
    'offset', private.offset_of(a.asked_at, private.zone_of(h.zip)),
    -- Why there is nothing left to say yes to.
    'why', case when a.status in ('no_answer', 'closed', 'passed') and not bool_or(x.status in ('asking', 'nobody') and x.ends_at > private.clock()) then case
      when bool_or(x.status = 'booked' and x.sub_id is distinct from a.sub_id) then 'covered'
      when bool_or(x.status in ('cancelled', 'handled')) then 'cancelled' else 'over' end
      when a.status = 'closed' then 'busy' end,
    'steps', coalesce((
      select jsonb_agg(step ->> 'what') from public.teacher_plans p, jsonb_array_elements(private.steps_during(p.steps, min(x.starts_at), max(x.ends_at), private.zone_of(h.zip))) as step
      where p.teacher_id = c.teacher_id
    ), '[]'),
    'days', jsonb_agg(jsonb_build_object('id', x.id, 'day', x.day, 'starts_at', x.starts_at, 'ends_at', x.ends_at, 'offset', private.offset_of(x.starts_at, private.zone_of(h.zip)),
      'open', x.status in ('asking', 'nobody')) order by x.starts_at)
  )
  from public.covers c
  join public.schools h on h.id = c.school_id
  join public.subs s on s.id = a.sub_id
  join public.ask_days d on d.ask_id = a.id
  join public.shifts x on x.id = d.shift_id
  where c.id = a.cover_id
  group by h.id, s.id, c.teacher_id;
$$;

create function private.sub_shifts() returns jsonb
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
        'arrive', case when x.status = 'booked' and x.ends_at > private.clock() then p.arrive end,
        'has_plan', p.teacher_id is not null
      ) order by x.starts_at)
      from public.shifts x join public.schools h on h.id = x.school_id left join public.teacher_plans p on p.teacher_id = x.teacher_id
      where x.sub_id = s.id and x.status in ('booked', 'cancelled') and x.day >= private.today() - 7
        and (x.status = 'booked' or x.cancelled_at > private.clock() - interval '3 days')
    ), '[]')
  )
  from public.subs s where s.id = private.open_sub();
$$;

create function private.my_days() returns jsonb
language sql stable security definer set search_path = '' as $$ select coalesce(private.school_days(), private.sub_shifts()); $$;

-- The plan of one day, for the sub who said yes, until the day is over. What it says about the kids stays closed.
create function private.day_plan(shift uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'teacher', t.name, 'room', t.room, 'steps', private.steps_during(coalesce(p.steps, '[]'), x.starts_at, x.ends_at, private.zone_of(h.zip)), 'arrive', p.arrive, 'places', p.places, 'emergency', p.emergency,
    'has_kids', exists (select 1 from public.teacher_kids k where k.teacher_id = t.id)
  )
  from public.shifts x join public.schools h on h.id = x.school_id join public.teachers t on t.id = x.teacher_id left join public.teacher_plans p on p.teacher_id = t.id
  where x.id = shift and x.sub_id = private.open_sub() and x.status = 'booked' and x.ends_at > private.clock();
$$;

-- Both phones look again.
create function private.ping_days() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'days', 'person:' || person.id, true)
  from (
    select h.owner_id as id from public.schools h
    where h.id = case when tg_table_name = 'shifts' then (to_jsonb(new) ->> 'school_id')::uuid else (select c.school_id from public.covers c where c.id = (to_jsonb(new) ->> 'cover_id')::uuid) end
    union select s.user_id from public.subs s where s.id in ((to_jsonb(new) ->> 'sub_id')::uuid, (to_jsonb(old) ->> 'sub_id')::uuid)
  ) as person;
  return null;
exception when others then
  -- The app also looks again whenever it is opened.
  raise warning 'Could not ping about %: %', new.id, sqlerrm;
  return null;
end;
$$;
create trigger ping_days after insert or update on public.shifts for each row execute function private.ping_days();
create trigger ping_days after insert or update of status on public.asks for each row execute function private.ping_days();

-- As before, plus the days booked at other schools.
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
    'ask_again_at', private.ask_again_at(school, s.id),
    'paused', s.paused_at is not null,
    -- Only for a bench they are on, and only days they would usually be free. A day booked at another
    -- school looks the same as a day off, so nobody learns where they work.
    'days_off', case when whole then coalesce((
      select jsonb_agg(off.day order by off.day) from (
        select d.day from public.sub_days d
        where d.sub_id = s.id and not d.free and d.day >= private.today() and private.usually_free(s, d.day)
        union
        select x.day from public.shifts x
        where x.sub_id = s.id and x.status = 'booked' and x.school_id <> school and x.day >= private.today()
      ) off
    ), '[]') end
  )
  from public.subs s
  join public.profiles p on p.id = s.user_id
  join public.schools home on home.id = school
  where s.id = sub;
$$;

-- What the app calls --------------------------------------------------------------------------------

create function public.my_days() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.my_days(); $$;
create function public.my_teachers() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.my_teachers(); $$;
create function public.save_teacher(id uuid, name text, room text, starts time, ends time) returns void
language sql security invoker set search_path = '' as $$ select private.save_teacher(id, name, room, starts, ends); $$;
create function public.remove_teacher(teacher uuid) returns void
language sql security invoker set search_path = '' as $$ select private.remove_teacher(teacher); $$;
create function public.save_plan(teacher uuid, steps jsonb, arrive text, places text, emergency text, allergies text, pickup text) returns void
language sql security invoker set search_path = '' as $$ select private.save_plan(teacher, steps, arrive, places, emergency, allergies, pickup); $$;
create function public.who_can(teacher uuid, days date[], part text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.who_can(teacher, days, part); $$;
create function public.ask_bench(request uuid, teachers uuid[], days date[], part text) returns void
language sql security invoker set search_path = '' as $$ select private.ask_bench(request, teachers, days, part); $$;
create function public.cancel_day(shift uuid) returns void
language sql security invoker set search_path = '' as $$ select private.cancel_day(shift); $$;
create function public.use_plan_b(shift uuid, plan text) returns void
language sql security invoker set search_path = '' as $$ select private.use_plan_b(shift, plan); $$;
create function public.ask_again(shift uuid, offer integer default null) returns void
language sql security invoker set search_path = '' as $$ select private.ask_again(shift, offer); $$;
create function public.see_day(shift uuid) returns void
language sql security invoker set search_path = '' as $$ select private.see_day(shift); $$;
create function public.answer_ask(ask uuid, yes boolean) returns text
language sql security invoker set search_path = '' as $$ select private.answer_ask(ask, yes); $$;
create function public.back_out(shift uuid) returns void
language sql security invoker set search_path = '' as $$ select private.back_out(shift); $$;
create function public.day_plan(shift uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.day_plan(shift); $$;
create function public.save_device(token text, platform text) returns void
language sql security invoker set search_path = '' as $$ select private.save_device(token, platform); $$;
create function public.forget_device(token text) returns void
language sql security invoker set search_path = '' as $$ select private.forget_device(token); $$;

-- Access ---------------------------------------------------------------------------------------------

revoke execute on function
  private.clock(), private.zone_of(text), private.zone_of_school(uuid), private.time_words(timestamptz, text), private.day_words(date, text),
  private.pay_words(integer, tstzrange), private.first_name(text), private.with_travel(tstzrange, boolean), private.is_taken(uuid, uuid, tstzrange),
  private.is_free(public.subs, tstzrange, text), private.line_up(uuid, tstzrange[]),
  private.alert(uuid, text, text, text, text, boolean, timestamptz), private.call_send_alerts(), private.send_new_alerts(),
  private.answer_by(text, timestamptz, text, boolean), private.ask(public.covers, uuid[], uuid, text), private.ask_next(public.covers, uuid[]),
  private.close_asks(uuid), private.move_on(uuid), private.tend_cover(uuid), private.need_school(),
  private.hours_on(public.teachers, date, text, text), private.hold_shift(uuid), private.reopen(public.shifts, text), private.free_days(public.matches),
  private.bench_changed(), private.school_leaves(), private.stop_asking(), private.offset_of(timestamptz, text),
  private.line_of(public.shifts, public.covers), private.quiet_until(public.shifts, text), private.school_days(), private.ask_view(public.asks),
  private.sub_shifts(), private.ping_days(), private.asked_again(public.asks), private.steps_during(jsonb, timestamptz, timestamptz, text),
  private.my_days(), private.my_teachers(), private.save_teacher(uuid, text, text, time, time), private.remove_teacher(uuid),
  private.save_plan(uuid, jsonb, text, text, text, text, text), private.who_can(uuid, date[], text), private.ask_bench(uuid, uuid[], date[], text),
  private.cancel_day(uuid), private.use_plan_b(uuid, text), private.ask_again(uuid, integer), private.see_day(uuid), private.answer_ask(uuid, boolean),
  private.back_out(uuid), private.day_plan(uuid), private.save_device(text, text), private.forget_device(text),
  public.take_alerts(), public.alerts_sent(uuid[], jsonb), public.take_tickets(), public.drop_devices(text[]),
  public.my_days(), public.my_teachers(), public.save_teacher(uuid, text, text, time, time), public.remove_teacher(uuid),
  public.save_plan(uuid, jsonb, text, text, text, text, text), public.who_can(uuid, date[], text), public.ask_bench(uuid, uuid[], date[], text),
  public.cancel_day(uuid), public.use_plan_b(uuid, text), public.ask_again(uuid, integer), public.see_day(uuid), public.answer_ask(uuid, boolean),
  public.back_out(uuid), public.day_plan(uuid), public.save_device(text, text), public.forget_device(text)
  from public, anon, authenticated;
-- Each of these works out who is asking by itself.
grant execute on function
  private.my_days(), private.my_teachers(), private.save_teacher(uuid, text, text, time, time), private.remove_teacher(uuid),
  private.save_plan(uuid, jsonb, text, text, text, text, text), private.who_can(uuid, date[], text), private.ask_bench(uuid, uuid[], date[], text),
  private.cancel_day(uuid), private.use_plan_b(uuid, text), private.ask_again(uuid, integer), private.see_day(uuid), private.answer_ask(uuid, boolean),
  private.back_out(uuid), private.day_plan(uuid), private.save_device(text, text), private.forget_device(text),
  public.my_days(), public.my_teachers(), public.save_teacher(uuid, text, text, time, time), public.remove_teacher(uuid),
  public.save_plan(uuid, jsonb, text, text, text, text, text), public.who_can(uuid, date[], text), public.ask_bench(uuid, uuid[], date[], text),
  public.cancel_day(uuid), public.use_plan_b(uuid, text), public.ask_again(uuid, integer), public.see_day(uuid), public.answer_ask(uuid, boolean),
  public.back_out(uuid), public.day_plan(uuid), public.save_device(text, text), public.forget_device(text)
  to authenticated;
grant execute on function public.take_alerts(), public.alerts_sent(uuid[], jsonb), public.take_tickets(), public.drop_devices(text[]) to service_role;

-- No policies on purpose. The functions above are the only way in.
alter table public.teachers enable row level security;
alter table public.teacher_plans enable row level security;
alter table public.teacher_kids enable row level security;
alter table public.covers enable row level security;
alter table public.shifts enable row level security;
alter table public.asks enable row level security;
alter table public.ask_days enable row level security;
alter table public.devices enable row level security;
alter table public.alerts enable row level security;
revoke all on public.teachers, public.teacher_plans, public.teacher_kids, public.covers, public.shifts, public.asks, public.ask_days, public.devices, public.alerts
  from anon, authenticated;
grant all on public.teachers, public.teacher_plans, public.teacher_kids, public.covers, public.shifts, public.asks, public.ask_days, public.devices, public.alerts
  to service_role;
