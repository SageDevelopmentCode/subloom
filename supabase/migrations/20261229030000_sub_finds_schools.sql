-- A sub finds schools: the schools that want to be found, asking to join a bench, and keeping their own
-- week right with a pause, days off and a tap that says it still fits.
--
-- A school is only shown once it turned that on itself. A sub sees what an invite would show, and never
-- the address or who runs it. A request turns into a match when the school says yes.

-- Tables ---------------------------------------------------------------------------------------

alter table public.subs
  -- Hidden from schools until they come back.
  add column paused_at timestamptz,
  -- When they last said that their week is right.
  add column week_confirmed_at timestamptz not null default now();

alter table public.matches
  -- The sub asked first, and the school said yes.
  add column asked boolean not null default false;

-- A school that wants subs to find it, and the days it needs.
create table public.school_openings (
  school_id uuid primary key references public.schools (id) on delete cascade,
  days text[] not null check (cardinality(days) > 0 and days <@ array['mon', 'tue', 'wed', 'thu', 'fri']),
  -- Null means it is off. The days stay for the next time.
  on_at timestamptz,
  updated_at timestamptz not null default now()
);
create trigger touch_updated_at before update on public.school_openings
  for each row execute function private.touch_updated_at();

-- A sub asks a school. It has no words of its own, so nothing in it needs checking.
create table public.bench_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  sub_id uuid not null references public.subs (id) on delete cascade,
  -- One nobody answered stays 'open' after expires_at. private.request_status() says 'expired'.
  -- 'ended' means something else settled it: an invite, or the team took one of them off.
  status text not null default 'open' check (status in ('open', 'accepted', 'declined', 'expired', 'taken_back', 'ended')),
  days text[] not null check (cardinality(days) > 0 and days <@ array['mon', 'tue', 'wed', 'thu', 'fri']),
  -- What they asked for that day. Changing their rate later doesn't change this.
  hourly_rate smallint not null check (hourly_rate between 10 and 100),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  answered_at timestamptz,
  match_id uuid references public.matches (id) on delete set null,
  -- Null means the email still has to go out.
  emailed_at timestamptz,
  answer_emailed_at timestamptz
);
comment on column public.bench_requests.hourly_rate is 'Whole US dollars.';
create unique index bench_requests_one_open_idx on public.bench_requests (school_id, sub_id) where status = 'open';
create index bench_requests_school_id_idx on public.bench_requests (school_id, created_at desc);
create index bench_requests_sub_id_idx on public.bench_requests (sub_id, created_at desc);
create index bench_requests_match_id_idx on public.bench_requests (match_id);

-- The days that differ from their usual week, in either direction.
create table public.sub_days (
  sub_id uuid not null references public.subs (id) on delete cascade,
  day date not null check (extract(isodow from day) < 6),
  free boolean not null,
  primary key (sub_id, day)
);

-- Small helpers -----------------------------------------------------------------------------------

create function private.today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'America/Chicago')::date; $$;

create function private.usually_free(s public.subs, day date) returns boolean
language sql immutable set search_path = '' as $$
  select (array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])[extract(isodow from day)::integer] = any (s.free_mornings || s.free_afternoons);
$$;

-- The days in both lists, Monday first.
create function private.shared_days(a text[], b text[]) returns text[]
language sql immutable set search_path = '' as $$
  select array(select day from unnest(array['mon', 'tue', 'wed', 'thu', 'fri']) with ordinality as w (day, place) where day = any (a) and day = any (b) order by place);
$$;

create function private.request_status(r public.bench_requests) returns text
language sql stable set search_path = '' as $$
  select case when r.status = 'open' and r.expires_at <= now() then 'expired' else r.status end;
$$;

