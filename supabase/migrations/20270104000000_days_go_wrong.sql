-- Days that go wrong: the school closes, a school cancels, a sub has to leave in the middle of a day, and a
-- background check that no longer covers a booked day.
--
-- None of it goes on the record of a sub. An amount is never in an alert or in the Activity list.

-- Tables -------------------------------------------------------------------------------------------

-- A day the whole school is closed. Opening again keeps the row, so it can be seen who did what.
create table public.school_closures (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  day date not null check (extract(isodow from day) < 6),
  made_by uuid references auth.users (id) on delete set null,
  made_at timestamptz not null,
  undone_by uuid references auth.users (id) on delete set null,
  undone_at timestamptz
);
create unique index school_closures_one_idx on public.school_closures (school_id, day) where undone_at is null;
create index school_closures_school_id_idx on public.school_closures (school_id, made_at);

-- A booked day the school called off. It stays when the day is asked for again, so our team can count.
create table public.school_cancels (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.shifts (id) on delete cascade,
  school_id uuid not null references public.schools (id) on delete cascade,
  sub_id uuid references public.subs (id) on delete set null,
  day date not null,
  reason text check (reason in ('teacher_back', 'closed', 'plans')),
  -- Less than a day before it started.
  short boolean not null,
  -- What the school said about pay for short notice. Null when it was not asked.
  pay text check (pay in ('none', 'hours', 'day')),
  made_by uuid references auth.users (id) on delete set null,
  made_at timestamptz not null
);
create index school_cancels_school_id_idx on public.school_cancels (school_id, made_at);
create index school_cancels_shift_id_idx on public.school_cancels (shift_id, made_at);
create index school_cancels_sub_id_idx on public.school_cancels (sub_id);

-- A sub who is there and has to leave early. Why is never asked and never kept.
create table public.shift_leaves (
  shift_id uuid primary key references public.shifts (id) on delete cascade,
  school_id uuid not null references public.schools (id) on delete cascade,
  sub_id uuid not null references public.subs (id) on delete cascade,
  how text not null check (how in ('until', 'half_hour', 'ten', 'now')),
  said_at timestamptz not null,
  -- Null when they stay until someone comes.
  leave_by timestamptz,
  -- The school said that someone is with the kids, or the next sub clocked in.
  taken_at timestamptz,
  taken_by uuid references auth.users (id) on delete set null,
  -- "I can stay."
  back_at timestamptz,
  told_again_at timestamptz
);
create index shift_leaves_school_id_idx on public.shift_leaves (school_id);
create index shift_leaves_sub_id_idx on public.shift_leaves (sub_id);

alter table public.shifts
  drop constraint shifts_cancelled_by_check,
  -- 'sub': the rest of a day, when the sub who wanted to leave could stay.
  add constraint shifts_cancelled_by_check check (cancelled_by in ('school', 'team', 'sub')),
  -- Who lost this day because their check does not reach it, and when we told the school that it is close.
  add column check_sub uuid references public.subs (id) on delete set null,
  add column check_lost_at timestamptz,
  add column check_told_at timestamptz;
create index shifts_check_sub_idx on public.shifts (check_sub) where check_sub is not null;

-- A day can be paid once for short notice to someone, and once for the hours of whoever worked it in the end.
alter table public.day_pay
  drop constraint day_pay_why_check,
  add constraint day_pay_why_check check (why in ('worked', 'short_notice')),
  drop constraint day_pay_shift_id_key;
create unique index day_pay_worked_idx on public.day_pay (shift_id) where why = 'worked';
create unique index day_pay_short_idx on public.day_pay (shift_id, sub_id) where why = 'short_notice';

-- Pay for short notice --------------------------------------------------------------------------------

create function private.is_short(starts_at timestamptz) returns boolean
language sql stable set search_path = '' as $$ select starts_at < private.clock() + interval '24 hours'; $$;

-- Two hours or the whole day. It only ever goes up.
create function private.owe_short_notice(x public.shifts, pay text) returns boolean
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  until timestamptz := case when pay = 'day' then x.ends_at else least(x.starts_at + interval '2 hours', x.ends_at) end;
  before public.day_pay;
begin
  select * into before from public.day_pay d where d.shift_id = x.id and d.sub_id = x.sub_id and d.why = 'short_notice' for update;
  if before.id is not null then
    if until - x.starts_at <= before.went_out - before.came_in then return false; end if;
    update public.day_pay d set came_in = x.starts_at, went_out = until, cents = private.pay_cents(d.hourly_rate, x.starts_at, until), owed_at = private.clock(), reminders = 0
    where d.id = before.id;
    return true;
  end if;
  insert into public.day_pay (shift_id, school_id, sub_id, school_name, sub_name, zone, why, day, came_in, went_out, hourly_rate, cents, owed_at)
  select x.id, h.id, s.id, coalesce(h.name, 'A school'), coalesce(p.full_name, 'A sub'), private.zone_of(h.zip), 'short_notice', x.day, x.starts_at, until,
    x.hourly_rate, private.pay_cents(x.hourly_rate, x.starts_at, until), private.clock()
  from public.schools h, public.subs s join public.profiles p on p.id = s.user_id
  where h.id = x.school_id and s.id = x.sub_id and x.hourly_rate is not null;
  return found;
end;
$$;

