-- The day itself: on the way, clocking in and out, hours both sides agree on, reviews, and the days someone
-- did not come. It builds on cover_a_day. Kids' details open when the sub clocks in and close when they leave.

-- Tables -------------------------------------------------------------------------------------------

-- What happened on a booked day. It is made with the booking, and goes when the booking does.
create table public.shift_times (
  shift_id uuid primary key references public.shifts (id) on delete cascade,
  school_id uuid not null references public.schools (id) on delete cascade,
  sub_id uuid not null references public.subs (id) on delete cascade,
  -- The evening before: "I will be there."
  sure_at timestamptz,
  on_way text check (on_way in ('almost', 'late_10', 'late_20')),
  on_way_at timestamptz,
  -- When they tapped, which can be a while before we heard about it.
  in_at timestamptz,
  in_by text check (in_by in ('sub', 'school')),
  out_at timestamptz,
  -- They changed a time by hand.
  fixed boolean not null default false,
  went text check (went in ('good', 'happened')),
  note text check (char_length(note) <= 1000),
  -- 'open': nobody said the hours are right yet. 'changed': the school says something else, and the sub answers.
  -- 'answered': the sub does not agree, and the school answers. 'disputed': our team looks.
  -- 'missed': the school says they did not come. 'unknown': nobody ever said.
  state text not null default 'open' check (state in ('open', 'changed', 'answered', 'disputed', 'agreed', 'missed', 'unknown')),
  said_in timestamptz,
  said_out timestamptz,
  said_words text check (char_length(said_words) <= 500),
  said_at timestamptz,
  sub_words text check (char_length(sub_words) <= 500),
  sub_said_at timestamptz,
  -- The hours that count. Pay needs them later, with the rate on the shift.
  final_in timestamptz,
  final_out timestamptz,
  agreed_at timestamptz,
  agreed_by text check (agreed_by in ('school', 'sub', 'time', 'team')),
  -- Each alert goes once.
  told_eve_at timestamptz,
  told_way_at timestamptz,
  told_late_at timestamptz,
  told_school_at timestamptz,
  told_out_at timestamptz,
  told_review_at timestamptz,
  constraint shift_times_in_order check (out_at > in_at and said_out > said_in and final_out > final_in),
  constraint shift_times_agreed check (state <> 'agreed' or (final_in is not null and final_out is not null))
);
create index shift_times_school_id_idx on public.shift_times (school_id, state);
create index shift_times_sub_id_idx on public.shift_times (sub_id, state);

-- One side about the other. The other side reads it once both are in, or a week after the day.
create table public.shift_reviews (
  shift_id uuid not null references public.shifts (id) on delete cascade,
  side text not null check (side in ('school', 'sub')),
  school_id uuid not null references public.schools (id) on delete cascade,
  sub_id uuid not null references public.subs (id) on delete cascade,
  -- From a school.
  stars smallint check (stars between 1 and 5),
  tags text[] not null default '{}'
    check (tags <@ array['on_time', 'plan', 'notes', 'kids', 'late', 'no_plan', 'left_early', 'hard_time']),
  -- From a sub.
  answers jsonb,
  -- Only counted, never told to the other side.
  again boolean not null,
  created_at timestamptz not null default now(),
  primary key (shift_id, side),
  constraint shift_reviews_whole check (case side when 'school' then stars is not null and answers is null else stars is null and answers is not null end)
);
create index shift_reviews_school_id_idx on public.shift_reviews (school_id);
create index shift_reviews_sub_id_idx on public.shift_reviews (sub_id);

-- A booked day someone did not work. Only that school and our team see it for now.
create table public.shift_marks (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.shifts (id) on delete cascade,
  school_id uuid not null references public.schools (id) on delete cascade,
  sub_id uuid not null references public.subs (id) on delete cascade,
  kind text not null check (kind in ('cancel', 'no_show')),
  -- The hours as they were. The day itself can go on with someone else.
  day date not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  made_at timestamptz not null,
  -- Less than a day before. Anything earlier never counts.
  short boolean not null,
  -- Only for our team. The school hears that they can't come, not why.
  reason text check (reason in ('sick', 'family', 'travel', 'other')),
  -- What the school says. Null until it does.
  counted boolean,
  counted_at timestamptz,
  answer text check (answer in ('was_there', 'told_first', 'they_cancelled', 'right')),
  words text check (char_length(words) <= 500),
  answered_at timestamptz,
  settled text check (settled in ('school', 'sub')),
  settled_at timestamptz,
  settled_by uuid references public.profiles (id) on delete set null
);
create index shift_marks_shift_id_idx on public.shift_marks (shift_id);
create index shift_marks_school_id_idx on public.shift_marks (school_id);
create index shift_marks_sub_id_idx on public.shift_marks (sub_id);
create index shift_marks_settled_by_idx on public.shift_marks (settled_by);

create index shifts_booked_idx on public.shifts (starts_at) where status = 'booked';

-- Small helpers -----------------------------------------------------------------------------------

-- Hours are kept to the minute, the way people say them.
create function private.to_minute(at timestamptz) returns timestamptz
language sql immutable set search_path = '' as $$ select date_trunc('minute', at, 'UTC'); $$;

-- When someone should be there: the start, a while after a late yes, or as late as they said.
create function private.due_at(x public.shifts, t public.shift_times) returns timestamptz
language sql immutable set search_path = '' as $$
  select greatest(x.starts_at, x.booked_at + interval '30 minutes')
    + case t.on_way when 'late_10' then interval '10 minutes' when 'late_20' then interval '20 minutes' else interval '0' end;
$$;

-- Whether a mark is on someone's record. They have two days to answer, and then our team decides.
create function private.mark_counts(m public.shift_marks) returns boolean
language sql stable set search_path = '' as $$
  select case
    when m.counted is not true then false
    when m.settled is not null then m.settled = 'school'
    when m.answer is not null then m.answer = 'right'
    else m.counted_at + interval '2 days' <= private.clock()
  end;