-- When this sub may ask this school again. Null means now. A no, no answer, or a chat the school ended
-- counts for 30 days. One they took back can be sent once more.
create function private.ask_school_again_at(school uuid, sub uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select max(again) from (
    select max(r.created_at) + interval '30 days' as again
    from public.bench_requests r
    where r.school_id = school and r.sub_id = sub and r.created_at > now() - interval '30 days'
    having bool_or(private.request_status(r) in ('declined', 'expired')) or count(*) filter (where r.status = 'taken_back') >= 2
    union all
    select max(m.ended_at) + interval '30 days'
    from public.matches m
    where m.school_id = school and m.sub_id = sub and m.status = 'ended' and m.ended_by = 'school'
      and m.answered_at is not null and m.ended_at > now() - interval '30 days'
  ) as rules;
$$;

-- What a sub may see about a school it does not know yet. The same as in an invite, without the person.
create function private.school_card(school uuid, sub uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', home.id, 'name', home.name, 'city', home.city, 'miles', private.zip_miles(home.zip, s.zip),
    'age_min', home.age_min, 'age_max', home.age_max, 'kid_count', home.kid_count, 'teaching_styles', home.teaching_styles,
    'needs', coalesce((select o.days from public.school_openings o where o.school_id = home.id and o.on_at is not null), '{}'),
    'ask_again_at', private.ask_school_again_at(home.id, s.id)
  )
  from public.schools home, public.subs s
  where home.id = school and s.id = sub;
$$;

-- Keeping the week right --------------------------------------------------------------------------

-- Changing their free times says as much as the button does. The name puts it after guard_sub.
create function private.note_week() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.week_confirmed_at := now();
  return new;
end;
$$;
create trigger note_week before update on public.subs
  for each row when (
    old.free_mornings is distinct from new.free_mornings or old.free_afternoons is distinct from new.free_afternoons
    or (new.status = 'approved' and old.status <> 'approved')
  ) execute function private.note_week();

create function private.hold_me() returns uuid
language plpgsql set search_path = '' as $$
declare
  me uuid := private.open_sub();
begin
  if me is null then
    raise exception 'Only an approved sub can do that.' using errcode = '42501';
  end if;
  perform 1 from public.subs s where s.id = me for update;
  return me;
end;
$$;

create function private.confirm_week() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.hold_me();
begin
  update public.subs set week_confirmed_at = now() where id = me;
end;
$$;

-- Their benches have to know, so their phones look again.
create function private.pause_me(paused boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.hold_me();
begin
  -- Someone who comes back has just looked at it.
  update public.subs s
  set paused_at = case when paused then coalesce(s.paused_at, now()) end,
      week_confirmed_at = case when paused then s.week_confirmed_at else now() end
  where s.id = me;
  begin
    perform realtime.send(jsonb_build_object('match', m.id), 'match', 'person:' || home.owner_id, true)
    from public.matches m join public.schools home on home.id = m.school_id
    where m.sub_id = me and m.status in ('talking', 'bench');
  exception when others then
    -- The app also looks again whenever it is opened.
    raise warning 'Could not tell the schools of sub %: %', me, sqlerrm;
  end;
end;
$$;

-- Only what differs from their usual week is kept.
create function private.set_day(day date, free boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  me uuid := private.hold_me();
  usual boolean;
begin
  if day is null or free is null or day < private.today() or day > private.today() + 60 or extract(isodow from day) > 5 then
    raise exception 'That day can not be changed.' using errcode = 'P0001', hint = 'day_closed';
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

-- Finding a school --------------------------------------------------------------------------------

create function private.set_opening(days text[], is_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := private.open_school();
begin
  if school is null then
    raise exception 'Only an approved school can do that.' using errcode = '42501';
  end if;
  if coalesce(cardinality(days), 0) = 0 or is_on is null then
    raise exception 'Subs need this answer.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  insert into public.school_openings (school_id, days, on_at)
  values (school, private.shared_days(array['mon', 'tue', 'wed', 'thu', 'fri'], days), case when is_on then now() end)
  on conflict on constraint school_openings_pkey do update
  set days = excluded.days, on_at = case when is_on then coalesce(public.school_openings.on_at, now()) end;
end;
$$;

create function private.my_opening() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('days', o.days, 'is_on', o.on_at is not null)
  from public.school_openings o where o.school_id = private.open_school();
$$;

-- Schools that want to be found, as far as the sub wants to go. The most shared days first, then the
-- nearest. One that said no not long ago comes last.
create function private.find_schools() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.subs;
begin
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
        where o.on_at is not null and home.status = 'approved' and home.state = me.state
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

-- Asking a school ---------------------------------------------------------------------------------

-- Asking twice is fine. A phone that lost its connection tries again.
create function private.ask_school(school uuid, seen_rate integer) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  -- Locked, so two at once can't both be the last one allowed.
  held uuid := private.hold_me();
  me public.subs;
  home public.schools;
  needs text[];
  shared text[];
  made uuid;
begin
  select * into me from public.subs s where s.id = held;
  update public.bench_requests r set status = 'expired' where r.sub_id = me.id and r.status = 'open' and r.expires_at <= now();
  select r.id into made from public.bench_requests r where r.school_id = school and r.sub_id = me.id and r.status = 'open';
  if made is not null then return made; end if;

  if me.paused_at is not null then
    raise exception 'You are paused.' using errcode = 'P0001', hint = 'you_paused';
  end if;
  select * into home from public.schools s where s.id = school and s.status = 'approved' and s.state = me.state for share;
  select o.days into needs from public.school_openings o where o.school_id = home.id and o.on_at is not null;
  if home.id is null or needs is null or private.zip_miles(home.zip, me.zip) > me.miles then
    raise exception 'This school is not looking right now.' using errcode = 'P0001', hint = 'school_gone';
  end if;
  if exists (select 1 from public.matches m where m.school_id = home.id and m.sub_id = me.id and private.match_status(m) in ('invited', 'talking', 'bench')) then
    raise exception 'You two are already in touch.' using errcode = 'P0001', hint = 'in_touch';
  end if;
  if private.ask_school_again_at(home.id, me.id) is not null then
    raise exception 'You asked this school not long ago.' using errcode = 'P0001', hint = 'asked_school';
  end if;
  if (select count(*) from public.bench_requests r where r.sub_id = me.id and r.status = 'open') >= 5 then
    raise exception 'Five open requests is the most.' using errcode = 'P0001', hint = 'too_many_requests';
  end if;
  shared := private.shared_days(needs, me.free_mornings || me.free_afternoons);
  -- Either side can change these while the sub is reading.
  if cardinality(shared) = 0 or me.hourly_rate is distinct from seen_rate then
    raise exception 'Something changed.' using errcode = 'P0001', hint = 'school_changed';
  end if;

  insert into public.bench_requests (school_id, sub_id, days, hourly_rate)
  values (home.id, me.id, shared, me.hourly_rate) returning id into made;
  return made;
end;
$$;

create function private.take_back_request(request uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  asked public.bench_requests;
begin
  select r.* into asked from public.bench_requests r where r.id = request and r.sub_id = private.open_sub() for update;
  if asked.id is null or asked.status = 'accepted' then
    raise exception 'This request is closed.' using errcode = 'P0001', hint = 'request_gone';
  end if;
  if private.request_status(asked) <> 'open' then return; end if;
  update public.bench_requests set status = 'taken_back', answered_at = now() where id = request;
end;
$$;

-- A yes is the same as a sub saying yes to an invite: the two can talk, and the interview is next.
-- Returns the match, or null for a no.
create function private.answer_request(request uuid, yes boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  asked public.bench_requests;
  made uuid;
begin
  select r.* into asked from public.bench_requests r where r.id = request and r.school_id = private.open_school() for update;
  if asked.id is null or yes is null then
    raise exception 'There is no such request.' using errcode = 'P0001', hint = 'request_gone';
  end if;
  if yes and asked.status = 'accepted' then return asked.match_id; end if;
  if not yes and asked.status = 'declined' then return null; end if;
  if private.request_status(asked) <> 'open' then
    raise exception 'This request is closed.' using errcode = 'P0001', hint = 'request_gone';
  end if;

  update public.bench_requests set status = case when yes then 'accepted' else 'declined' end, answered_at = now() where id = request;
  if not yes then return null; end if;

  insert into public.matches (
    school_id, sub_id, days, reasons, message, hourly_rate, status, asked, places_open, invited_at, answered_at,
    invite_emailed_at, answer_emailed_at, school_seen_at, sub_news, sub_news_at
  ) values (
    asked.school_id, asked.sub_id, asked.days, '{same_day,planned}', 'I would like to join your bench.', asked.hourly_rate,
    'talking', true, true, asked.created_at, now(), now(), now(), clock_timestamp(), 'request_yes', clock_timestamp()
  ) returning id into made;
  update public.bench_requests set match_id = made where id = request;
  return made;
end;
$$;

-- For a school, who is waiting for an answer. For a sub, every school it asked in the last 30 days.
create function private.my_requests() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as materialized (
    select private.open_school() as school, private.open_sub() as sub
  ), mine as (
    select r.*, private.request_status(r) as now_status, me.school is not null as as_school
    from public.bench_requests r, me
    where (r.school_id = me.school and private.request_status(r) = 'open')
      or (r.sub_id = me.sub and (private.request_status(r) = 'open' or r.created_at > now() - interval '30 days'))
    order by r.created_at desc
    limit 200
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', mine.id, 'status', mine.now_status, 'days', mine.days, 'rate', mine.hourly_rate,
    'created_at', mine.created_at, 'expires_at', mine.expires_at, 'match_id', mine.match_id,
    'sub', case when mine.as_school then private.sub_view(mine.sub_id, mine.school_id) end,
    'school', case when not mine.as_school then private.school_card(mine.school_id, mine.sub_id) end
  ) order by mine.created_at desc), '[]')
  from mine;
$$;

-- What settles a request by itself ----------------------------------------------------------------

-- An invite says yes before the school has read the request.
create function private.settle_request() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.bench_requests r set status = 'ended', answered_at = now()
  where r.school_id = new.school_id and r.sub_id = new.sub_id and r.status = 'open';
  return null;
end;
$$;
create trigger settle_request after insert on public.matches
  for each row execute function private.settle_request();

create function private.close_requests() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.bench_requests r set status = 'ended', answered_at = now()
  where r.status = 'open' and case when tg_table_name = 'subs' then r.sub_id = new.id else r.school_id = new.id end;
  return null;
end;
$$;
create trigger close_requests after update of status on public.subs
  for each row when (old.status = 'approved' and new.status <> 'approved') execute function private.close_requests();
create trigger close_requests after update of status on public.schools
  for each row when (old.status = 'approved' and new.status <> 'approved') execute function private.close_requests();

-- Someone who is paused is not in search, but their profile can still be open on a phone. A school that
-- knows them and asks by email still gets through.
create function private.refuse_when_paused() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.subs s where s.id = new.sub_id and s.paused_at is not null) then
    raise exception 'This sub is taking a break.' using errcode = 'P0001', hint = 'sub_paused';
  end if;
  return new;
end;
$$;
create trigger refuse_when_paused before insert on public.matches
  for each row when (new.status = 'invited' and not new.known) execute function private.refuse_when_paused();

-- Both phones look again, as they do for a match.
create trigger ping_new_request after insert on public.bench_requests
  for each row execute function private.ping_match();
create trigger ping_request after update on public.bench_requests
  for each row when (old.status is distinct from new.status) execute function private.ping_match();

-- What schools see, and in what order -------------------------------------------------------------

-- As before, without anyone who is paused. Among subs with as many of the days, a week that was
-- confirmed in the last 14 days comes first.
create or replace function private.search_subs(
  days text[], age_from integer, age_to integer, must text[], within integer, top_rate integer, skip integer, take integer
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  home public.schools;
  result jsonb;
begin
  select * into home from public.schools s where s.id = private.open_school();
  if home.id is null then
    raise exception 'Only an approved school can do that.' using errcode = '42501';
  end if;

  with near as materialized (
    select s.id, s.created_at, private.zip_miles(home.zip, s.zip) as miles, s.miles as goes,
      s.week_confirmed_at > now() - interval '14 days' as fresh,
      (select count(*) from unnest(days) as d (day) where d.day = any (s.free_mornings) or d.day = any (s.free_afternoons)) as fits
    from public.subs s
    where s.status = 'approved' and s.state = home.state and s.paused_at is null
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

-- As before, plus a pause, and days off for a bench they are on.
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
    -- Only for a bench they are on, and only days they would usually be free.
    'days_off', case when whole then coalesce((
      select jsonb_agg(d.day order by d.day) from public.sub_days d
      where d.sub_id = s.id and not d.free and d.day >= private.today() and private.usually_free(s, d.day)
    ), '[]') end
  )
  from public.subs s
  join public.profiles p on p.id = s.user_id
  join public.schools home on home.id = school
  where s.id = sub;
$$;

-- As before, plus who asked first.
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
    'asked', mine.asked,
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

-- Someone who was invited by email ----------------------------------------------------------------

-- Who asked the person that is signed in, by the email address they proved is theirs. They have not
-- signed up yet, so this doesn't wait for the team.
create function private.my_inviters() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', i.id, 'name', split_part(i.name, ' ', 1), 'school', home.name, 'city', home.city,
    'person', split_part(btrim(coalesce(p.full_name, '')), ' ', 1)
  ) order by i.created_at), '[]')
  from auth.users u
  join public.known_invites i on i.email = lower(u.email)
  join public.schools home on home.id = i.school_id and home.status = 'approved'
  join public.profiles p on p.id = home.owner_id
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null
    and i.ended_at is null and i.claimed_at is null and i.expires_at > now();
$$;

-- "I don't know this school." The team hears about it, because it can be a wrong address or worse.
create function private.refuse_inviter(invite uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  asked public.known_invites;
  home_name text;
begin
  update public.known_invites i set ended_at = now()
  from auth.users u
  where i.id = invite and u.id = (select auth.uid()) and u.email_confirmed_at is not null and i.email = lower(u.email)
    and i.ended_at is null and i.claimed_at is null
  returning i.* into asked;
  if asked.id is null then return; end if;

  begin
    select name into home_name from public.schools where id = asked.school_id;
    perform private.post_to_discord('DISCORD_SIGNUPS_WEBHOOK_URL', jsonb_build_object(
      'embeds', jsonb_build_array(jsonb_build_object(
        'title', 'Someone does not know the school that invited them',
        'description', rtrim(coalesce(nullif((select decrypted_secret from vault.decrypted_secrets where name = 'admin_url'), ''), 'http://localhost:3000'), '/') || '/schools/' || asked.school_id,
        'color', 14723100, 'timestamp', now(),
        'fields', jsonb_build_array(
          jsonb_build_object('name', 'School', 'value', private.discord_text(home_name), 'inline', true),
          jsonb_build_object('name', 'Invited', 'value', private.discord_text(asked.email, 254), 'inline', true)
        )
      ))
    ));
  exception when others then
    -- A failed post must never stop the sign-up.
    raise warning 'Could not announce a refused invite %: %', invite, sqlerrm;
  end;
end;
$$;

-- For the team's website --------------------------------------------------------------------------

-- As before, plus whether subs can find it and who is waiting for an answer.
create or replace function private.school_bench(school uuid) returns jsonb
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
      ),
      'listed_days', (select o.days from public.school_openings o where o.school_id = school and o.on_at is not null),
      'requests', (select count(*) from public.bench_requests r where r.school_id = school and private.request_status(r) = 'open')
    )
    from public.matches m where m.school_id = school
  );