-- After a "No", a school can still say yes for a week.
create function private.add_short_pay(shift uuid, pay text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  x public.shifts := private.hold_shift(shift);
  told public.school_cancels;
begin
  select * into told from public.school_cancels c where c.shift_id = shift and c.sub_id = x.sub_id order by c.made_at desc limit 1;
  if x.status <> 'cancelled' or told.id is null or not told.short or told.made_at < private.clock() - interval '7 days' then
    raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
  end if;
  if pay is null or pay not in ('hours', 'day') then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  if not private.owe_short_notice(x, pay) then return; end if;
  update public.school_cancels c set pay = pay where c.id = told.id;
  perform private.alert(s.user_id, 'pay_short', 'You get paid for short notice', format('%s, %s.', h.name, private.pay_days_words(array[x.day])), '/day/' || shift, false, private.clock() + interval '3 days')
  from public.subs s, public.schools h where s.id = x.sub_id and h.id = x.school_id;
end;
$$;

-- A school cancels ------------------------------------------------------------------------------------

-- The day is held already, and nobody is there yet. The sub hears everything in one alert.
create function private.call_off(x public.shifts, reason text, pay text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  short boolean := private.is_short(x.starts_at);
  said text := case when short then pay end;
begin
  update public.shifts w set status = 'cancelled', cancelled_at = private.clock(), cancelled_by = 'school' where w.id = x.id;
  if x.status <> 'booked' then return; end if;
  insert into public.school_cancels (shift_id, school_id, sub_id, day, reason, short, pay, made_by, made_at)
  values (x.id, x.school_id, x.sub_id, x.day, reason, short, said, (select auth.uid()), private.clock());
  if said in ('hours', 'day') then perform private.owe_short_notice(x, said); end if;
  perform private.alert(s.user_id, 'cancelled', format('Your shift %s is off', private.day_words(x.day, private.zone_of(h.zip))),
    h.name || case reason when 'teacher_back' then ': the teacher is back.' when 'closed' then ' is closed.' when 'plans' then ': plans changed.' else ' does not need a sub.' end
      || case when said in ('hours', 'day') then ' You get paid for the short notice.' else '' end || ' This never counts against you.', '/day/' || x.id, true, x.ends_at)
  from public.subs s, public.schools h where s.id = x.sub_id and h.id = x.school_id;
end;
$$;

create function private.need_pay_choice(pay text) returns void
language plpgsql stable set search_path = '' as $$
begin
  if pay is null or pay not in ('none', 'hours', 'day') then
    raise exception 'This day starts in less than 24 hours. Say if you pay for the short notice.' using errcode = 'P0001', hint = 'pay_choice';
  end if;
end;
$$;

drop function public.cancel_day(uuid);
drop function private.cancel_day(uuid);
-- An app from before this step sends no reason, and is not asked about pay.
create function private.cancel_day(shift uuid, reason text, pay text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_shift(shift);
begin
  if current.status = 'cancelled' then return; end if;
  if current.ends_at <= private.clock() then
    raise exception 'That day is over.' using errcode = 'P0001', hint = 'day_over';
  end if;
  if exists (select 1 from public.shift_times t where t.shift_id = shift and t.in_at is not null) then
    raise exception 'The sub is already there.' using errcode = 'P0001', hint = 'sub_is_in';
  end if;
  if reason is not null and reason not in ('teacher_back', 'closed', 'plans') then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  if current.status = 'booked' and reason is not null and private.is_short(current.starts_at) then perform private.need_pay_choice(pay); end if;
  perform private.call_off(current, reason, pay);
  perform private.move_on(current.cover_id);
end;
$$;

-- What each side sees about it. Only the newest: a day can be asked for again.
create function private.cancel_view(x public.shifts) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('reason', c.reason, 'short', c.short, 'pay', c.pay, 'cents', (select d.cents from public.day_pay d where d.shift_id = x.id and d.sub_id = x.sub_id and d.why = 'short_notice'),
    'can_add', c.short and c.made_at > private.clock() - interval '7 days')
  from public.school_cancels c where c.shift_id = x.id and c.sub_id = x.sub_id and x.status = 'cancelled' order by c.made_at desc limit 1;
$$;

-- The school is closed ----------------------------------------------------------------------------------

create function private.is_closed(school uuid, day date) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.school_closures c where c.school_id = school and c.day = is_closed.day and c.undone_at is null);
$$;

create function private.say_closed(school uuid, days date[]) returns void
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if exists (select 1 from unnest(days) as d where private.is_closed(school, d)) then
    raise exception 'The school is closed that day.' using errcode = 'P0001', hint = 'school_closed';
  end if;
end;
$$;

-- Everything that is asked or booked on these days is off. Someone who is there already stays: the school talks to
-- them first. Doing it twice changes nothing.
create function private.close_days(days date[], pay text) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := private.need_school();
  today date := (private.clock() at time zone private.zone_of_school(school))::date;
  dates date[] := array(select distinct d from unnest(days) as d where d is not null order by d);
  clock timestamptz := private.clock();
  cover uuid;
  x public.shifts;
  told integer := 0;
  stayed integer := 0;
begin
  -- Nobody is asked for these days in the same moment.
  perform 1 from public.schools h where h.id = school for no key update;
  if cardinality(dates) = 0 or cardinality(dates) > 30 then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  if dates[1] < today or dates[cardinality(dates)] > today + 120 or exists (select 1 from unnest(dates) as d where extract(isodow from d) > 5) then
    raise exception 'That day can not be closed.' using errcode = 'P0001', hint = 'day_closed';
  end if;
  insert into public.school_closures (school_id, day, made_by, made_at) select school, d, (select auth.uid()), clock from unnest(dates) as d on conflict do nothing;
  for cover in
    select distinct s.cover_id from public.shifts s where s.school_id = school and s.day = any (dates) and s.status <> 'cancelled' and s.ends_at > clock order by 1
  loop
    perform 1 from public.covers c where c.id = cover for no key update;
    for x in select s.* from public.shifts s where s.cover_id = cover and s.day = any (dates) and s.status <> 'cancelled' and s.ends_at > clock order by s.starts_at loop
      if x.status = 'booked' and exists (select 1 from public.shift_times t where t.shift_id = x.id and (t.in_at is not null or t.state <> 'open')) then
        if exists (select 1 from public.shift_times t where t.shift_id = x.id and t.in_at is not null and t.out_at is null) then stayed := stayed + 1; end if;
        continue;
      end if;
      if x.status = 'booked' then
        if private.is_short(x.starts_at) then perform private.need_pay_choice(pay); end if;
        told := told + 1;
      end if;
      perform private.call_off(x, 'closed', pay);
    end loop;
    perform private.move_on(cover);
  end loop;
  return jsonb_build_object('told', told, 'stayed', stayed);
end;
$$;

-- Open again. The subs do not come back by themselves.
create function private.open_days(days date[]) returns void
language sql security definer set search_path = '' as $$
  update public.school_closures c set undone_at = private.clock(), undone_by = (select auth.uid())
  where c.school_id = private.need_school() and c.day = any (days) and c.undone_at is null;
$$;

create function private.ping_closed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'days', 'person:' || private.owner_of(new.school_id), true);
  return null;
exception when others then
  -- The app also looks again whenever it is opened.
  raise warning 'Could not ping about a closed day: %', sqlerrm;
  return null;
end;
$$;
create trigger ping_closed after insert or update on public.school_closures for each row execute function private.ping_closed();

-- As before, and never for a day the school is closed.
create or replace function private.ask_bench(request uuid, teachers uuid[], days date[], part text) returns void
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

  perform private.say_closed(school, dates);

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
  perform private.say_closed(current.school_id, array[current.day]);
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

-- Leaving in the middle of a day ---------------------------------------------------------------------------

create function private.leaving_words(how text, leave_by timestamptz, who text, zone text) returns text
language sql stable set search_path = '' as $$
  select case
    when how = 'until' then format('%s stays until someone takes over.', who)
    when how = 'now' or leave_by <= private.clock() then format('%s has to go now.', who)
    else format('%s can stay until %s.', who, private.time_words(leave_by, zone))
  end || ' Someone has to be with the kids.';
$$;

-- `at` is when they tapped, for someone without a connection. Saying it twice changes nothing, and they can change
-- how long they have.
create function private.leave_early(shift uuid, how text, at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_mine(shift);
  t public.shift_times;
  before public.shift_leaves;
  said timestamptz := least(coalesce(at, private.clock()), private.clock());
  leave_by timestamptz;
begin
  if how is null or how not in ('until', 'half_hour', 'ten', 'now') then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  select * into t from public.shift_times w where w.shift_id = shift;
  if t.in_at is null then
    raise exception 'Clock in first.' using errcode = 'P0001', hint = 'not_in';
  end if;
  -- It got here after they left, or after the day.
  if t.out_at is not null or t.state <> 'open' or private.clock() >= current.ends_at then return; end if;
  said := greatest(said, t.in_at);
  leave_by := least(current.ends_at, case how when 'half_hour' then said + interval '30 minutes' when 'ten' then said + interval '10 minutes' when 'now' then said end);
  if how = 'until' then leave_by := null; end if;
  select * into before from public.shift_leaves l where l.shift_id = shift;
  if before.taken_at is not null or (before.shift_id is not null and before.back_at is null and before.how = how) then return; end if;
  -- An older tap that arrives late never takes back a newer "I can stay".
  if before.back_at >= said then return; end if;
  insert into public.shift_leaves (shift_id, school_id, sub_id, how, said_at, leave_by) values (shift, current.school_id, current.sub_id, how, said, leave_by)
  on conflict on constraint shift_leaves_pkey do update set how = excluded.how, said_at = excluded.said_at, leave_by = excluded.leave_by, back_at = null, told_again_at = null;
  perform private.alert(h.owner_id, 'leaving', format('%s has to leave early', private.name_of_sub(current.sub_id)),
    private.leaving_words(how, leave_by, private.name_of_sub(current.sub_id), private.zone_of(h.zip)), '/day/' || shift, true, current.ends_at)
  from public.schools h where h.id = current.school_id;
end;
$$;

-- "I can stay." Not when someone is with the kids already, or said yes to the rest of the day.
create function private.stay_after_all(shift uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_mine(shift);
  leave public.shift_leaves;
  rest public.shifts;
begin
  select * into leave from public.shift_leaves l where l.shift_id = shift for update;
  if leave.shift_id is null or leave.back_at is not null then return; end if;
  if leave.taken_at is not null or exists (select 1 from public.shift_times t where t.shift_id = shift and t.out_at is not null) then
    raise exception 'Someone is with the kids already.' using errcode = 'P0001', hint = 'taken_over';
  end if;
  perform 1 from public.covers c join public.shifts r on r.cover_id = c.id where r.rest_of = shift and r.status <> 'cancelled' for no key update of c;
  select * into rest from public.shifts r where r.rest_of = shift and r.status <> 'cancelled';
  if rest.status = 'booked' then
    raise exception 'Someone said yes to the rest of the day.' using errcode = 'P0001', hint = 'rest_taken';
  end if;
  if rest.id is not null then
    update public.shifts r set status = 'cancelled', cancelled_at = private.clock(), cancelled_by = 'sub' where r.id = rest.id;
    perform private.move_on(rest.cover_id);
  end if;
  update public.shifts x set left_at = null where x.id = shift;
  update public.shift_leaves l set back_at = private.clock() where l.shift_id = shift;
  perform private.alert(h.owner_id, 'leaving', format('%s can stay', private.name_of_sub(current.sub_id)), 'You do not need anyone else for this day.', '/day/' || shift, true, current.ends_at)
  from public.schools h where h.id = current.school_id;
end;
$$;

-- Someone is with the kids, so the sub can go.
create function private.kids_are_safe(shift uuid, who uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  leave public.shift_leaves;
begin
  update public.shift_leaves l set taken_at = private.clock(), taken_by = who where l.shift_id = shift and l.back_at is null and l.taken_at is null returning l.* into leave;
  if leave.shift_id is null then return; end if;
  perform private.alert(s.user_id, 'leaving', 'You can go now', 'Someone is with the kids. Clock out when you leave.', '/day/' || shift, true, x.ends_at)
  from public.shifts x join public.subs s on s.id = x.sub_id join public.shift_times t on t.shift_id = x.id where x.id = shift and t.out_at is null;
end;
$$;

create function private.take_over(shift uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_shift(shift);
begin
  perform private.kids_are_safe(current.id, (select auth.uid()));
end;
$$;

-- The school asks its bench for what is left of the day.
create function private.ask_rest(shift uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_shift(shift);
  made uuid;
begin
  perform private.need_school();
  if current.status <> 'booked' or not exists (
    select 1 from public.shift_times t left join public.shift_leaves l on l.shift_id = t.shift_id
    where t.shift_id = shift and t.in_at is not null and t.state <> 'missed' and (t.out_at is not null or (l.shift_id is not null and l.back_at is null))
  ) then
    raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
  end if;
  perform private.say_closed(current.school_id, array[current.day]);
  made := private.cover_rest(current);
  if made is null then
    raise exception 'The day is almost over.' using errcode = 'P0001', hint = 'too_little_left';
  end if;
  return made;
end;
$$;

-- The next sub is there, or this one left before anyone said that someone is with the kids.
create function private.leave_moves() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  x public.shifts;
begin
  select * into x from public.shifts s where s.id = new.shift_id;
  if new.in_at is not null and old.in_at is null and x.rest_of is not null then perform private.kids_are_safe(x.rest_of, null); end if;
  if new.out_at is not null and old.out_at is null and private.clock() < x.ends_at then
    perform private.alert(h.owner_id, 'leaving', format('%s has left', private.name_of_sub(x.sub_id)), 'Is someone with the kids? Please tell us.', '/day/' || x.id, true, x.ends_at)
    from public.shift_leaves l join public.schools h on h.id = l.school_id where l.shift_id = x.id and l.back_at is null and l.taken_at is null;
  end if;
  return null;
exception when others then
  -- Clocking in and out always works.
  raise warning 'Could not follow someone who leaves: %', sqlerrm;
  perform private.report_error('functions', 'following a sub who leaves early', sqlerrm, sqlstate, null, null, null, false);
  return null;
end;
$$;
create trigger leave_moves after update of in_at, out_at on public.shift_times for each row execute function private.leave_moves();
create trigger ping_leave after insert or update on public.shift_leaves for each row execute function private.ping_times();

create or replace function private.times_view(x public.shifts) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'due_at', private.due_at(x, t), 'sure_at', t.sure_at, 'on_way', t.on_way, 'on_way_at', t.on_way_at,
    'in_at', t.in_at, 'in_by', t.in_by, 'out_at', t.out_at, 'fixed', t.fixed, 'went', t.went, 'note', t.note, 'told_late_at', t.told_late_at,
    'state', t.state, 'said_in', t.said_in, 'said_out', t.said_out, 'said_words', t.said_words, 'said_at', t.said_at,
    'sub_words', t.sub_words, 'sub_said_at', t.sub_said_at, 'final_in', t.final_in, 'final_out', t.final_out, 'agreed_by', t.agreed_by,
    'leaving', (select jsonb_build_object('how', l.how, 'said_at', l.said_at, 'leave_by', l.leave_by, 'taken_at', l.taken_at) from public.shift_leaves l where l.shift_id = x.id and l.sub_id = x.sub_id and l.back_at is null)
  )
  from public.shift_times t where t.shift_id = x.id and x.status = 'booked';
$$;

-- A check that does not reach a booked day -----------------------------------------------------------------

-- A sub only says yes to days their check covers. This is for a date that was corrected later.
create function private.check_misses(x public.shifts) returns boolean
language sql stable security definer set search_path = '' as $$
  select x.status = 'booked' and x.starts_at > private.clock() and exists (select 1 from public.matches m where m.id = x.match_id and x.day >= m.check_finished_on + interval '1 year');
$$;

-- The school has until the end of the second day before it. At 8 the next morning we ask someone else.
create function private.check_deadline(day date, zone text) returns timestamptz
language sql stable set search_path = '' as $$ select (day - 1 + time '08:00') at time zone zone; $$;

create function private.check_view(x public.shifts, zone text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('runs_out', (m.check_finished_on + interval '1 year')::date, 'renew_by', x.day - 2, 'late', private.clock() >= private.check_deadline(x.day, zone))
  from public.matches m where m.id = x.match_id and private.check_misses(x);
$$;

create function private.tend_check(shift uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  x public.shifts;
  zone text;
  deadline timestamptz;
begin
  perform 1 from public.covers c join public.shifts s on s.cover_id = c.id where s.id = shift for no key update of c;
  select * into x from public.shifts s where s.id = shift;
  if x.id is null or not private.check_misses(x) or exists (select 1 from public.shift_times t where t.shift_id = shift and t.in_at is not null) then return; end if;
  zone := private.zone_of_school(x.school_id);
  deadline := private.check_deadline(x.day, zone);
  if private.clock() < deadline then
    if x.check_told_at is null and private.clock() >= deadline - interval '5 days' and extract(hour from private.clock() at time zone zone) between 8 and 19 then
      update public.shifts s set check_told_at = private.clock() where s.id = shift;
      perform private.alert(h.owner_id, 'check_due', format('%s needs a new check', private.name_of_sub(x.sub_id)), format('Renew it by %s to keep %s.', private.day_name(x.day - 2), private.day_name(x.day)), '/bench/' || x.match_id || '/check', false, deadline)
      from public.schools h where h.id = x.school_id;
    end if;
    return;
  end if;
  update public.shifts s set check_sub = x.sub_id, check_lost_at = private.clock(), check_told_at = null where s.id = shift;
  -- It never counts against them, and they can be asked again once the school has a new check.
  delete from public.ask_days d using public.asks a where d.shift_id = shift and a.id = d.ask_id and a.sub_id = x.sub_id;
  perform private.alert(s.user_id, 'cancelled', format('Your shift %s is off', private.day_words(x.day, zone)), h.name || ' needs a new check first. This never counts against you.', '/chat/' || x.match_id, true, x.ends_at)
  from public.subs s, public.schools h where s.id = x.sub_id and h.id = x.school_id;
  perform private.reopen(x, private.name_of_sub(x.sub_id));
  perform private.move_on(x.cover_id);
exception when others then
  raise warning 'Could not look at the check for day %: %', shift, sqlerrm;
  perform private.report_error('functions', 'looking at a check for a booked day', sqlerrm, sqlstate, null, null, null, false);
end;
$$;

-- As before, and who lost a day because of a check.
create or replace function private.lost_view(x public.shifts) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', private.name_of_sub(l.sub_id),
    'match_id', (select m.id from public.matches m where m.school_id = x.school_id and m.sub_id = l.sub_id order by m.invited_at desc limit 1), 'how', l.how, 'at', l.at, 'paused', l.paused, 'back', l.back)
  from (
    select p.sub_id, d.how, d.at, p.ended_at is null as paused, p.ended_as is not distinct from 'back' and (d.how = 'off' or x.left_at is null) as back
    from public.pause_days d join public.team_pauses p on p.id = d.pause_id
    where d.shift_id = x.id and p.sub_id is not null and (d.how = 'stop' or x.sub_id is distinct from p.sub_id)
    union all select x.check_sub, 'check', x.check_lost_at, false, false where x.check_sub is not null and x.sub_id is distinct from x.check_sub
  ) as l
  order by l.at desc limit 1;
$$;

-- What each side sees -----------------------------------------------------------------------------------

-- As before, with why a day is off and what that pays, a check that falls short, and the days the school is closed.
-- A day with short notice stays a week, so the pay can still be added.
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
      'lost', private.lost_view(x), 'off_by_team', x.status = 'cancelled' and x.cancelled_by = 'team', 'cancel', private.cancel_view(x), 'check', private.check_view(x, private.zone_of(h.zip)), 'left_at', x.left_at, 'rest_of', x.rest_of, 'rest', (select r.id from public.shifts r where r.rest_of = x.id and r.status <> 'cancelled'),
      'again', x.status = 'booked' and (x.rest_of is not null or exists (select 1 from public.pause_days d where d.shift_id = x.id and d.how = 'off')
        or (x.check_sub is not null and x.check_sub is distinct from x.sub_id)
        or exists (select 1 from public.shift_marks k where k.shift_id = x.id and k.sub_id <> x.sub_id)),
      'marks', coalesce((select jsonb_agg(private.mark_view(m) order by m.made_at desc) from public.shift_marks m where m.shift_id = x.id), '[]')
    ) order by x.starts_at, t.name, x.id)
    from public.shifts x
    join public.covers c on c.id = x.cover_id
    join public.teachers t on t.id = x.teacher_id
    left join public.subs s on s.id = x.sub_id
    left join public.profiles p on p.id = s.user_id
    where x.school_id = h.id and x.day >= (private.clock() at time zone private.zone_of(h.zip))::date - 8
      and (x.status <> 'cancelled' or x.cancelled_at > private.clock() - interval '1 day' or (private.cancel_view(x) ->> 'can_add')::boolean or (x.cancelled_by = 'team' and x.ends_at > private.clock()))
      and not (x.status = 'cancelled' and x.cancelled_by in ('team', 'sub') and x.rest_of is not null)
  ), '[]'),
  'closed', coalesce((select jsonb_agg(c.day order by c.day) from public.school_closures c
    where c.school_id = h.id and c.undone_at is null and c.day >= (private.clock() at time zone private.zone_of(h.zip))::date), '[]'))
  from public.schools h where h.id = private.pay_school();
$$;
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
        'cancel', private.cancel_view(x),
        'stop', exists (select 1 from public.pause_days d join public.team_pauses p on p.id = d.pause_id where d.shift_id = x.id and d.how = 'stop' and (p.ended_as is distinct from 'back' or x.left_at is not null)),
        'school_paused', x.status = 'cancelled' and exists (select 1 from public.pause_days d join public.team_pauses p on p.id = d.pause_id where d.shift_id = x.id and p.school_id = x.school_id and p.ended_at is null)
      ) order by x.starts_at)
      from public.shifts x join public.schools h on h.id = x.school_id left join public.teacher_plans p on p.teacher_id = x.teacher_id
      where x.sub_id = s.id and x.status in ('booked', 'cancelled') and x.day >= private.today() - 8
        and (x.status = 'booked' or x.cancelled_at > private.clock() - interval '3 days' or (private.cancel_view(x) ->> 'can_add')::boolean)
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
-- As before, and when someone else took the day. Never who.
create or replace function private.ask_view(a public.asks) returns jsonb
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
    'covered_at', case when a.status <> 'yes' then max(x.booked_at) filter (where x.status = 'booked' and x.sub_id is distinct from a.sub_id) end,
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

