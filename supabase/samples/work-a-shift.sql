-- One moment of a working day, to try "Works a shift" with. Run cover-a-day.sql first. This keeps the accounts, so
-- both phones stay signed in. Each run puts a new day for Ms. Rivera in place of the ones before it. Only for the
-- database on your own computer:
--
--   docker exec -i supabase_db_subloom psql -U postgres -v try=soon -v worked=0 < supabase/samples/work-a-shift.sql
--
-- `try` is one of these:
--
--   eve        Sam is booked for tomorrow and has not said "I will be there"
--   soon       it starts in 20 minutes, so Sam can clock in, run late or cancel
--   late       it started 11 minutes ago and nobody clocked in
--   on         Sam has been in for a while
--   over       Sam clocked out, and the school checks the hours
--   changed    the school changed the hours, and Sam answers
--   answered   Sam said no to that, and the school looks again
--   disputed   they can't agree, so it is in "To do today" on the website
--   agreed     the hours are right, and nobody wrote a review yet
--   cancelled  Sam cancelled an hour ago. The school says if it counts
--   no_show    the school said Sam did not come, and asked the next one
--
-- `worked` is how many days Sam worked before. With 0, 9 or 24 the next clock-out gets the full bloom.
\if :{?try} \else \set try soon \endif
\if :{?worked} \else \set worked 0 \endif
begin;
select set_config('try.what', :'try', true), set_config('try.worked', :'worked', true) \g /dev/null

do $$
declare
  what text := current_setting('try.what');
  worked int := current_setting('try.worked')::int;
  kim uuid := (select id from auth.users where email = 'school@day.test');
  sam uuid := (select id from auth.users where email = 'sam@day.test');
  clock timestamptz := date_trunc('minute', private.clock());
  today date := (private.clock() at time zone 'America/Chicago')::date;
  school uuid := (select id from public.schools where owner_id = kim);
  sub uuid := (select id from public.subs where user_id = sam);
  teacher uuid := (select id from public.teachers where school_id = school and name = 'Ms. Rivera');
  bench uuid := (select id from public.matches where school_id = school and sub_id = sub);
  on_day date := today;
  first timestamptz;
  last timestamptz;
  cover uuid;
  shift uuid;
  mark uuid;
begin
  if exists (select 1 from auth.users where email !~ '(\.test|@example\.com)$') then
    raise exception 'There are real people in this database. Nothing was added.';
  end if;
  if bench is null then raise exception 'Run cover-a-day.sql first.'; end if;
  if what <> all (array['eve', 'soon', 'late', 'on', 'over', 'changed', 'answered', 'disputed', 'agreed', 'cancelled', 'no_show']) then raise exception 'There is nothing called "%".', what; end if;
  if extract(isodow from today) > 5 then raise exception 'Schools are closed today. Move private.clock() to a weekday, as cover-a-day.sql says.'; end if;

  -- What was paid outlives its day, so it goes first.
  delete from public.day_pay d where d.school_id = school and d.sub_id = sub;
  delete from public.covers c where c.teacher_id = teacher and exists (select 1 from public.shifts x where x.cover_id = c.id and (x.day <= today + 3 or x.sub_id = sub));
  delete from public.alerts where user_id in (kim, sam);

  -- The days before. Everyone was happy with those, and nobody left a review.
  for n in 1 .. worked loop
    on_day := on_day - 1;
    while extract(isodow from on_day) > 5 loop on_day := on_day - 1; end loop;
    insert into public.covers (school_id, teacher_id, request, part) values (school, teacher, gen_random_uuid(), 'day') returning id into cover;
    insert into public.shifts (cover_id, school_id, teacher_id, day, starts_at, ends_at, status, match_id, sub_id, hourly_rate, booked_at)
    values (cover, school, teacher, on_day, (on_day + time '08:00') at time zone 'America/Chicago', (on_day + time '15:00') at time zone 'America/Chicago', 'booked', bench, sub, 25, clock - interval '60 days') returning id into shift;
    update public.shift_times t set state = 'agreed', in_at = x.starts_at - interval '4 minutes', in_by = 'sub', out_at = x.ends_at, final_in = x.starts_at - interval '4 minutes', final_out = x.ends_at, agreed_at = x.ends_at + interval '1 hour', agreed_by = 'school', told_review_at = x.ends_at
    from public.shifts x where x.id = shift and t.shift_id = shift;
  end loop;

  on_day := today;
  if what = 'eve' then
    on_day := today + case extract(isodow from today) when 5 then 3 else 1 end;
    first := (on_day + time '08:00') at time zone 'America/Chicago';
    last := first + interval '7 hours';
  else
    first := clock + case what when 'soon' then interval '20 minutes' when 'cancelled' then interval '4 hours' when 'late' then - interval '11 minutes' when 'no_show' then - interval '20 minutes' when 'on' then - interval '3 hours' else - interval '6 hours' end;
    last := first + case when what in ('over', 'changed', 'answered', 'disputed', 'agreed') then interval '5 hours 50 minutes' else interval '6 hours' end;
  end if;
  insert into public.covers (school_id, teacher_id, request, part) values (school, teacher, gen_random_uuid(), 'day') returning id into cover;
  insert into public.shifts (cover_id, school_id, teacher_id, day, starts_at, ends_at, status, match_id, sub_id, hourly_rate, booked_at)
  values (cover, school, teacher, on_day, first, last, 'booked', bench, sub, 25, first - interval '2 days') returning id into shift;
  with one as (
    insert into public.asks (cover_id, match_id, sub_id, round, status, pace, hourly_rate, asked_at, answer_by, answered_at)
    values (cover, bench, sub, 1, 'yes', 'later', 25, first - interval '3 days', first - interval '2 days', first - interval '2 days') returning id
  )
  insert into public.ask_days (ask_id, shift_id) select one.id, shift from one;

  if what in ('on', 'over', 'changed', 'answered', 'disputed', 'agreed') then
    update public.shift_times t set in_at = first - interval '4 minutes', in_by = 'sub', told_way_at = first where t.shift_id = shift;
  end if;
  if what in ('over', 'changed', 'answered', 'disputed', 'agreed') then
    update public.shift_times t set out_at = last + interval '4 minutes', went = 'good', note = 'We finished chapter 3. The math papers are on your desk.' where t.shift_id = shift;
  end if;
  if what in ('changed', 'answered', 'disputed') then
    update public.shift_times t set state = 'changed', said_in = first + interval '10 minutes', said_out = last, said_words = 'Came in ten minutes after the start', said_at = clock where t.shift_id = shift;
  end if;
  if what in ('answered', 'disputed') then
    update public.shift_times t set state = 'answered', sub_words = 'I was at the side door before the start', sub_said_at = clock where t.shift_id = shift;
  end if;
  if what = 'disputed' then update public.shift_times t set state = 'disputed' where t.shift_id = shift; end if;
  if what = 'agreed' then perform private.agree(shift, first - interval '4 minutes', last + interval '4 minutes', 'school'); end if;
  if what = 'cancelled' then
    perform set_config('request.jwt.claims', json_build_object('sub', sam, 'role', 'authenticated')::text, true);
    perform public.back_out(shift, 'sick');
    update public.shift_marks m set made_at = clock - interval '1 hour' where m.shift_id = shift;
  end if;
  if what = 'no_show' then
    perform set_config('request.jwt.claims', json_build_object('sub', kim, 'role', 'authenticated')::text, true);
    perform public.sub_not_here(shift);
  end if;
end;
$$;
commit;