end;
$$;

create function private.open_requests(sub uuid) returns integer
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  return (select count(*) from public.bench_requests r where r.sub_id = sub and private.request_status(r) = 'open');
end;
$$;

-- Emails -------------------------------------------------------------------------------------------

-- Gets one email about a request ready for the match-email function, which is the only one that can call
-- this. A yes goes out as news about the match. No row comes back when there is nothing left to send.
create function public.prepare_request_email(person uuid, request uuid, kind text) returns table (
  to_name text, to_email text, school_name text, city text, sub_name text, days text[], hourly_rate smallint
)
language sql stable security definer set search_path = '' as $$
  select
    split_part(btrim(case when kind = 'request' then owner.full_name else sub_person.full_name end), ' ', 1),
    (select u.email::text from auth.users u where u.id = case when kind = 'request' then owner.id else sub_person.id end),
    home.name, home.city, private.public_name(sub_person.full_name), r.days, r.hourly_rate
  from public.bench_requests r
  join public.schools home on home.id = r.school_id
  join public.profiles owner on owner.id = home.owner_id
  join public.subs s on s.id = r.sub_id
  join public.profiles sub_person on sub_person.id = s.user_id
  where r.id = request and (
    (kind = 'request' and sub_person.id = person and private.request_status(r) = 'open' and r.emailed_at is null)
    or (kind = 'request_no' and owner.id = person and r.status = 'declined' and r.answer_emailed_at is null)
  );