-- Pay, with short notice in it -----------------------------------------------------------------------------

create or replace function private.hours_to_pay() returns trigger
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  before public.day_pay;
  total integer;
begin
  if new.state <> 'agreed' then
    if tg_op = 'UPDATE' and old.state = 'agreed' then
      update public.day_pay d set checking_since = private.clock() where d.shift_id = new.shift_id and d.why = 'worked';
    end if;
    return null;
  end if;
  select * into before from public.day_pay d where d.shift_id = new.shift_id and d.why = 'worked' for update;
  if before.id is not null then
    total := private.pay_cents(before.hourly_rate, new.final_in, new.final_out);
    update public.day_pay d
    set came_in = new.final_in, went_out = new.final_out, cents = total, checking_since = null,
      -- More than before is a new thing to pay, with its own reminders.
      owed_at = case when total > before.cents then private.clock() else d.owed_at end,
      reminders = case when total > before.cents then 0 else d.reminders end
    where d.id = before.id;
    return null;
  end if;
  insert into public.day_pay (shift_id, school_id, sub_id, school_name, sub_name, zone, day, came_in, went_out, hourly_rate, cents, owed_at)
  select x.id, h.id, s.id, coalesce(h.name, 'A school'), coalesce(p.full_name, 'A sub'), private.zone_of(h.zip), x.day, new.final_in, new.final_out,
    x.hourly_rate, private.pay_cents(x.hourly_rate, new.final_in, new.final_out), coalesce(new.agreed_at, private.clock())
  from public.shifts x join public.schools h on h.id = x.school_id join public.subs s on s.id = new.sub_id join public.profiles p on p.id = s.user_id
  where x.id = new.shift_id and x.hourly_rate is not null;
  return null;