$$;

create function private.mark_disputed(m public.shift_marks) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(m.counted and m.answer <> 'right' and m.settled is null, false);
$$;

create function private.name_of_sub(sub uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(private.first_name(p.full_name), ''), 'Your sub') from public.subs s join public.profiles p on p.id = s.user_id where s.id = sub;
$$;

-- With each booking, and gone with it.
create function private.start_times() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.status = 'booked' and new.status = 'booked' and old.sub_id is not distinct from new.sub_id then return null; end if;
  delete from public.shift_times t where t.shift_id = new.id;
  if new.status = 'booked' and new.sub_id is not null then
    insert into public.shift_times (shift_id, school_id, sub_id) values (new.id, new.school_id, new.sub_id);
  end if;
  return null;
end;
$$;
create trigger start_times after insert or update of status, sub_id on public.shifts
  for each row execute function private.start_times();
insert into public.shift_times (shift_id, school_id, sub_id)
select x.id, x.school_id, x.sub_id from public.shifts x where x.status = 'booked' and x.sub_id is not null;

create function private.ping_times() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'days', 'person:' || person.id, true)
  from (
    select h.owner_id as id from public.schools h where h.id = new.school_id
    union select s.user_id from public.subs s where s.id = new.sub_id
  ) as person;
  return null;
exception when others then
  -- The app also looks again whenever it is opened.
  raise warning 'Could not ping about a day: %', sqlerrm;
  return null;
end;
$$;
create trigger ping_times after update of sure_at, on_way, in_at, out_at, state on public.shift_times for each row execute function private.ping_times();
create trigger ping_times after insert or update on public.shift_marks for each row execute function private.ping_times();
create trigger ping_times after insert on public.shift_reviews for each row execute function private.ping_times();

-- A booked day of the caller, with its cover locked. The school's own is private.hold_shift.
create function private.hold_mine(shift uuid) returns public.shifts
language plpgsql set search_path = '' as $$
#variable_conflict use_variable
declare
  me uuid := private.open_sub();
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

create function private.hold_booked(shift uuid) returns public.shifts
language plpgsql set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_shift(shift);
begin
  if current.status <> 'booked' or current.sub_id is null then
    raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
  end if;
  return current;
end;
$$;

-- Hours that can be true: in before out, close to the booked day, and not in the future.
create function private.check_hours(x public.shifts, came_in timestamptz, went_out timestamptz) returns void
language plpgsql stable set search_path = '' as $$
begin
  if came_in is null or went_out is null or went_out <= came_in or went_out > private.clock() + interval '2 minutes'
    or came_in < x.starts_at - interval '2 hours' or came_in >= x.ends_at or went_out > x.ends_at + interval '4 hours'
  then
    raise exception 'Those times do not fit.' using errcode = 'P0001', hint = 'times_odd';
  end if;
end;
$$;

-- Before the day ------------------------------------------------------------------------------------