$$;

create function public.request_emailed(request uuid, kind text) returns void
language sql set search_path = '' as $$
  update public.bench_requests
  set emailed_at = case when kind = 'request' then now() else emailed_at end,
      answer_emailed_at = case when kind = 'request_no' then now() else answer_emailed_at end
  where id = request;
$$;

select cron.schedule('forget-old-requests-and-days', '50 9 * * *', $$
  delete from public.bench_requests where created_at < now() - interval '90 days';
  delete from public.sub_days where day < private.today() - 7;
$$);

-- What the app calls --------------------------------------------------------------------------------

create function public.find_schools() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.find_schools(); $$;
create function public.ask_school(school uuid, seen_rate integer) returns uuid
language sql security invoker set search_path = '' as $$ select private.ask_school(school, seen_rate); $$;
create function public.take_back_request(request uuid) returns void
language sql security invoker set search_path = '' as $$ select private.take_back_request(request); $$;
create function public.answer_request(request uuid, yes boolean) returns uuid
language sql security invoker set search_path = '' as $$ select private.answer_request(request, yes); $$;
create function public.my_requests() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.my_requests(); $$;
create function public.set_opening(days text[], is_on boolean) returns void
language sql security invoker set search_path = '' as $$ select private.set_opening(days, is_on); $$;
create function public.my_opening() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.my_opening(); $$;
create function public.pause_me(paused boolean) returns void
language sql security invoker set search_path = '' as $$ select private.pause_me(paused); $$;
create function public.confirm_week() returns void
language sql security invoker set search_path = '' as $$ select private.confirm_week(); $$;
create function public.set_day(day date, free boolean) returns void
language sql security invoker set search_path = '' as $$ select private.set_day(day, free); $$;
create function public.my_inviters() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.my_inviters(); $$;
create function public.refuse_inviter(invite uuid) returns void
language sql security invoker set search_path = '' as $$ select private.refuse_inviter(invite); $$;
create function public.open_requests(sub uuid) returns integer
language sql stable security invoker set search_path = '' as $$ select private.open_requests(sub); $$;