end;
$$;
-- As before. When the same sub is booked again after all, nobody pays for short notice too.
create or replace function private.start_times() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.status = 'booked' and new.status = 'booked' and old.sub_id is not distinct from new.sub_id then return null; end if;
  delete from public.shift_times t where t.shift_id = new.id;
  if new.status = 'booked' and new.sub_id is not null then
    delete from public.day_pay d where d.shift_id = new.id and d.sub_id = new.sub_id and d.why = 'short_notice'
      and not exists (select 1 from public.day_payments p where p.pay_id = d.id and p.status <> 'undone') and not exists (select 1 from public.pay_problems p where p.pay_id = d.id);
    insert into public.shift_times (shift_id, school_id, sub_id) values (new.id, new.school_id, new.sub_id);
  end if;
  return null;
end;
$$;
create or replace function private.my_pay(year integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := private.pay_school();
  me uuid := case when private.pay_school() is null then private.pay_sub() end;
  zone text := coalesce(private.zone_of_school(school), (select private.zone_of(s.zip) from public.subs s where s.id = me), 'America/Chicago');
  today date := (private.clock() at time zone zone)::date;
  wanted integer := coalesce(year, extract(year from (private.clock() at time zone zone))::integer);
begin
  return jsonb_build_object(
    'now', private.clock(), 'today', today, 'year', wanted,
    'days', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'why', d.why, 'shift_id', d.shift_id,
        -- Someone else can have this day by now.
        'match_id', case when x.sub_id = d.sub_id then x.match_id else (select m.id from public.matches m where m.school_id = d.school_id and m.sub_id = d.sub_id order by m.invited_at desc limit 1) end,
        'name', case when school is not null then d.sub_name else d.school_name end,
        'gone', case when school is not null then d.sub_id is null else d.school_id is null end,
        'who', coalesce(case when school is not null then d.sub_id else d.school_id end, d.id),
        'day', d.day, 'came_in', d.came_in, 'went_out', d.went_out, 'starts_at', x.starts_at, 'ends_at', x.ends_at,
        'offset', private.offset_of(d.came_in, d.zone), 'rate', d.hourly_rate, 'cents', d.cents, 'paid_cents', private.paid_cents(d.id),
        'owed_at', d.owed_at, 'checking', d.checking_since is not null, 'can_say_not_paid', private.can_say_not_paid(d),
        'payments', coalesce((
          select jsonb_agg(jsonb_build_object('id', p.id, 'batch', p.batch, 'cents', p.cents, 'said_cents', p.said_cents, 'how', p.how, 'paid_on', p.paid_on,
            'marked_at', p.marked_at, 'status', p.status, 'answered_at', p.answered_at, 'close_at', p.close_at,
            -- "Wait a few days."
            'wait_until', case when p.ask_at > p.marked_at + interval '2 days' then p.ask_at end) order by p.marked_at desc, p.id)
          from public.day_payments p where p.pay_id = d.id and p.status <> 'undone'
        ), '[]'),
        'problem', (select private.problem_view(p) from public.pay_problems p where p.pay_id = d.id order by p.ended_at is null desc, p.made_at desc limit 1)
      ) order by d.day desc, d.id)
      from public.day_pay d left join public.shifts x on x.id = d.shift_id
      where (d.school_id = school or d.sub_id = me)
        and (d.checking_since is not null or d.cents > private.paid_cents(d.id) or private.has_problem(d.id)
          or exists (select 1 from public.day_payments p where p.pay_id = d.id and (p.status = 'marked' or (p.status in ('got', 'closed') and extract(year from p.paid_on) = wanted))))
    ), '[]'),
    -- Worked, but the hours are not agreed yet.
    'waiting', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'day', x.day, 'name', case when school is not null then p.full_name else h.name end, 'state', t.state,
        'match_id', x.match_id, 'can_open', x.day >= today - 8) order by x.day desc)
      from public.shifts x join public.shift_times t on t.shift_id = x.id join public.schools h on h.id = x.school_id
      join public.subs s on s.id = x.sub_id join public.profiles p on p.id = s.user_id
      where (x.school_id = school or x.sub_id = me) and x.status = 'booked' and (x.ends_at <= private.clock() or t.out_at is not null)
        and t.state in ('open', 'changed', 'answered', 'disputed', 'unknown') and (x.day >= today - 30 or t.state = 'disputed')
        and not exists (select 1 from public.day_pay d where d.shift_id = x.id and d.why = 'worked')
    ), '[]')
  );
