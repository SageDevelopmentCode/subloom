-- One moment when a booked day falls apart, to try closed days, cancels, leaving early and a check that ran out with.
-- Run cover-a-day.sql first. This keeps the accounts, so both phones stay signed in. Each run starts over. Only for the
-- database on your own computer:
--
--   docker exec -i supabase_db_subloom psql -U postgres -v try=start < supabase/samples/days-go-wrong.sql
--
-- `try` is one of these:
--
--   start       Sam is at work today. Sam and Ruth are booked tomorrow, and Sam the day after and next week
--   closed      the school closed tomorrow: Sam and Ruth are told
--   cancelled   the school cancelled Sam tomorrow, and did not pay for the short notice
--   short_pay   the same, and it pays 2 hours
--   leaving     Sam has to leave, and can stay 30 minutes
--   safe        someone is with the kids, so Sam can go
--   left        Sam left, and nobody said that someone is with the kids
--   rest        Sam has to leave, and the bench is asked for the rest of the day
--   check       the school fixed the date of Sam's check. It does not reach the day next week
--   check_lost  the same, and it was not renewed in time. The next sub is asked
--   late        Ruth said yes to a day that Sam answered too late
--   clear       nothing is booked
--
-- Everything here needs a weekday, between about 7:00 in the morning and 7:00 in the evening in Austin. At other times
-- move private.clock(), as cover-a-day.sql says.
\if :{?try} \else \set try start \endif
begin;
select set_config('try.what', :'try', true) \g /dev/null