create function private.say_sure(shift uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_mine(shift);
begin
  update public.shift_times t set sure_at = private.clock() where t.shift_id = current.id and t.sure_at is null;
end;
$$;

-- "Almost there" shows in the app. Being late is worth an alert.
create function private.say_on_way(shift uuid, how text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_mine(shift);
  before text;
begin
  if how is null or how not in ('almost', 'late_10', 'late_20') then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  select t.on_way into before from public.shift_times t where t.shift_id = current.id;
  if exists (select 1 from public.shift_times t where t.shift_id = current.id and t.in_at is not null) or before is not distinct from how then return; end if;
  if current.ends_at <= private.clock() then
    raise exception 'That day is over.' using errcode = 'P0001', hint = 'day_over';
  end if;
  update public.shift_times t set on_way = how, on_way_at = private.clock() where t.shift_id = current.id;
  if how <> 'almost' then
    perform private.alert(h.owner_id, 'late', private.name_of_sub(current.sub_id) || ' is running late', format('About %s minutes.', right(how, 2)), '/day/' || shift, true, current.ends_at)
    from public.schools h where h.id = current.school_id;
  end if;
end;
$$;

-- Opens a booked day for someone else. A day that already started goes on from the next quarter of an hour.
create function private.put_back(shift public.shifts) returns text
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  starts timestamptz := case when shift.starts_at > private.clock() then shift.starts_at
    else date_bin('15 minutes', private.clock() + interval '14 minutes 59 seconds', timestamptz '2020-01-01') end;
  enough boolean;
begin
  -- Too little is left for anyone to come.
  enough := shift.ends_at - starts >= interval '30 minutes';
  update public.shifts x
  set status = case when enough then 'asking' else 'nobody' end, starts_at = case when enough then starts else x.starts_at end,
    match_id = null, sub_id = null, hourly_rate = null, booked_at = null,
    nobody_at = case when enough then null else private.clock() end, nobody_seen_at = null, nobody_again_at = null
  where x.id = shift.id;
  return case when enough then 'We are asking the next sub now.' else 'Pick a backup plan.' end;
end;
$$;

create or replace function private.reopen(shift public.shifts, who text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  next text := private.put_back(shift);
begin
  perform private.alert(h.owner_id, 'sub_out', format('%s cannot come %s', who, private.day_words(shift.day, private.zone_of(h.zip))), next, '/day/' || shift.id, true, shift.ends_at)
  from public.schools h where h.id = shift.school_id;
end;
$$;

-- "I cannot make it", until they clock in. The school hears it at once, and the next sub is asked.
drop function public.back_out(uuid);
drop function private.back_out(uuid);
create function private.back_out(shift uuid, reason text) returns void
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
  if current.ends_at <= private.clock() or exists (select 1 from public.shift_times t where t.shift_id = shift and t.in_at is not null) then
    raise exception 'This day already started.' using errcode = 'P0001', hint = 'day_started';
  end if;
  update public.ask_days d set backed_out_at = private.clock()
  from public.asks a where d.shift_id = shift and a.id = d.ask_id and a.sub_id = me and a.status = 'yes';
  insert into public.shift_marks (shift_id, school_id, sub_id, kind, day, starts_at, ends_at, made_at, short, reason)
  values (shift, current.school_id, me, 'cancel', current.day, current.starts_at, current.ends_at, private.clock(),
    current.starts_at - private.clock() < interval '1 day', case when reason in ('sick', 'family', 'travel', 'other') then reason end);
  perform private.reopen(current, private.name_of_sub(me));
  perform private.move_on(current.cover_id);
end;
$$;

-- As before, except that nobody is sent away from a class they are teaching.
create or replace function private.cancel_day(shift uuid) returns void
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
  if exists (select 1 from public.shift_times t where t.shift_id = shift and t.in_at is not null) then
    raise exception 'The sub is already there.' using errcode = 'P0001', hint = 'sub_is_in';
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

-- As before, except that a day someone is working goes on to its end.
create or replace function private.free_days(m public.matches) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school_open boolean := exists (select 1 from public.schools h where h.id = m.school_id and h.status = 'approved');
  who text := coalesce(private.name_of_sub(m.sub_id), 'Your sub');
  one public.shifts;
  cover uuid;
  touched uuid[] := '{}';
begin
  update public.asks a set status = 'closed', answered_at = private.clock() where a.match_id = m.id and a.status = 'waiting';
  touched := array(select distinct a.cover_id from public.asks a join public.covers c on c.id = a.cover_id where a.match_id = m.id and a.status = 'closed');
  for one in
    select x.* from public.shifts x left join public.shift_times t on t.shift_id = x.id
    where x.match_id = m.id and x.status = 'booked' and x.ends_at > private.clock() and t.in_at is null
  loop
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

-- Clocking in and out ---------------------------------------------------------------------------------

-- `at` is when they tapped. Without a connection the phone sends it later, and may send it twice.
create function private.clock_in(shift uuid, at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_mine(shift);
  t public.shift_times;
  came timestamptz := private.to_minute(least(at, private.clock()));
begin
  select * into t from public.shift_times x where x.shift_id = shift;
  -- The school can say it first, for someone without a connection.
  if t.out_at is not null or t.state <> 'open' or (t.in_at is not null and (t.in_by = 'sub' or t.in_at <= came)) then return; end if;
  if came is null or came < current.starts_at - interval '31 minutes' then
    raise exception 'It is too early to clock in.' using errcode = 'P0001', hint = 'too_early';
  end if;
  if came >= current.ends_at then
    raise exception 'That day is over.' using errcode = 'P0001', hint = 'day_over';
  end if;
  update public.shift_times x set in_at = came, in_by = 'sub' where x.shift_id = shift;
  if t.in_at is null and private.clock() < current.ends_at then
    perform private.alert(h.owner_id, 'here', private.name_of_sub(current.sub_id) || ' is here', format('Clocked in at %s.', private.time_words(came, private.zone_of(h.zip))), '/day/' || shift, t.told_school_at is not null, current.ends_at)
    from public.schools h where h.id = current.school_id;
  end if;
end;
$$;

-- Also for someone who forgot to clock in or out, for as long as nobody settled the hours.
create function private.clock_out(shift uuid, came_in timestamptz, went_out timestamptz, went text, note text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_mine(shift);
  t public.shift_times;
  came timestamptz;
  gone timestamptz := private.to_minute(least(went_out, private.clock()));
begin
  select * into t from public.shift_times x where x.shift_id = shift;
  if t.out_at is not null then return; end if;
  if t.state not in ('open', 'agreed', 'unknown') then
    raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
  end if;
  came := coalesce(private.to_minute(came_in), t.in_at);
  perform private.check_hours(current, came, gone);
  update public.shift_times x
  set in_at = came, in_by = coalesce(x.in_by, 'sub'), out_at = gone, went = case when went in ('good', 'happened') then went end, note = nullif(btrim(note), ''),
    fixed = came is distinct from t.in_at or gone < private.to_minute(private.clock()) - interval '5 minutes'
  where x.shift_id = shift;
  if t.state = 'unknown' then
    update public.shift_times x set state = 'open' where x.shift_id = shift;
  elsif t.state = 'agreed' and (t.final_in, t.final_out) is distinct from (came, gone) then
    -- The school was first, without these times. It looks once more.
    update public.shift_times x
    set state = 'answered', said_in = t.final_in, said_out = t.final_out, said_at = t.agreed_at, sub_said_at = private.clock(), final_in = null, final_out = null, agreed_at = null, agreed_by = null
    where x.shift_id = shift;
  end if;
  if went = 'happened' then
    perform private.alert(h.owner_id, 'happened', 'Something happened today', private.name_of_sub(current.sub_id) || ' left you a note. Please read it now.', '/day/' || shift, true, private.clock() + interval '1 day')
    from public.schools h where h.id = current.school_id;
  end if;
end;
$$;

-- The school sees them, and their phone does not work.
create function private.sub_is_here(shift uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_booked(shift);
begin
  if private.clock() < current.starts_at - interval '30 minutes' then
    raise exception 'It is too early to clock in.' using errcode = 'P0001', hint = 'too_early';
  end if;
  if private.clock() >= current.ends_at then
    raise exception 'That day is over.' using errcode = 'P0001', hint = 'day_over';
  end if;
  update public.shift_times t set in_at = private.to_minute(private.clock()), in_by = 'school' where t.shift_id = shift and t.in_at is null;
end;
$$;

-- "Were you there?"
create function private.mark_missed(x public.shifts) returns void
language plpgsql security definer set search_path = '' as $$
declare
  made uuid;
begin
  insert into public.shift_marks (shift_id, school_id, sub_id, kind, day, starts_at, ends_at, made_at, short, counted, counted_at)
  values (x.id, x.school_id, x.sub_id, 'no_show', x.day, x.starts_at, x.ends_at, private.clock(), true, true, private.clock()) returning id into made;
  perform private.alert(s.user_id, 'mark', 'Were you there?', format('%s says you did not come %s.', h.name, private.day_words(x.day, private.zone_of(h.zip))), '/day/mark/' || made, true, private.clock() + interval '2 days')
  from public.subs s, public.schools h where s.id = x.sub_id and h.id = x.school_id;
end;
$$;

-- "Find someone else."
create function private.sub_not_here(shift uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_shift(shift);
  t public.shift_times;
begin
  select * into t from public.shift_times x where x.shift_id = shift;
  -- They tapped twice.
  if current.status in ('asking', 'nobody') then return; end if;
  if current.status <> 'booked' or t.shift_id is null then
    raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
  end if;
  if t.in_at is not null then
    raise exception 'The sub is already there.' using errcode = 'P0001', hint = 'sub_is_in';
  end if;
  if private.clock() >= current.ends_at then
    raise exception 'That day is over.' using errcode = 'P0001', hint = 'day_over';
  end if;
  if private.clock() < private.due_at(current, t) + interval '10 minutes' then
    raise exception 'It is too early to say that.' using errcode = 'P0001', hint = 'wait_a_little';
  end if;
  update public.ask_days d set backed_out_at = private.clock()
  from public.asks a where d.shift_id = shift and a.id = d.ask_id and a.sub_id = current.sub_id and a.status = 'yes';
  perform private.mark_missed(current);
  perform private.put_back(current);
  perform private.move_on(current.cover_id);
end;
$$;

-- Hours both sides agree on ---------------------------------------------------------------------------

create function private.agree(shift uuid, came_in timestamptz, went_out timestamptz, by_whom text) returns void
language sql security definer set search_path = '' as $$
  update public.shift_times t set state = 'agreed', final_in = came_in, final_out = went_out, agreed_at = private.clock(), agreed_by = by_whom where t.shift_id = shift;
$$;

-- What the school says about a day that is over: they came at these times, or not at all.
create function private.set_hours(shift uuid, came boolean, came_in timestamptz, went_out timestamptz, words text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_booked(shift);
  t public.shift_times;
  first timestamptz := private.to_minute(came_in);
  last timestamptz := private.to_minute(went_out);
begin
  select * into t from public.shift_times x where x.shift_id = shift;
  if came is null then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  if t.state <> 'open' then
    -- The same answer again, from a phone that lost its connection.
    if (not came and t.state = 'missed') or (came and (first, last) is not distinct from (coalesce(t.said_in, t.final_in), coalesce(t.said_out, t.final_out))) then return; end if;
    raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
  end if;
  if private.clock() < current.ends_at and t.out_at is null then
    raise exception 'This day is still going.' using errcode = 'P0001', hint = 'day_going';
  end if;
  if not came then
    update public.shift_times x set state = 'missed', said_at = private.clock() where x.shift_id = shift;
    perform private.mark_missed(current);
    return;
  end if;
  perform private.check_hours(current, first, last);
  if (first, last) is not distinct from (coalesce(t.in_at, private.to_minute(current.starts_at)), coalesce(t.out_at, private.to_minute(current.ends_at))) then
    perform private.agree(shift, first, last, 'school');
    return;
  end if;
  update public.shift_times x set state = 'changed', said_in = first, said_out = last, said_words = nullif(btrim(words), ''), said_at = private.clock() where x.shift_id = shift;
  perform private.alert(s.user_id, 'hours', 'Is this right?', format('%s changed your hours for %s.', h.name, private.day_words(current.day, private.zone_of(h.zip))), '/day/' || shift || '/hours', false, private.clock() + interval '2 days')
  from public.subs s, public.schools h where s.id = current.sub_id and h.id = current.school_id;
end;
$$;

create function private.answer_hours(shift uuid, agree boolean, words text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_mine(shift);
  t public.shift_times;
begin
  select * into t from public.shift_times x where x.shift_id = shift;
  if t.state <> 'changed' then
    if (agree and t.state = 'agreed') or (not agree and t.state in ('answered', 'disputed')) then return; end if;
    raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
  end if;
  if agree then
    perform private.agree(shift, t.said_in, t.said_out, 'sub');
    return;
  end if;
  if coalesce(btrim(words), '') = '' then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  update public.shift_times x set state = 'answered', sub_words = btrim(words), sub_said_at = private.clock() where x.shift_id = shift;
  perform private.alert(h.owner_id, 'hours', private.name_of_sub(current.sub_id) || ' sees it differently', format('Look at the hours for %s.', private.day_words(current.day, private.zone_of(h.zip))), '/day/' || shift || '/hours', false, private.clock() + interval '2 days')
  from public.schools h where h.id = current.school_id;
end;
$$;

-- The school takes the sub's hours, or asks our team to look at both sides.
create function private.settle_hours(shift uuid, agree boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_booked(shift);
  t public.shift_times;
begin
  select * into t from public.shift_times x where x.shift_id = shift;
  if t.state <> 'answered' then
    if (agree and t.state = 'agreed') or (not agree and t.state = 'disputed') then return; end if;
    raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
  end if;
  if agree then
    perform private.agree(shift, coalesce(t.in_at, private.to_minute(current.starts_at)), coalesce(t.out_at, private.to_minute(current.ends_at)), 'school');
  else
    update public.shift_times x set state = 'disputed' where x.shift_id = shift;
  end if;
end;
$$;

-- Days someone did not work ---------------------------------------------------------------------------

-- Whether a cancel less than a day before counts. "No, we agreed" ends it.
create function private.count_mark(mark uuid, counts boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shift_marks;
begin
  select * into current from public.shift_marks m where m.id = mark and m.school_id = private.need_school() for update;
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

create function private.answer_mark(mark uuid, answer text, words text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shift_marks;
begin
  select * into current from public.shift_marks m where m.id = mark and m.sub_id = private.open_sub() for update;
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

-- Reviews ---------------------------------------------------------------------------------------------

-- Both sides can write until a week after the day, so nobody writes theirs after reading the other.
create function private.review_by(x public.shifts) returns timestamptz
language sql immutable set search_path = '' as $$ select x.ends_at + interval '7 days'; $$;

create function private.can_review(x public.shifts) returns boolean
language sql stable security definer set search_path = '' as $$
  select x.status = 'booked' and private.clock() < private.review_by(x) and exists (
    select 1 from public.shift_times t where t.shift_id = x.id and t.state <> 'missed' and (t.out_at is not null or x.ends_at <= private.clock())
  );
$$;

create function private.review_shows(r public.shift_reviews) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shift_reviews o where o.shift_id = r.shift_id and o.side <> r.side)
    or exists (select 1 from public.shifts x where x.id = r.shift_id and private.review_by(x) <= private.clock());
$$;

create function private.rate_sub(shift uuid, stars integer, again boolean, tags text[]) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_booked(shift);
begin
  if exists (select 1 from public.shift_reviews r where r.shift_id = shift and r.side = 'school') then return; end if;
  if not private.can_review(current) then
    raise exception 'Reviews are closed.' using errcode = 'P0001', hint = 'review_closed';
  end if;
  if stars is null or again is null then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  insert into public.shift_reviews (shift_id, side, school_id, sub_id, stars, again, tags, created_at)
  values (shift, 'school', current.school_id, current.sub_id, stars, again, coalesce(tags, '{}'), private.clock());
end;
$$;

create function private.rate_school(shift uuid, answers jsonb, again boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.shifts := private.hold_mine(shift);
  clean jsonb;
begin
  if exists (select 1 from public.shift_reviews r where r.shift_id = shift and r.side = 'sub') then return; end if;
  if not private.can_review(current) then
    raise exception 'Reviews are closed.' using errcode = 'P0001', hint = 'review_closed';
  end if;
  select jsonb_object_agg(q, answers ->> q) into clean from unnest(array['plan', 'friendly', 'safe', 'described']) as q where answers ->> q in ('yes', 'somewhat', 'no');
  if again is null or (select count(*) from jsonb_object_keys(coalesce(clean, '{}'))) <> 4 then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  insert into public.shift_reviews (shift_id, side, school_id, sub_id, answers, again, created_at)
  values (shift, 'sub', current.school_id, current.sub_id, clean, again, private.clock());
end;
$$;

-- Three reviews before anyone sees stars, so one bad day never stands alone.
create function private.sub_rating(sub uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when count(*) >= 3 then jsonb_build_object('stars', round(avg(r.stars), 1), 'count', count(*)) end
  from public.shift_reviews r where r.sub_id = sub and r.side = 'school' and private.review_shows(r);
$$;

create function private.school_rating(school uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when count(*) >= 3 then jsonb_build_object('again', count(*) filter (where r.again), 'count', count(*)) end
  from public.shift_reviews r where r.school_id = school and r.side = 'sub' and private.review_shows(r);
$$;

-- What the job does -----------------------------------------------------------------------------------

-- The alerts of one booked day, and the answers nobody gave. One that goes wrong must never stop the others.
create function private.tend_shift(shift uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  x public.shifts;
  t public.shift_times;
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

  if t.told_out_at is null and t.in_at is not null and t.out_at is null and t.state = 'open' and clock >= x.ends_at + interval '10 minutes' and clock < x.ends_at + interval '4 hours' then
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
      perform private.agree(shift, t.in_at, coalesce(t.out_at, greatest(private.to_minute(x.ends_at), t.in_at + interval '1 minute')), 'time');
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
  if exists (select 1 from public.alerts a where a.sent_at is null and a.tries < 5 and a.expires_at > private.clock())
    or exists (select 1 from private.push_tickets t where t.created_at < now() - interval '15 minutes')
  then
    perform private.call_send_alerts();
  end if;
end;
$$;

-- What each side sees -------------------------------------------------------------------------------

create function private.times_view(x public.shifts) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'due_at', private.due_at(x, t), 'sure_at', t.sure_at, 'on_way', t.on_way, 'on_way_at', t.on_way_at,
    'in_at', t.in_at, 'in_by', t.in_by, 'out_at', t.out_at, 'fixed', t.fixed, 'went', t.went, 'note', t.note, 'told_late_at', t.told_late_at,
    'state', t.state, 'said_in', t.said_in, 'said_out', t.said_out, 'said_words', t.said_words, 'said_at', t.said_at,
    'sub_words', t.sub_words, 'sub_said_at', t.sub_said_at, 'final_in', t.final_in, 'final_out', t.final_out, 'agreed_by', t.agreed_by
  )
  from public.shift_times t where t.shift_id = x.id and x.status = 'booked';
$$;

-- What `side` wrote. The other side gets it without `again`, and only once it shows.
create function private.review_view(x public.shifts, wrote text, reader text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('stars', r.stars, 'tags', to_jsonb(r.tags), 'answers', r.answers, 'again', case when wrote = reader then r.again end))
  from public.shift_reviews r where r.shift_id = x.id and r.side = wrote and (wrote = reader or private.review_shows(r));
$$;

-- Never why someone cancelled. The school hears that they can't come.
create function private.mark_view(m public.shift_marks) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', m.id, 'shift_id', m.shift_id, 'kind', m.kind, 'name', private.name_of_sub(m.sub_id), 'school', h.name, 'day', m.day, 'starts_at', m.starts_at, 'ends_at', m.ends_at,
    'offset', private.offset_of(m.starts_at, private.zone_of(h.zip)), 'made_at', m.made_at, 'short', m.short, 'counted', m.counted,
    'answer', m.answer, 'answer_by', m.counted_at + interval '2 days', 'counts', private.mark_counts(m), 'with_team', private.mark_disputed(m), 'settled', m.settled
  )
  from public.schools h where h.id = m.school_id;
$$;

create or replace function private.school_days() returns jsonb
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
      'line', private.line_of(x, c),
      'times', private.times_view(x), 'review', private.review_view(x, 'school', 'school'), 'their_review', private.review_view(x, 'sub', 'school'),
      'can_review', private.can_review(x),
      'marks', coalesce((select jsonb_agg(private.mark_view(m) order by m.made_at desc) from public.shift_marks m where m.shift_id = x.id), '[]')
    ) order by x.starts_at, t.name, x.id)
    from public.shifts x
    join public.covers c on c.id = x.cover_id
    join public.teachers t on t.id = x.teacher_id
    left join public.subs s on s.id = x.sub_id
    left join public.profiles p on p.id = s.user_id
    where x.school_id = h.id and x.day >= (private.clock() at time zone private.zone_of(h.zip))::date - 8
      and (x.status <> 'cancelled' or x.cancelled_at > private.clock() - interval '1 day')
  ), '[]'))
  from public.schools h where h.id = private.open_school();
$$;

-- Whether the kids' details are open: from clocking in to clocking out, and never long after the day.
create function private.is_on_shift(x public.shifts) returns boolean
language sql stable security definer set search_path = '' as $$
  select x.status = 'booked' and private.clock() < x.ends_at + interval '1 hour'
    and exists (select 1 from public.shift_times t where t.shift_id = x.id and t.in_at is not null and t.out_at is null and t.state = 'open');
$$;

create function private.plan_is_open(x public.shifts) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_on_shift(x) or (x.status = 'booked' and x.ends_at > private.clock()
    and exists (select 1 from public.shift_times t where t.shift_id = x.id and t.out_at is null));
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
        'has_plan', p.teacher_id is not null,
        'times', private.times_view(x), 'review', private.review_view(x, 'sub', 'sub'), 'their_review', private.review_view(x, 'school', 'sub'),
        'can_review', private.can_review(x)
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
  from public.subs s where s.id = private.open_sub();
$$;

-- As before, and the kids' details for whoever is with them right now.
create or replace function private.day_plan(shift uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'teacher', t.name, 'room', t.room, 'steps', private.steps_during(coalesce(p.steps, '[]'), x.starts_at, x.ends_at, private.zone_of(h.zip)), 'arrive', p.arrive, 'places', p.places, 'emergency', p.emergency,
    'has_kids', k.teacher_id is not null,
    'kids', case when k.teacher_id is not null and private.is_on_shift(x) then jsonb_build_object('allergies', k.allergies, 'pickup', k.pickup) end
  )
  from public.shifts x join public.schools h on h.id = x.school_id join public.teachers t on t.id = x.teacher_id
  left join public.teacher_plans p on p.teacher_id = t.id left join public.teacher_kids k on k.teacher_id = t.id
  where x.id = shift and x.sub_id = private.open_sub() and private.plan_is_open(x);
$$;

-- As before, plus the stars.
alter function private.sub_view(uuid, uuid, boolean) rename to sub_view_base;
create function private.sub_view(sub uuid, school uuid, whole boolean default false) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.sub_view_base(sub, school, whole) || jsonb_build_object('rating', private.sub_rating(sub));
$$;
alter function private.school_card(uuid, uuid) rename to school_card_base;
create function private.school_card(school uuid, sub uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.school_card_base(school, sub) || jsonb_build_object('rating', private.school_rating(school));
$$;

-- For our team ----------------------------------------------------------------------------------------

create function private.record_of(school uuid, sub uuid) returns jsonb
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
    'stars', case when sub is not null then (select round(avg(r.stars), 1) from public.shift_reviews r where r.sub_id = sub and r.side = 'school') end,
    'reviews', (select count(*) from public.shift_reviews r where (r.school_id = school and r.side = 'sub') or (r.sub_id = sub and r.side = 'school'))
  );
end;
$$;

-- Both kinds of disagreement: about the hours, by the id of the day, and about a mark, by its own.
create function private.waiting_disputes() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', w.id, 'kind', w.kind, 'since', w.since, 'school', h.name, 'sub', p.full_name) order by w.since)
    from (
      select t.shift_id as id, 'hours' as kind, t.school_id, t.sub_id, coalesce(t.sub_said_at, t.said_at) as since from public.shift_times t where t.state = 'disputed'
      union all
      select m.id, m.kind, m.school_id, m.sub_id, m.answered_at from public.shift_marks m where private.mark_disputed(m)
    ) w
    join public.schools h on h.id = w.school_id join public.subs s on s.id = w.sub_id join public.profiles p on p.id = s.user_id
  ), '[]');
end;
$$;

create function private.open_dispute(dispute uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'id', d.id, 'kind', d.kind, 'open', d.open, 'day', d.day, 'starts_at', d.starts_at, 'ends_at', d.ends_at, 'zone', private.zone_of(h.zip),
      'since', d.since, 'settled', d.settled, 'made_at', d.made_at, 'reason', d.reason, 'answer', d.answer, 'sub_words', d.sub_words, 'school_words', d.school_words,
      'sub_in', t.in_at, 'sub_out', t.out_at, 'in_by', t.in_by, 'fixed', coalesce(t.fixed, false), 'said_in', t.said_in, 'said_out', t.said_out,
      'school', jsonb_build_object('id', h.id, 'name', h.name, 'person', owner.full_name, 'phone', owner.phone),
      'sub', jsonb_build_object('id', s.id, 'name', p.full_name, 'phone', p.phone)
    )
    from (
      select x.shift_id as id, x.shift_id, 'hours' as kind, x.state = 'disputed' as open, x.school_id, x.sub_id, coalesce(x.sub_said_at, x.said_at) as since,
        case when x.agreed_by = 'team' then case when x.final_in = x.said_in and x.final_out = x.said_out then 'school' else 'sub' end end as settled,
        y.day, y.starts_at, y.ends_at, null::timestamptz as made_at, null as reason, null as answer, x.sub_words, x.said_words as school_words
      from public.shift_times x join public.shifts y on y.id = x.shift_id where x.shift_id = dispute and (x.state = 'disputed' or x.agreed_by = 'team')
      union all
      select m.id, m.shift_id, m.kind, private.mark_disputed(m), m.school_id, m.sub_id, m.answered_at, m.settled,
        m.day, m.starts_at, m.ends_at, m.made_at, m.reason, m.answer, m.words, null
      from public.shift_marks m where m.id = dispute and m.counted and m.answer is not null
    ) d
    join public.schools h on h.id = d.school_id join public.profiles owner on owner.id = h.owner_id
    join public.subs s on s.id = d.sub_id join public.profiles p on p.id = s.user_id
    -- After a no-show the day can be someone else's by now.
    left join public.shift_times t on t.shift_id = d.shift_id and t.sub_id = d.sub_id
  );
end;
$$;

-- `side` is who was right.
create function private.settle_dispute(dispute uuid, side text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  t public.shift_times;
  m public.shift_marks;
  x public.shifts;
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  if side is null or side not in ('school', 'sub') then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  select * into m from public.shift_marks w where w.id = dispute for update;
  select * into x from public.shifts w where w.id = coalesce(m.shift_id, dispute);
  select * into t from public.shift_times w where w.shift_id = x.id for update;
  if m.id is not null then
    if not private.mark_disputed(m) then return; end if;
    update public.shift_marks w set settled = side, settled_at = private.clock(), settled_by = (select auth.uid()) where w.id = dispute;
    if side = 'sub' and m.kind = 'no_show' and t.state = 'missed' and t.sub_id = m.sub_id then
      perform private.agree(x.id, coalesce(t.in_at, private.to_minute(x.starts_at)), coalesce(t.out_at, greatest(private.to_minute(x.ends_at), t.in_at + interval '1 minute')), 'team');
    end if;
  else
    if t.state is distinct from 'disputed' then return; end if;
    if side = 'school' then
      perform private.agree(x.id, t.said_in, t.said_out, 'team');
    else
      perform private.agree(x.id, coalesce(t.in_at, private.to_minute(x.starts_at)), coalesce(t.out_at, private.to_minute(x.ends_at)), 'team');
    end if;
  end if;
  perform private.alert(person.id, 'settled', format('We looked at %s', private.day_words(coalesce(m.day, x.day), private.zone_of_school(x.school_id))), 'See what we decided.', person.href, false, private.clock() + interval '3 days')
  from (
    select h.owner_id as id, '/day/' || x.id as href from public.schools h where h.id = x.school_id
    union all
    select s.user_id, case when m.id is not null then '/day/mark/' || m.id else '/day/' || x.id end from public.subs s where s.id = coalesce(m.sub_id, t.sub_id)
  ) as person;
end;
$$;

-- Says that there is something to read, never what was said.
create function private.announce_dispute() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  site text;
  what text := case when tg_table_name = 'shift_times' then 'their hours' else 'a day someone did not work' end;
begin
  select decrypted_secret into site from vault.decrypted_secrets where name = 'admin_url';
  perform private.post_to_discord('DISCORD_SIGNUPS_WEBHOOK_URL', jsonb_build_object(
    'embeds', jsonb_build_array(jsonb_build_object(
      'title', 'A school and a sub do not agree about ' || what,
      'description', rtrim(coalesce(nullif(site, ''), 'http://localhost:3000'), '/') || '/days/' || coalesce(to_jsonb(new) ->> 'id', to_jsonb(new) ->> 'shift_id'),
      'color', 14723100,
      'timestamp', now()
    ))
  ));
  return null;
exception when others then
  -- The team missing a post must never stop someone from answering.
  raise warning 'Could not announce a disagreement: %', sqlerrm;
  return null;
end;
$$;
create trigger announce_dispute after update of state on public.shift_times
  for each row when (new.state = 'disputed' and old.state <> 'disputed') execute function private.announce_dispute();
create trigger announce_dispute after update of answer on public.shift_marks
  for each row when (old.answer is null and new.answer is not null and new.answer <> 'right') execute function private.announce_dispute();

-- What the apps call --------------------------------------------------------------------------------

create function public.say_sure(shift uuid) returns void
language sql security invoker set search_path = '' as $$ select private.say_sure(shift); $$;
create function public.say_on_way(shift uuid, how text) returns void
language sql security invoker set search_path = '' as $$ select private.say_on_way(shift, how); $$;
create function public.back_out(shift uuid, reason text default null) returns void
language sql security invoker set search_path = '' as $$ select private.back_out(shift, reason); $$;
create function public.clock_in(shift uuid, at timestamptz) returns void
language sql security invoker set search_path = '' as $$ select private.clock_in(shift, at); $$;
create function public.clock_out(shift uuid, went_out timestamptz, came_in timestamptz default null, went text default null, note text default null) returns void
language sql security invoker set search_path = '' as $$ select private.clock_out(shift, came_in, went_out, went, note); $$;
create function public.answer_hours(shift uuid, agree boolean, words text default null) returns void
language sql security invoker set search_path = '' as $$ select private.answer_hours(shift, agree, words); $$;
create function public.answer_mark(mark uuid, answer text, words text default null) returns void
language sql security invoker set search_path = '' as $$ select private.answer_mark(mark, answer, words); $$;
create function public.rate_school(shift uuid, answers jsonb, again boolean) returns void
language sql security invoker set search_path = '' as $$ select private.rate_school(shift, answers, again); $$;
create function public.sub_is_here(shift uuid) returns void
language sql security invoker set search_path = '' as $$ select private.sub_is_here(shift); $$;
create function public.sub_not_here(shift uuid) returns void
language sql security invoker set search_path = '' as $$ select private.sub_not_here(shift); $$;
create function public.set_hours(shift uuid, came boolean, came_in timestamptz default null, went_out timestamptz default null, words text default null) returns void
language sql security invoker set search_path = '' as $$ select private.set_hours(shift, came, came_in, went_out, words); $$;
create function public.settle_hours(shift uuid, agree boolean) returns void
language sql security invoker set search_path = '' as $$ select private.settle_hours(shift, agree); $$;
create function public.count_mark(mark uuid, counts boolean) returns void
language sql security invoker set search_path = '' as $$ select private.count_mark(mark, counts); $$;
create function public.rate_sub(shift uuid, stars integer, again boolean, tags text[] default '{}') returns void
language sql security invoker set search_path = '' as $$ select private.rate_sub(shift, stars, again, tags); $$;
create function public.school_record(school uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.record_of(school, null); $$;
create function public.sub_record(sub uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.record_of(null, sub); $$;
create function public.waiting_disputes() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.waiting_disputes(); $$;
create function public.open_dispute(dispute uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.open_dispute(dispute); $$;
create function public.settle_dispute(dispute uuid, side text) returns void
language sql security invoker set search_path = '' as $$ select private.settle_dispute(dispute, side); $$;

-- Access ---------------------------------------------------------------------------------------------

revoke execute on function
  private.to_minute(timestamptz), private.due_at(public.shifts, public.shift_times), private.mark_counts(public.shift_marks), private.mark_disputed(public.shift_marks),
  private.name_of_sub(uuid), private.start_times(), private.ping_times(), private.hold_mine(uuid), private.hold_booked(uuid),
  private.check_hours(public.shifts, timestamptz, timestamptz), private.put_back(public.shifts), private.mark_missed(public.shifts),
  private.agree(uuid, timestamptz, timestamptz, text), private.review_by(public.shifts), private.can_review(public.shifts), private.review_shows(public.shift_reviews),
  private.sub_rating(uuid), private.school_rating(uuid), private.tend_shift(uuid), private.times_view(public.shifts), private.review_view(public.shifts, text, text),
  private.mark_view(public.shift_marks), private.is_on_shift(public.shifts), private.plan_is_open(public.shifts), private.announce_dispute(),
  private.sub_view(uuid, uuid, boolean), private.sub_view_base(uuid, uuid, boolean), private.school_card(uuid, uuid), private.school_card_base(uuid, uuid),
  private.say_sure(uuid), private.say_on_way(uuid, text), private.back_out(uuid, text), private.clock_in(uuid, timestamptz),
  private.clock_out(uuid, timestamptz, timestamptz, text, text), private.answer_hours(uuid, boolean, text), private.answer_mark(uuid, text, text),
  private.rate_school(uuid, jsonb, boolean), private.sub_is_here(uuid), private.sub_not_here(uuid), private.set_hours(uuid, boolean, timestamptz, timestamptz, text),
  private.settle_hours(uuid, boolean), private.count_mark(uuid, boolean), private.rate_sub(uuid, integer, boolean, text[]),
  private.record_of(uuid, uuid), private.waiting_disputes(), private.open_dispute(uuid), private.settle_dispute(uuid, text),
  public.say_sure(uuid), public.say_on_way(uuid, text), public.back_out(uuid, text), public.clock_in(uuid, timestamptz),
  public.clock_out(uuid, timestamptz, timestamptz, text, text), public.answer_hours(uuid, boolean, text), public.answer_mark(uuid, text, text),
  public.rate_school(uuid, jsonb, boolean), public.sub_is_here(uuid), public.sub_not_here(uuid), public.set_hours(uuid, boolean, timestamptz, timestamptz, text),
  public.settle_hours(uuid, boolean), public.count_mark(uuid, boolean), public.rate_sub(uuid, integer, boolean, text[]),
  public.school_record(uuid), public.sub_record(uuid), public.waiting_disputes(), public.open_dispute(uuid), public.settle_dispute(uuid, text)
  from public, anon, authenticated;
-- Each of these works out who is asking by itself.
grant execute on function
  private.say_sure(uuid), private.say_on_way(uuid, text), private.back_out(uuid, text), private.clock_in(uuid, timestamptz),
  private.clock_out(uuid, timestamptz, timestamptz, text, text), private.answer_hours(uuid, boolean, text), private.answer_mark(uuid, text, text),
  private.rate_school(uuid, jsonb, boolean), private.sub_is_here(uuid), private.sub_not_here(uuid), private.set_hours(uuid, boolean, timestamptz, timestamptz, text),
  private.settle_hours(uuid, boolean), private.count_mark(uuid, boolean), private.rate_sub(uuid, integer, boolean, text[]),
  private.record_of(uuid, uuid), private.waiting_disputes(), private.open_dispute(uuid), private.settle_dispute(uuid, text),
  public.say_sure(uuid), public.say_on_way(uuid, text), public.back_out(uuid, text), public.clock_in(uuid, timestamptz),
  public.clock_out(uuid, timestamptz, timestamptz, text, text), public.answer_hours(uuid, boolean, text), public.answer_mark(uuid, text, text),
  public.rate_school(uuid, jsonb, boolean), public.sub_is_here(uuid), public.sub_not_here(uuid), public.set_hours(uuid, boolean, timestamptz, timestamptz, text),
  public.settle_hours(uuid, boolean), public.count_mark(uuid, boolean), public.rate_sub(uuid, integer, boolean, text[]),
  public.school_record(uuid), public.sub_record(uuid), public.waiting_disputes(), public.open_dispute(uuid), public.settle_dispute(uuid, text)
  to authenticated;

-- No policies on purpose. The functions above are the only way in.
alter table public.shift_times enable row level security;
alter table public.shift_reviews enable row level security;
alter table public.shift_marks enable row level security;
revoke all on public.shift_times, public.shift_reviews, public.shift_marks from anon, authenticated;
grant all on public.shift_times, public.shift_reviews, public.shift_marks to service_role;