end;
$$;
-- As before. Short notice can be paid before the day.
create or replace function private.mark_paid(batch uuid, days uuid[], how text, paid_on date, total integer) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := private.pay_school();
  ids uuid[] := array(select distinct d from unnest(days) as d where d is not null);
  found integer;
  sum_owed integer;
  last_day date;
  today date;
begin
  if school is null then
    raise exception 'Only a school can do that.' using errcode = '42501';
  end if;
  if batch is null or paid_on is null or total is null or cardinality(ids) not between 1 and 200 or how is null or how not in ('cash', 'check', 'app', 'payroll') then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  perform 1 from public.day_pay d where d.id = any (ids) and d.school_id = school order by d.id for update;
  -- They tapped twice, or the first answer got lost on the way.
  if exists (select 1 from public.day_payments p join public.day_pay d on d.id = p.pay_id where p.batch = batch and d.school_id = school) then return; end if;

  select count(*), sum(d.cents - private.paid_cents(d.id)), max(case when d.why = 'worked' then d.day else least(d.day, (d.owed_at at time zone d.zone)::date) end), max((private.clock() at time zone d.zone)::date)
  into found, sum_owed, last_day, today
  from public.day_pay d
  where d.id = any (ids) and d.school_id = school and d.checking_since is null and d.cents > private.paid_cents(d.id);
  if found <> cardinality(ids) or sum_owed <> total then
    raise exception 'This changed in the meantime.' using errcode = 'P0001', hint = 'pay_changed';
  end if;
  if paid_on > today or paid_on < last_day then
    raise exception 'That date does not fit.' using errcode = 'P0001', hint = 'date_odd';
  end if;

  insert into public.day_payments (pay_id, batch, cents, said_cents, how, paid_on, marked_at, status, ask_at, close_at)
  select d.id, batch, d.cents - private.paid_cents(d.id), d.cents - private.paid_cents(d.id), how, paid_on, private.clock(),
    case when d.sub_id is null then 'closed' else 'marked' end, private.clock() + interval '2 days', private.clock() + interval '7 days'
  from public.day_pay d where d.id = any (ids);
