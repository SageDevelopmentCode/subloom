-- One moment when something goes wrong, to try reports and pauses with. Run cover-a-day.sql first. This keeps the
-- accounts, so both phones stay signed in. Each run starts over. Only for the database on your own computer:
--
--   docker exec -i supabase_db_subloom psql -U postgres -v try=start < supabase/samples/safety.sql
--
-- `try` is one of these:
--
--   start       Sam is at work today, and booked tomorrow, the day after and next week. Both can report the other
--   sent        the school reported Sam, and nobody read it yet
--   read        our team read it, and nobody decided yet
--   answered    our team told the school what it decided
--   stop        Sam is paused while with the kids. The school has to find someone now
--   paused      Sam is paused after work. Tomorrow is open again, and Ruth is asked
--   said        the same, and Sam told us their side and asked for a call
--   late        the same four days ago. We are later than we promised
--   question    our team paused Sam and asks for something. There is no report
--   covered     Ruth said yes to the day Sam lost: "Covered again"
--   back        Sam's pause is over: "Welcome back"
--   school      the school is paused, and Sam's days there are off
--   school_back the school's pause is over
--   both        they reported each other
--   more        Sam has to send one more thing
--   declined    Sam was not approved
--   off         Sam was taken off Subloom
--   more_school, declined_school and off_school are the same for the school
--   clear       nothing is wrong
--
-- Asking is quiet at night in Austin, so "covered" needs the clock moved then, as cover-a-day.sql says.
--
-- See the team's side in "To do today" on the website.
\if :{?try} \else \set try start \endif
begin;
select set_config('try.what', :'try', true) \g /dev/null