-- Access ---------------------------------------------------------------------------------------------

revoke execute on function
  private.today(), private.usually_free(public.subs, date), private.shared_days(text[], text[]),
  private.request_status(public.bench_requests), private.ask_school_again_at(uuid, uuid), private.school_card(uuid, uuid),
  private.note_week(), private.hold_me(), private.settle_request(), private.close_requests(), private.refuse_when_paused(),
  private.confirm_week(), private.pause_me(boolean), private.set_day(date, boolean), private.set_opening(text[], boolean),
  private.my_opening(), private.find_schools(), private.ask_school(uuid, integer), private.take_back_request(uuid),
  private.answer_request(uuid, boolean), private.my_requests(), private.my_inviters(), private.refuse_inviter(uuid),
  private.open_requests(uuid),
  public.prepare_request_email(uuid, uuid, text), public.request_emailed(uuid, text),
  public.find_schools(), public.ask_school(uuid, integer), public.take_back_request(uuid), public.answer_request(uuid, boolean),
  public.my_requests(), public.set_opening(text[], boolean), public.my_opening(), public.pause_me(boolean), public.confirm_week(),
  public.set_day(date, boolean), public.my_inviters(), public.refuse_inviter(uuid), public.open_requests(uuid)
  from public, anon, authenticated;