end;
$$;
-- As before. There are no hours to disagree about when nobody worked.
create or replace function private.tell_pay_problem(pay uuid, kind text, words text, got_cents integer, real_in timestamptz, real_out timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  me uuid := private.pay_sub();
  d public.day_pay;
  told public.pay_problems;
  last public.day_payments;
  x public.shifts;
  said text := nullif(btrim(words), '');
  came timestamptz := private.to_minute(real_in);
  gone timestamptz := private.to_minute(real_out);
begin
  select * into d from public.day_pay w where w.id = pay and w.sub_id = me for update;
  if d.id is null then
    raise exception 'There is no such payment.' using errcode = 'P0001', hint = 'pay_gone';
  end if;
  select * into told from public.pay_problems w where w.pay_id = d.id and w.ended_at is null;
  if told.id is not null then
    -- They tapped twice.
    if told.kind = kind then return; end if;
    raise exception 'You already told them.' using errcode = 'P0001', hint = 'already_told';
  end if;
  if kind is null or kind not in ('hours', 'amount', 'not_paid', 'other') then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  -- What they talk about: the last one the school marked.
  select * into last from public.day_payments w where w.pay_id = d.id and w.status in ('marked', 'closed') order by w.marked_at desc limit 1;

  if kind = 'hours' then
    select * into x from public.shifts w where w.id = d.shift_id;
    if x.id is null or d.checking_since is not null or d.why <> 'worked' then
      raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
    end if;
    perform private.check_hours(x, came, gone);
    if (came, gone) is not distinct from (d.came_in, d.went_out) then
      raise exception 'Those are the same hours.' using errcode = 'P0001', hint = 'same_hours';
    end if;
  elsif kind = 'amount' and last.id is not null then
    if got_cents is null or got_cents <= 0 or got_cents >= last.cents then
      raise exception 'That amount does not fit.' using errcode = 'P0001', hint = 'amount_odd';
    end if;
    update public.day_payments w set status = 'got', cents = got_cents, answered_at = private.clock() where w.id = last.id;
  elsif kind = 'not_paid' then
    if not private.can_say_not_paid(d) then
      raise exception 'Give the school a little time.' using errcode = 'P0001', hint = 'pay_too_soon';
    end if;
    update public.day_payments w set status = 'missing', answered_at = private.clock() where w.id = last.id;
  elsif said is null then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;

  insert into public.pay_problems (pay_id, payment_id, kind, words, got_cents, real_in, real_out, made_at)
  values (d.id, last.id, kind, said, case when kind = 'amount' and last.id is not null then got_cents end,
    case when kind = 'hours' then came end, case when kind = 'hours' then gone end, private.clock());
  perform private.alert(h.owner_id, 'pay_problem', format('%s has a question about pay', coalesce(nullif(private.first_name(d.sub_name), ''), 'Your sub')), format('It is about %s.', private.pay_days_words(array[d.day])), '/pay/problem/' || d.id, false, private.clock() + interval '3 days')
  from public.schools h where h.id = d.school_id;
end;
$$;
create or replace function private.settle_pay_problem(problem uuid, answer text, came_in timestamptz, went_out timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  p public.pay_problems;
  d public.day_pay;
  x public.shifts;
  rest integer;
  first timestamptz := private.to_minute(came_in);
  last timestamptz := private.to_minute(went_out);
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  if answer is null or answer not in ('paid', 'owed', 'hours', 'close') then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  select * into p from public.pay_problems w where w.id = problem;
  select * into d from public.day_pay w where w.id = p.pay_id;
  if answer = 'hours' then
    perform 1 from public.covers c join public.shifts w on w.cover_id = c.id where w.id = d.shift_id for no key update of c;
  end if;
  select * into d from public.day_pay w where w.id = p.pay_id for update;
  select * into p from public.pay_problems w where w.id = problem;
  if p.id is null or p.ended_at is not null then return; end if;

  if answer = 'hours' then
    select * into x from public.shifts w where w.id = d.shift_id and w.status = 'booked' and d.why = 'worked';
    if x.id is null then
      raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
    end if;
    perform private.check_hours(x, first, last);
    perform private.agree(x.id, first, last, 'team');
  elsif answer = 'paid' then
    update public.day_payments w set status = 'closed', cents = w.said_cents
    where w.id = p.payment_id and (w.status = 'missing' or w.cents < w.said_cents)
      and private.paid_cents(d.id) - (case when w.status = 'missing' then 0 else w.cents end) + w.said_cents <= d.cents;
    update public.day_payments w set status = 'closed' where w.pay_id = d.id and w.status = 'marked';
    rest := d.cents - private.paid_cents(d.id);
    if rest > 0 then
      insert into public.day_payments (pay_id, batch, cents, said_cents, paid_on, marked_at, status, close_at)
      values (d.id, gen_random_uuid(), rest, rest, (private.clock() at time zone d.zone)::date, private.clock(), 'closed', private.clock());
    end if;
  elsif answer = 'owed' then
    update public.day_payments w set status = 'missing', answered_at = private.clock() where w.pay_id = d.id and (w.status = 'marked' or (w.id = p.payment_id and w.status = 'closed'));
    update public.day_pay w set owed_at = private.clock(), reminders = 0 where w.id = d.id;
  end if;
  perform private.end_problem(d.id, 'team', answer);
  perform private.alert(person.id, 'pay_settled', 'We looked at your pay', format('See what we decided about %s.', private.pay_days_words(array[d.day])), '/pay/problem/' || d.id, false, private.clock() + interval '3 days')
  from (
    select h.owner_id as id from public.schools h where h.id = d.school_id
    union all select s.user_id from public.subs s where s.id = d.sub_id
  ) as person;
end;
$$;
create or replace function private.open_pay_problem(problem uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  return (
    select private.problem_view(p) || jsonb_build_object(
      'day', d.day, 'zone', d.zone, 'came_in', d.came_in, 'went_out', d.went_out, 'rate', d.hourly_rate, 'cents', d.cents, 'paid_cents', private.paid_cents(d.id),
      'why', d.why, 'has_day', d.shift_id is not null and d.why = 'worked', 'checking', d.checking_since is not null,
      'payments', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'cents', w.cents, 'said_cents', w.said_cents, 'how', w.how, 'paid_on', w.paid_on, 'marked_at', w.marked_at, 'status', w.status) order by w.marked_at)
        from public.day_payments w where w.pay_id = d.id), '[]'),
      'school', jsonb_build_object('id', h.id, 'name', d.school_name, 'person', owner.full_name, 'phone', owner.phone),
      'sub', jsonb_build_object('id', s.id, 'name', d.sub_name, 'phone', person.phone)
    )
    from public.pay_problems p join public.day_pay d on d.id = p.pay_id
    left join public.schools h on h.id = d.school_id left join public.profiles owner on owner.id = h.owner_id
    left join public.subs s on s.id = d.sub_id left join public.profiles person on person.id = s.user_id
    where p.id = problem
  );