create function pg_temp.as_user(who uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated', 'aal', 'aal2')::text, true);
$$;

do $$
declare
  what text := current_setting('try.what');
  whats text[] := array['start', 'sent', 'read', 'answered', 'stop', 'paused', 'said', 'late', 'question', 'covered', 'back', 'school', 'school_back', 'both', 'more', 'declined', 'off', 'more_school', 'declined_school', 'off_school', 'clear'];
  kim uuid := (select id from auth.users where email = 'school@day.test');
  sam uuid := (select id from auth.users where email = 'sam@day.test');
  ruth uuid := (select id from auth.users where email = 'ruth@day.test');
  ana uuid := (select user_id from public.admins order by created_at limit 1);
  clock timestamptz := date_trunc('minute', private.clock());
  today date := (private.clock() at time zone 'America/Chicago')::date;
  school uuid := (select id from public.schools where owner_id = kim);
  sub uuid := (select id from public.subs where user_id = sam);
  teacher uuid := (select id from public.teachers where school_id = school and name = 'Ms. Rivera');
  bench uuid := (select id from public.matches where school_id = school and sub_id = sub);
  days date[] := array(select d::date from generate_series(today + 1, today + 14, '1 day') as d where extract(isodow from d) < 6 order by d);
  on_day date;
  first timestamptz;
  last timestamptz;
  cover uuid;
  shift uuid;
  now_shift uuid;
  report uuid := gen_random_uuid();
  one uuid;
begin
  if exists (select 1 from auth.users where email !~ '(\.test|@example\.com)$') then
    raise exception 'There are real people in this database. Nothing was added.';
  end if;
  if bench is null then raise exception 'Run cover-a-day.sql first.'; end if;
  if what <> all (whats) then raise exception 'There is nothing called "%". Try one of: %', what, array_to_string(whats, ', '); end if;

  -- Start over. The triggers that end every match when someone is taken off stay out of it here.
  delete from public.team_pauses p where p.person in (kim, sam);
  delete from public.match_reports r using public.matches m where m.id = r.match_id and (m.school_id = school or m.sub_id = sub);
  delete from public.team_asks a where a.person in (kim, sam);
  delete from private.known_people k where k.person in (kim, sam);
  alter table public.schools disable trigger user;
  alter table public.subs disable trigger user;
  update public.schools h set status = 'approved', status_note = null where h.id = school;
  update public.subs s set status = 'approved', status_note = null where s.id = sub;
  delete from public.school_reviews r where r.school_id = school and r.message is not null;
  delete from public.sub_reviews r where r.sub_id = sub and r.message is not null;
  alter table public.schools enable trigger user;
  alter table public.subs enable trigger user;
  -- Taking someone off on the website ends every match. This brings them back.
  update public.matches m set status = 'bench', ended_by = null, ended_at = null where (m.school_id = school or m.sub_id = sub) and m.status = 'ended' and m.ended_by = 'team' and m.benched_at is not null;
  delete from public.day_pay d where d.school_id = school and d.sub_id = sub;
  delete from public.covers c where c.teacher_id = teacher or exists (select 1 from public.shifts x where x.cover_id = c.id and x.sub_id = sub and x.day >= today);
  delete from public.alerts a where a.user_id in (kim, sam, ruth);
  if what = 'clear' then return; end if;

  -- Today since three hours ago, tomorrow, the school day after that, and one next week.
  foreach on_day in array array[today, days[1], days[2], days[6]] loop
    first := case when on_day = today then clock - interval '3 hours' else (on_day + time '08:00') at time zone 'America/Chicago' end;
    last := first + interval '7 hours';
    insert into public.covers (school_id, teacher_id, request, part) values (school, teacher, gen_random_uuid(), 'day') returning id into cover;
    insert into public.shifts (cover_id, school_id, teacher_id, day, starts_at, ends_at, status, match_id, sub_id, hourly_rate, booked_at)
    values (cover, school, teacher, on_day, first, last, 'booked', bench, sub, 25, clock - interval '2 days') returning id into shift;
    with asked as (
      insert into public.asks (cover_id, match_id, sub_id, round, status, pace, hourly_rate, asked_at, answer_by, answered_at)
      values (cover, bench, sub, 1, 'yes', 'later', 25, clock - interval '3 days', clock - interval '2 days', clock - interval '2 days') returning id
    )
    insert into public.ask_days (ask_id, shift_id) select asked.id, shift from asked;
    if on_day = today then
      now_shift := shift;
      update public.shift_times t set in_at = first - interval '4 minutes', in_by = 'sub', told_way_at = first where t.shift_id = shift;
    end if;
  end loop;

  if extract(isodow from today) > 5 or first is null then raise exception 'Schools are closed today. Move private.clock() to a weekday, as cover-a-day.sql says.'; end if;

  -- After work, for the moments that are not about right now.
  if what not in ('start', 'stop', 'school') then
    update public.shifts x set starts_at = x.starts_at - interval '4 hours', ends_at = x.ends_at - interval '4 hours' where x.id = now_shift;
    update public.shift_times t set in_at = t.in_at - interval '4 hours', told_way_at = t.told_way_at - interval '4 hours', out_at = clock - interval '5 minutes', went = 'good' where t.shift_id = now_shift;
    perform private.agree(now_shift, clock - interval '7 hours 4 minutes', clock - interval '5 minutes', 'school');
  end if;

  if what in ('sent', 'read', 'answered', 'both', 'stop', 'paused', 'said', 'late', 'covered', 'back') then
    perform pg_temp.as_user(kim);
    perform public.send_report(report, bench, case when what in ('sent', 'read', 'answered', 'both') then 'person' else 'child' end, false, 'Sam shouted at two kids after lunch, and one of them was crying. I was at the door.', now_shift);
  end if;
  if what = 'both' then
    perform pg_temp.as_user(sam);
    perform public.send_report(gen_random_uuid(), bench, 'harass', false, 'The director yelled at me in front of the class.', now_shift);
  end if;
  if what in ('read', 'answered', 'said', 'late') then
    perform pg_temp.as_user(ana);
    perform public.read_report(report);
  end if;
  if what = 'answered' then perform public.decide_report(report, 'none', '{school,sub}', 'Thank you for telling us. We talked with everyone who was there, and we do not need to do more right now. Please tell us if anything changes.'); end if;
  if what = 'question' then
    perform pg_temp.as_user(ana);
    perform public.start_pause(sub, 'Your CPR card looks like it belongs to someone else. Can you tell us about it?');
  end if;
  if what in ('said', 'late') then
    perform pg_temp.as_user(sam);
    perform public.tell_side('I raised my voice because a chair was falling. I went to them right after.');
    perform public.ask_for_call();
  end if;
  if what = 'late' then
    update public.team_pauses p set made_at = made_at - interval '4 days', decide_by = decide_by - interval '4 days', said_at = said_at - interval '3 days', call_at = call_at - interval '3 days' where p.person = sam;
    update public.match_reports r set created_at = created_at - interval '4 days', read_at = read_at - interval '4 days' where r.id = report;
  end if;
  if what = 'covered' then
    select a.id into one from public.asks a join public.ask_days d on d.ask_id = a.id join public.shifts x on x.id = d.shift_id
    join public.subs s on s.id = a.sub_id where s.user_id = ruth and x.day = days[1] and x.school_id = school and a.status = 'waiting';
    if one is null then raise exception 'Ruth was not asked. It is quiet hours in Austin: move private.clock(), as cover-a-day.sql says.'; end if;
    perform pg_temp.as_user(ruth);
    perform public.answer_ask(one, true);
  end if;
  if what = 'back' then
    perform pg_temp.as_user(ana);
    perform public.decide_report(report, 'back', '{school,sub}', 'Thank you for telling us. We looked into it, and Sam can use Subloom again. You can stop working together in the app at any time.', 'Thank you for waiting. We looked into it, and you can use Subloom again.');
  end if;
  if what in ('school', 'school_back') then
    perform pg_temp.as_user(sam);
    perform public.send_report(report, bench, 'place', true, 'The back gate does not close, and it is next to the road.', now_shift);
  end if;
  if what = 'school_back' then
    perform pg_temp.as_user(ana);
    perform public.decide_report(report, 'back', '{school,sub}', 'Thank you for telling us. The gate is fixed, and the school can use Subloom again.', 'Thank you for fixing the gate. You can use Subloom again.');
  end if;

  -- An answer about a sign-up, as the website gives it. The bench stays, so the next moment can start.
  if what in ('more', 'declined', 'off', 'more_school', 'declined_school', 'off_school') then
    alter table public.schools disable trigger user;
  alter table public.subs disable trigger user;
    if what like '%school' then
      update public.schools h set status = case when what = 'more_school' then 'needs_more' else 'declined' end,
        status_note = case what when 'more_school' then 'We could not read your paper. Take a new photo in bright light, with all four corners showing.' when 'declined_school' then 'We could not approve your school. We could not confirm the paper you sent.' else 'We took you off Subloom. We looked into something we were told, and we cannot keep you on. Reply to our email if you think this is wrong.' end
      where h.id = school returning h.id into one;
      insert into public.school_reviews (school_id, decision, message, reasons, checks, emailed_at) select school, h.status, h.status_note, '{}', '{}', now() from public.schools h where h.id = school;
    else
      update public.subs s set status = case when what = 'more' then 'needs_more' else 'declined' end,
        status_note = case what when 'more' then 'We could not match your selfie to your ID. Take a new selfie facing the light, with nothing covering your face.' when 'declined' then 'We could not approve you. Your name came up in a search we do for everyone who works with kids. If it is someone else with your name, reply to our email and we will look again.' else 'We took you off Subloom. We looked into something we were told, and we cannot keep you on. Reply to our email if you think this is wrong.' end
      where s.id = sub;
      insert into public.sub_reviews (sub_id, decision, message, reasons, checks, emailed_at) select sub, s.status, s.status_note, '{}', '{}', now() from public.subs s where s.id = sub;
    end if;
    alter table public.schools enable trigger user;
  alter table public.subs enable trigger user;
  end if;
  -- Phones that are open look again.
  perform realtime.send('{}'::jsonb, 'account', 'person:' || p.who, true) from unnest(array[kim, sam]) as p (who);
end;
$$;
commit;