-- Each of these works out who is asking by itself.
grant execute on function
  private.confirm_week(), private.pause_me(boolean), private.set_day(date, boolean), private.set_opening(text[], boolean),
  private.my_opening(), private.find_schools(), private.ask_school(uuid, integer), private.take_back_request(uuid),
  private.answer_request(uuid, boolean), private.my_requests(), private.my_inviters(), private.refuse_inviter(uuid),
  private.open_requests(uuid),
  public.find_schools(), public.ask_school(uuid, integer), public.take_back_request(uuid), public.answer_request(uuid, boolean),
  public.my_requests(), public.set_opening(text[], boolean), public.my_opening(), public.pause_me(boolean), public.confirm_week(),
  public.set_day(date, boolean), public.my_inviters(), public.refuse_inviter(uuid), public.open_requests(uuid)
  to authenticated;
grant execute on function public.prepare_request_email(uuid, uuid, text), public.request_emailed(uuid, text) to service_role;

alter table public.school_openings enable row level security;
alter table public.bench_requests enable row level security;
alter table public.sub_days enable row level security;
revoke all on public.school_openings, public.bench_requests, public.sub_days from anon, authenticated;
grant all on public.school_openings, public.bench_requests, public.sub_days to service_role;
-- The first two have no policies on purpose. The functions above are the only way in. A sub reads its own
-- days, and changes them through set_day().
grant select on public.sub_days to authenticated;
create policy "Read your own days" on public.sub_days
  for select to authenticated using (sub_id in (select s.id from public.subs s where s.user_id = (select auth.uid())));