end;
$$;

-- Once a minute ------------------------------------------------------------------------------------------

-- As before, and for someone who leaves early: the school is reminded once, they are asked to clock out as soon as
-- they can go, and without a clock out their hours end when they said they would.
create or replace function private.tend_shift(shift uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  x public.shifts;
  t public.shift_times;
  leave public.shift_leaves;
  h public.schools;
  sub_user uuid;
  who text;
  zone text;
  clock timestamptz := private.clock();
  eve timestamptz;
  due timestamptz;
  after timestamptz;
begin
  perform 1 from public.covers c join public.shifts s on s.cover_id = c.id where s.id = shift for no key update of c;
  select * into x from public.shifts s where s.id = shift and s.status = 'booked';
  select * into t from public.shift_times s where s.shift_id = shift;
  if x.id is null or t.shift_id is null then return; end if;
  select * into h from public.schools s where s.id = x.school_id;
  select s.user_id into sub_user from public.subs s where s.id = x.sub_id;
  who := private.name_of_sub(x.sub_id);
  zone := private.zone_of(h.zip);
  due := private.due_at(x, t);
  select * into leave from public.shift_leaves l where l.shift_id = shift and l.sub_id = x.sub_id and l.back_at is null;

  if leave.shift_id is not null and leave.taken_at is null and leave.told_again_at is null and t.out_at is null and clock < x.ends_at
    and clock >= (case leave.how when 'until' then leave.said_at + interval '10 minutes' when 'half_hour' then leave.leave_by - interval '10 minutes' else leave.said_at + interval '4 minutes' end)
  then
    update public.shift_leaves l set told_again_at = clock where l.shift_id = shift;
    perform private.alert(h.owner_id, 'leaving', 'Is someone with the kids?', format('%s has to leave. Tell us when someone is there.', who), '/day/' || shift, true, x.ends_at);
  end if;

  -- 6:00 the evening before.
  eve := (x.day - 1 + time '18:00') at time zone zone;
  if t.told_eve_at is null and t.sure_at is null and clock >= eve and clock < eve + interval '3 hours' and x.booked_at < eve then
    update public.shift_times s set told_eve_at = clock where s.shift_id = shift;
    perform private.alert(sub_user, 'eve', 'See you tomorrow?', format('%s, %s to %s. Tap to say yes.', h.name, private.time_words(x.starts_at, zone), private.time_words(x.ends_at, zone)), '/day/' || shift, false, x.starts_at);
  end if;

  if t.in_at is null and t.state = 'open' and clock < x.ends_at then
    if t.told_way_at is null and t.on_way is null and clock >= x.starts_at - interval '20 minutes' and clock < x.starts_at and x.booked_at < x.starts_at - interval '30 minutes' then
      update public.shift_times s set told_way_at = clock where s.shift_id = shift;
      perform private.alert(sub_user, 'way', 'On your way?', format('%s expects you at %s.', h.name, private.time_words(x.starts_at, zone)), '/day/' || shift || '/late', true, x.starts_at + interval '10 minutes');
    end if;
    if t.told_late_at is null and clock >= due + interval '5 minutes' then
      update public.shift_times s set told_late_at = clock where s.shift_id = shift;
      perform private.alert(sub_user, 'clock_in', 'Are you there?', format('Clock in so %s knows.', h.name), '/day/' || shift, true, x.ends_at);
    end if;
    if t.told_school_at is null and clock >= due + interval '10 minutes' then
      update public.shift_times s set told_school_at = clock where s.shift_id = shift;
      perform private.alert(h.owner_id, 'not_here', who || ' is not here yet', format('Due at %s. No clock in so far.', private.time_words(due, zone)), '/day/' || shift, true, x.ends_at);
    end if;
  end if;

  if t.told_out_at is null and t.in_at is not null and t.out_at is null and t.state = 'open' and clock >= least(x.ends_at, leave.taken_at) + interval '10 minutes' and clock < x.ends_at + interval '4 hours' then
    update public.shift_times s set told_out_at = clock where s.shift_id = shift;
    perform private.alert(sub_user, 'clock_out', 'Did you clock out?', 'It takes a moment.', '/day/' || shift || '/clock-out', true, x.ends_at + interval '4 hours');
  end if;

  -- 5:30, or half an hour after a day that ends later. Never again after that.
  after := greatest((x.day + time '17:30') at time zone zone, x.ends_at + interval '30 minutes');
  if t.told_review_at is null and t.state <> 'missed' and clock >= after and clock < after + interval '3 hours'
    and not exists (select 1 from public.shift_reviews r where r.shift_id = shift and r.side = 'school')
  then
    update public.shift_times s set told_review_at = clock where s.shift_id = shift;
    perform private.alert(h.owner_id, 'review', format('How was %s today?', who), 'Two quick questions.', case when t.state = 'open' then '/day/' || shift || '/hours' else '/day/' || shift || '/review' end, false, private.review_by(x));
  end if;

  -- Two days without an answer.
  if t.state = 'open' and clock >= x.ends_at + interval '2 days' then
    if t.in_at is null then
      update public.shift_times s set state = 'unknown' where s.shift_id = shift;
    else
      perform private.agree(shift, t.in_at, coalesce(t.out_at, greatest(private.to_minute(least(x.ends_at, leave.taken_at, leave.leave_by)), t.in_at + interval '1 minute')), 'time');
    end if;
  elsif t.state = 'changed' and clock >= t.said_at + interval '2 days' then
    perform private.agree(shift, t.said_in, t.said_out, 'time');
  elsif t.state = 'answered' and clock >= t.sub_said_at + interval '2 days' then
    update public.shift_times s set state = 'disputed' where s.shift_id = shift;
  end if;
exception when others then
  raise warning 'Could not look after day %: %', shift, sqlerrm;
  perform private.report_error('functions', 'looking after a booked day', sqlerrm, sqlstate, null, null, null, false);
end;
$$;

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
  for one in select x.id from public.shifts x where x.status = 'booked' and x.starts_at > private.clock() and private.check_misses(x) loop
    perform private.tend_check(one);
    commit;
  end loop;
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

-- For our team --------------------------------------------------------------------------------------------

-- As before, and how often a school called off a booked day in the last 24 hours before it. A closed day is counted
-- by itself. Subs do not see this.
create or replace function private.record_of(school uuid, sub uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'covered', (select count(*) from public.shift_times t where (t.school_id = school or t.sub_id = sub) and t.state = 'agreed'),
    'late_cancels', (select count(*) from public.shift_marks m where (m.school_id = school or m.sub_id = sub) and m.kind = 'cancel' and private.mark_counts(m)),
    'no_shows', (select count(*) from public.shift_marks m where (m.school_id = school or m.sub_id = sub) and m.kind = 'no_show' and private.mark_counts(m)),
    'cancelled_late', (select count(*) from public.school_cancels c where c.school_id = school and c.short and c.reason is distinct from 'closed'),
    'closed_days', (select count(*) from public.school_closures c where c.school_id = school and c.undone_at is null),
    'stars', case when sub is not null then (select round(avg(r.stars), 1) from public.shift_reviews r where r.sub_id = sub and r.side = 'school') end,
    'reviews', (select count(*) from public.shift_reviews r where (r.school_id = school and r.side = 'sub') or (r.sub_id = sub and r.side = 'school'))
  );
end;
$$;

-- Activity -------------------------------------------------------------------------------------------------

-- As before, with closed days, pay for short notice and leaving early.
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
create trigger note_activity after insert or update of undone_at on public.school_closures for each row execute function private.note_activity();
create trigger note_activity after insert or update of how, taken_at, back_at on public.shift_leaves for each row execute function private.note_activity();
create trigger note_short_pay after insert on public.day_pay for each row when (new.why = 'short_notice') execute function private.note_activity();

-- The way in ---------------------------------------------------------------------------------------------

create function public.cancel_day(shift uuid, reason text default null, pay text default null) returns void
language sql security invoker set search_path = '' as $$ select private.cancel_day(shift, reason, pay); $$;
create function public.add_short_pay(shift uuid, pay text) returns void
language sql security invoker set search_path = '' as $$ select private.add_short_pay(shift, pay); $$;
create function public.close_days(days date[], pay text default null) returns jsonb
language sql security invoker set search_path = '' as $$ select private.close_days(days, pay); $$;
create function public.open_days(days date[]) returns void
language sql security invoker set search_path = '' as $$ select private.open_days(days); $$;
create function public.leave_early(shift uuid, how text, at timestamptz default null) returns void
language sql security invoker set search_path = '' as $$ select private.leave_early(shift, how, at); $$;
create function public.stay_after_all(shift uuid) returns void
language sql security invoker set search_path = '' as $$ select private.stay_after_all(shift); $$;
create function public.take_over(shift uuid) returns void
language sql security invoker set search_path = '' as $$ select private.take_over(shift); $$;
create function public.ask_rest(shift uuid) returns uuid
language sql security invoker set search_path = '' as $$ select private.ask_rest(shift); $$;

-- Access ---------------------------------------------------------------------------------------------------

revoke execute on function
  private.is_short(timestamptz), private.owe_short_notice(public.shifts, text), private.call_off(public.shifts, text, text), private.need_pay_choice(text), private.cancel_view(public.shifts),
  private.is_closed(uuid, date), private.say_closed(uuid, date[]), private.ping_closed(), private.leaving_words(text, timestamptz, text, text), private.kids_are_safe(uuid, uuid), private.leave_moves(),
  private.check_misses(public.shifts), private.check_deadline(date, text), private.check_view(public.shifts, text), private.tend_check(uuid),
  private.cancel_day(uuid, text, text), private.add_short_pay(uuid, text), private.close_days(date[], text), private.open_days(date[]),
  private.leave_early(uuid, text, timestamptz), private.stay_after_all(uuid), private.take_over(uuid), private.ask_rest(uuid),
  public.cancel_day(uuid, text, text), public.add_short_pay(uuid, text), public.close_days(date[], text), public.open_days(date[]),
  public.leave_early(uuid, text, timestamptz), public.stay_after_all(uuid), public.take_over(uuid), public.ask_rest(uuid)
  from public, anon, authenticated;
-- Each of these works out who is asking by itself.
grant execute on function
  private.cancel_day(uuid, text, text), private.add_short_pay(uuid, text), private.close_days(date[], text), private.open_days(date[]),
  private.leave_early(uuid, text, timestamptz), private.stay_after_all(uuid), private.take_over(uuid), private.ask_rest(uuid),
  public.cancel_day(uuid, text, text), public.add_short_pay(uuid, text), public.close_days(date[], text), public.open_days(date[]),
  public.leave_early(uuid, text, timestamptz), public.stay_after_all(uuid), public.take_over(uuid), public.ask_rest(uuid)
  to authenticated;

-- No policies on purpose. The functions above are the only way in.
alter table public.school_closures enable row level security;
alter table public.school_cancels enable row level security;
alter table public.shift_leaves enable row level security;
revoke all on public.school_closures, public.school_cancels, public.shift_leaves from anon, authenticated;
grant all on public.school_closures, public.school_cancels, public.shift_leaves to service_role;