create function pg_temp.as_user(who uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated', 'aal', 'aal2')::text, true);
$$;

do $$
#variable_conflict use_variable
declare
  what text := current_setting('try.what');
  whats text[] := array['start', 'closed', 'cancelled', 'short_pay', 'leaving', 'safe', 'left', 'rest', 'check', 'check_lost', 'late', 'clear'];
  kim uuid := (select id from auth.users where email = 'school@day.test');
  sam uuid := (select id from auth.users where email = 'sam@day.test');
  ruth uuid := (select id from auth.users where email = 'ruth@day.test');
  clock timestamptz := date_trunc('minute', private.clock());
  today date := (private.clock() at time zone 'America/Chicago')::date;
  school uuid := (select id from public.schools where owner_id = kim);
  days date[] := array(select d::date from generate_series(today + 1, today + 14, '1 day') as d where extract(isodow from d) < 6 order by d);
  plan record;
  cover uuid;
  shift uuid;
  now_shift uuid;
  next_shift uuid;
  week_shift uuid;
  first timestamptz;
  one uuid;
begin
  if exists (select 1 from auth.users where email !~ '(\.test|@example\.com)$') then
    raise exception 'There are real people in this database. Nothing was added.';
  end if;
  if not exists (select 1 from public.matches m where m.school_id = school) then raise exception 'Run cover-a-day.sql first.'; end if;
  if what <> all (whats) then raise exception 'There is nothing called "%". Try one of: %', what, array_to_string(whats, ', '); end if;
  if extract(isodow from today) > 5 then raise exception 'Schools are closed today. Move private.clock() to a weekday, as cover-a-day.sql says.'; end if;

  -- Start over. What a report did is for safety.sql.
  if exists (select 1 from public.team_pauses p where p.person in (kim, sam, ruth) and p.ended_at is null) then raise exception 'Someone is paused. Run safety.sql with try=clear first.'; end if;
  delete from public.day_pay d where d.school_id = school;
  delete from public.school_closures c where c.school_id = school;
  delete from public.covers c where c.school_id = school;
  delete from public.alerts a where a.user_id in (kim, sam, ruth);
  update public.matches m set check_finished_on = today - 55 where m.school_id = school and m.status = 'bench';
  if what = 'clear' then return; end if;

  for plan in
    select * from (values ('sam@day.test', 'Ms. Rivera', today), ('sam@day.test', 'Ms. Rivera', days[1]), ('ruth@day.test', 'Mr. Ortiz', days[1]), ('sam@day.test', 'Ms. Rivera', days[2]), ('sam@day.test', 'Ms. Rivera', days[7])) as v (email, teacher, on_day)
  loop
    first := case when plan.on_day = today then clock - interval '3 hours' else (plan.on_day + time '08:00') at time zone 'America/Chicago' end;
    insert into public.covers (school_id, teacher_id, request, part) select school, t.id, gen_random_uuid(), 'day' from public.teachers t where t.school_id = school and t.name = plan.teacher returning id into cover;
    insert into public.shifts (cover_id, school_id, teacher_id, day, starts_at, ends_at, status, match_id, sub_id, hourly_rate, booked_at)
    select cover, school, c.teacher_id, plan.on_day, first, first + interval '7 hours', 'booked', m.id, s.id, 25, clock - interval '2 days'
    from public.covers c, public.subs s join auth.users u on u.id = s.user_id join public.matches m on m.sub_id = s.id and m.school_id = school where c.id = cover and u.email = plan.email returning id into shift;
    with asked as (
      insert into public.asks (cover_id, match_id, sub_id, round, status, pace, hourly_rate, asked_at, answer_by, answered_at)
      select cover, x.match_id, x.sub_id, 1, 'yes', 'later', 25, clock - interval '3 days', clock - interval '2 days', clock - interval '2 days' from public.shifts x where x.id = shift returning id
    )
    insert into public.ask_days (ask_id, shift_id) select asked.id, shift from asked;
    if plan.on_day = today then
      now_shift := shift;
      update public.shift_times t set in_at = first - interval '4 minutes', in_by = 'sub', told_way_at = first where t.shift_id = shift;
    elsif plan.email = 'sam@day.test' and next_shift is null then next_shift := shift;
    end if;
    if plan.on_day = days[7] then week_shift := shift; end if;
  end loop;

  if what = 'closed' then
    perform pg_temp.as_user(kim);
    perform public.close_days(array[days[1]], 'none');
  end if;
  if what in ('cancelled', 'short_pay') then
    perform pg_temp.as_user(kim);
    perform public.cancel_day(next_shift, 'teacher_back', case what when 'short_pay' then 'hours' else 'none' end);
  end if;
  if what in ('leaving', 'safe', 'left', 'rest') then
    perform pg_temp.as_user(sam);
    perform public.leave_early(now_shift, 'half_hour');
    if what = 'left' then perform public.clock_out(now_shift, private.clock()); end if;
    perform pg_temp.as_user(kim);
    if what = 'safe' then perform public.take_over(now_shift); end if;
    if what = 'rest' then perform public.ask_rest(now_shift); end if;
  end if;
  if what in ('check', 'check_lost') then
    update public.matches m set check_finished_on = (days[7] - interval '1 year')::date - 1 from public.shifts x where x.id = week_shift and m.id = x.match_id;
    if what = 'check_lost' then
      -- As if the two days before it had come.
      delete from public.covers c using public.shifts x where x.cover_id = c.id and c.school_id = school and x.id not in (week_shift, now_shift);
      update public.shifts x set day = days[1], starts_at = (days[1] + time '08:00') at time zone 'America/Chicago', ends_at = (days[1] + time '15:00') at time zone 'America/Chicago' where x.id = week_shift;
      update public.matches m set check_finished_on = (days[1] - interval '1 year')::date - 1 from public.shifts x where x.id = week_shift and m.id = x.match_id;
    end if;
    perform private.tend_check(week_shift);
  end if;
  if what = 'late' then
    delete from public.covers c using public.shifts x where x.cover_id = c.id and c.school_id = school and x.day <= days[1];
    insert into public.covers (school_id, teacher_id, request, part) select school, t.id, gen_random_uuid(), 'day' from public.teachers t where t.school_id = school and t.name = 'Ms. Rivera' returning id into cover;
    insert into public.shifts (cover_id, school_id, teacher_id, day, starts_at, ends_at, status, match_id, sub_id, hourly_rate, booked_at)
    select cover, school, c.teacher_id, days[1], (days[1] + time '08:00') at time zone 'America/Chicago', (days[1] + time '15:00') at time zone 'America/Chicago', 'booked', m.id, s.id, 25, clock - interval '2 minutes'
    from public.covers c, public.subs s join public.matches m on m.sub_id = s.id and m.school_id = school where c.id = cover and s.user_id = ruth returning id into shift;
    insert into public.asks (cover_id, match_id, sub_id, round, status, pace, hourly_rate, asked_at, answer_by, answered_at)
    select cover, m.id, s.id, case s.user_id when sam then 1 else 2 end, case s.user_id when sam then 'no_answer' else 'yes' end, 'today', 25, clock - case s.user_id when sam then interval '20 minutes' else interval '9 minutes' end,
      clock - case s.user_id when sam then interval '10 minutes' else interval '-1 minutes' end, case s.user_id when sam then null else clock - interval '2 minutes' end
    from public.subs s join public.matches m on m.sub_id = s.id and m.school_id = school where s.user_id in (sam, ruth);
    insert into public.ask_days (ask_id, shift_id) select a.id, shift from public.asks a where a.cover_id = cover;
  end if;
  -- Phones that are open look again.
  perform realtime.send('{}'::jsonb, e.name, 'person:' || p.who, true) from unnest(array[kim, sam]) as p (who), unnest(array['match', 'days']) as e (name);
end;
$$;
commit;
