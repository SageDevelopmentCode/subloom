-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Kim runs a school in Austin, Ned one next door, and Rio one in El Paso. Ann, Bo, Cy and Di are on benches.
-- Bo asked for quiet until 7:00. Ana is on the team.
create temp table who (name text primary key, id uuid default gen_random_uuid());
insert into who (name) values ('kim'), ('ned'), ('rio'), ('ann'), ('bo'), ('cy'), ('di'), ('ana');
grant select on who to authenticated;
delete from public.subs;
delete from public.schools;
delete from public.alerts;
insert into auth.users (id, email, aud, role, email_confirmed_at) select id, name || '@pgtap.test', 'authenticated', 'authenticated', now() from who;
insert into public.admins (user_id) select id from who where name = 'ana';
update public.profiles p set role = 'school', full_name = initcap(w.name) || ' Alvarez', phone = '+15550100101' from who w where w.id = p.id and w.name in ('kim', 'ned', 'rio');
update public.profiles p set role = 'sub', full_name = initcap(w.name) || ' Lastname', phone = '+15550100102' from who w where w.id = p.id and w.name in ('ann', 'bo', 'cy', 'di');
insert into public.schools (owner_id, name, street, city, state, zip, kid_count, age_min, age_max, teaching_styles, status)
select id, initcap(name) || ' School', '1 Secret Street', 'Austin', 'TX', case when name = 'rio' then '79901' else '78702' end, '1-10', 4, 11, '{projects}', 'approved'
from who where name in ('kim', 'ned', 'rio');
insert into public.subs (user_id, zip, state, experience, age_groups, training, free_mornings, free_afternoons, miles, hourly_rate, early_alerts, status, submitted_at)
select id, '78701', 'TX', '{teacher}', '{6-7}', '{cpr}', '{mon,tue,wed,thu,fri}', '{mon,tue,wed,thu,fri}', 20, 25, name <> 'bo', 'approved', now()
from who where name in ('ann', 'bo', 'cy', 'di');

-- The clock of the tests. Everything below happens in the week of Monday, March 1, 2027.
create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as $$ select coalesce(nullif(current_setting('test.clock', true), '')::timestamptz, now()); $$;
create function pg_temp.at(moment text, zone text default 'America/Chicago') returns void language sql as $$
  select set_config('test.clock', (moment::timestamp at time zone zone)::text, true);
$$;
create function pg_temp.sign_in(who_name text) returns void language plpgsql security definer as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', (select id from who where name = who_name), 'role', 'authenticated', 'aal', 'aal1')::text, true);
end;
$$;
create function pg_temp.person(who_name text) returns uuid language sql security definer as $$ select id from who where name = who_name; $$;
create function pg_temp.school(who_name text) returns uuid language sql security definer as $$ select id from public.schools where owner_id = pg_temp.person(who_name); $$;
create function pg_temp.sub(who_name text) returns uuid language sql security definer as $$ select id from public.subs where user_id = pg_temp.person(who_name); $$;
create function pg_temp.match(school_name text, sub_name text) returns uuid language sql security definer as $$
  select id from public.matches where school_id = pg_temp.school(school_name) and sub_id = pg_temp.sub(sub_name) and status = 'bench';
$$;
create function pg_temp.bench(school_name text, sub_name text, place integer) returns void language sql security definer as $$
  insert into public.matches (school_id, sub_id, days, reasons, message, hourly_rate, status, answered_at, benched_at, check_company, check_finished_on, check_ordered_at, check_saved_at, hire_list_at, hire_papers_at, hire_pay_at)
  values (pg_temp.school(school_name), pg_temp.sub(sub_name), '{mon}', '{same_day}', 'Hi there', 25, 'bench', now(), '2027-01-01'::timestamptz + place * interval '1 hour', 'Checkr', '2026-12-01', now(), now(), now(), now(), now());
$$;
select pg_temp.bench('kim', 'ann', 1), pg_temp.bench('kim', 'bo', 2), pg_temp.bench('kim', 'cy', 3), pg_temp.bench('ned', 'ann', 1), pg_temp.bench('ned', 'di', 2), pg_temp.bench('rio', 'di', 1);
-- What the job does each minute, without saving in between.
create function pg_temp.minute() returns void language sql security definer as $$ select private.tend_cover(c.id) from public.covers c order by c.created_at; $$;
create function pg_temp.teacher(school_name text) returns uuid language sql security definer as $$ select id from public.teachers where school_id = pg_temp.school(school_name) order by name desc limit 1; $$;
create function pg_temp.shift(school_name text, on_day date) returns uuid language sql security definer as $$
  select id from public.shifts where school_id = pg_temp.school(school_name) and day = on_day order by created_at desc, (status <> 'cancelled') desc limit 1;
$$;
create function pg_temp.status(school_name text, on_day date) returns text language sql security definer as $$ select status from public.shifts where id = pg_temp.shift(school_name, on_day); $$;
-- "ann:passed bo:waiting", in the order they were asked.
create function pg_temp.asked(school_name text, on_day date) returns text language sql security definer as $$
  select string_agg(w.name || ':' || a.status, ' ' order by a.asked_at, a.status, w.name)
  from public.asks a join public.ask_days d on d.ask_id = a.id join public.subs s on s.id = a.sub_id join who w on w.id = s.user_id
  where d.shift_id = pg_temp.shift(school_name, on_day);
$$;
create function pg_temp.ask_of(sub_name text, school_name text) returns uuid language sql security definer as $$
  select a.id from public.asks a join public.covers c on c.id = a.cover_id where a.sub_id = pg_temp.sub(sub_name) and c.school_id = pg_temp.school(school_name) order by a.asked_at desc, a.status = 'waiting' desc limit 1;
$$;
create function pg_temp.alerts(who_name text) returns text[] language sql security definer as $$ select array(select title from public.alerts where user_id = pg_temp.person(who_name) order by created_at, title); $$;
create function pg_temp.forget() returns void language sql security definer as $$ delete from public.covers; delete from public.alerts; $$;
create function pg_temp.out(school_name text, days date[], part text default 'day') returns void language plpgsql as $$
begin
  perform pg_temp.sign_in(school_name);
  perform public.ask_bench(gen_random_uuid(), array[pg_temp.teacher(school_name)], days, part);
end;
$$;

-- Who may do any of this
set local role authenticated;
select pg_temp.sign_in('ann');
select throws_ok('select * from public.shifts', '42501', null, 'nobody reads the days directly');
select throws_ok('select * from public.teacher_kids', '42501', null, 'or what a plan says about kids');
select throws_ok('select * from public.alerts', '42501', null, 'or the alerts');
select throws_ok('select * from public.devices', '42501', null, 'or the phones');
select throws_ok($$select private.move_on(gen_random_uuid())$$, '42501', null, 'the helpers are out of reach');
select throws_ok($$select * from public.take_alerts()$$, '42501', null, 'and so is what gets sent');
select throws_ok($$select public.ask_bench(gen_random_uuid(), '{}', '{2027-03-01}', 'day')$$, '42501', null, 'a sub asks nobody');
select throws_ok($$select public.save_teacher(gen_random_uuid(), 'X', null, '08:00', '15:00')$$, '42501', null, 'or adds a teacher');

-- Teachers and plans
select pg_temp.at('2027-03-01 06:00');
select pg_temp.sign_in('kim');
create temp table made as select gen_random_uuid() as rivera, gen_random_uuid() as ortiz;
select public.save_teacher((select rivera from made), ' Ms. Rivera ', 'Maple Room', '08:00', '15:00');
select public.save_teacher((select rivera from made), 'Ms. Rivera', 'Maple Room', '08:00', '15:00');
select is(jsonb_array_length(public.my_teachers()), 1, 'saving twice adds one teacher');
select is(public.my_teachers() -> 0 ->> 'name', 'Ms. Rivera', 'with the spaces gone');
select throws_ok($$select public.save_teacher(gen_random_uuid(), 'X', null, '08:00', '08:30')$$, '23514', null, 'a day is at least an hour');
select lives_ok($$select public.save_plan((select rivera from made), '[{"at":"09:00","what":"Math"},{"at":"08:30","what":" Circle "},{"at":"10:00","what":" "}]', 'Side door. Ask for Kim.', 'Keys in the desk', 'Call Kim', 'Leo: peanuts', 'Leo: Grandma')$$, 'Kim saves a plan');
select is(public.my_teachers() -> 0 -> 'plan' -> 'steps', '[{"at": "08:30", "what": "Circle"}, {"at": "09:00", "what": "Math"}]'::jsonb, 'in order, without the empty step');
select pg_temp.sign_in('ned');
select is(public.my_teachers(), '[]', 'another school sees nothing');
select throws_ok($$select public.save_plan((select rivera from made), '[]', null, null, null, null, null)$$, 'P0001', 'There is no such teacher.', 'or changes it');
select public.save_teacher((select rivera from made), 'Taken', null, '08:00', '15:00');
select pg_temp.sign_in('kim');
select is(public.my_teachers() -> 0 ->> 'name', 'Ms. Rivera', 'also not by guessing its id');
select pg_temp.sign_in('ned');
select public.save_teacher(gen_random_uuid(), 'Mr. Web', null, '08:00', '15:00');
select pg_temp.sign_in('rio');
select public.save_teacher(gen_random_uuid(), 'Ms. Paz', null, '08:00', '15:00');

-- Before asking
select pg_temp.sign_in('kim');
select is(public.who_can((select rivera from made), '{2027-03-01}', 'day') -> 'line', jsonb_build_array(
  jsonb_build_object('match_id', pg_temp.match('kim', 'ann'), 'state', 'ok'), jsonb_build_object('match_id', pg_temp.match('kim', 'bo'), 'state', 'asleep'),
  jsonb_build_object('match_id', pg_temp.match('kim', 'cy'), 'state', 'ok')), 'the order is who joined first, and Bo is asleep');
select throws_ok($$select pg_temp.out('kim', '{2027-03-06}')$$, 'P0001', 'That day can not be asked for.', 'not on a Saturday');
select throws_ok($$select pg_temp.out('kim', '{2027-02-26}')$$, 'P0001', 'That day can not be asked for.', 'or in the past');
select throws_ok($$select pg_temp.out('kim', '{}')$$, 'P0001', 'Something is missing.', 'or on no day');

-- Today, one by one
create temp table once as select gen_random_uuid() as id;
select public.ask_bench((select id from once), array[(select rivera from made)], '{2027-03-01}', 'day');
select public.ask_bench((select id from once), array[(select rivera from made)], '{2027-03-01}', 'day');
select is(pg_temp.asked('kim', '2027-03-01'), 'ann:waiting', 'the first one is asked, once');
select throws_ok($$select pg_temp.out('kim', '{2027-03-01}')$$, 'P0001', 'This teacher is already out that day.', 'one sub for a teacher on a day');
select is((public.my_days() -> 'days' -> 0 -> 'line' -> 0 ->> 'answer_by')::timestamptz, private_time.t, 'for ten minutes') from (select '2027-03-01 06:10 America/Chicago'::timestamptz as t) as private_time;
select is((select string_agg(l ->> 'state', ' ') from jsonb_array_elements(public.my_days() -> 'days' -> 0 -> 'line') as l), 'waiting later next', 'Kim sees who is next, and who is later');
select is(pg_temp.alerts('ann'), '{Can you cover today?}', 'Ann gets an alert');
reset role;
select is((select body from public.alerts), 'Kim School. 8:00 to 3:00. Answer by 6:10.', 'with what matters, and never the pay');
select unalike((select string_agg(title || body, ' ') from public.alerts), '%Rivera%', 'and never the teacher');
set local role authenticated;
select pg_temp.sign_in('ann');
select is(public.my_days() -> 'asks' -> 0 -> 'steps', '["Circle", "Math"]'::jsonb, 'Ann sees what the day is about');
select unalike(public.my_days()::text, '%Secret%', 'not the address');
select unalike(public.my_days()::text, '%Rivera%', 'not the teacher');
select unalike(public.my_days()::text, '%Side door%', 'not the door');
select unalike(public.my_days()::text, '%peanuts%', 'and nothing about kids');
select is(public.day_plan(pg_temp.shift('kim', '2027-03-01')), null, 'the plan is closed');
select pg_temp.sign_in('cy');
select throws_ok($$select public.answer_ask(pg_temp.ask_of('ann', 'kim'), true)$$, 'P0001', 'There is no such request.', 'nobody answers for Ann');

-- On hold: nobody else asks for those hours
select pg_temp.out('ned', '{2027-03-01}');
select is(pg_temp.asked('ned', '2027-03-01'), 'di:waiting', 'Ned skips Ann, who is on hold for Kim');
select is((select l ->> 'state' from jsonb_array_elements(public.my_days() -> 'days' -> 0 -> 'line') as l where l ->> 'match_id' = pg_temp.match('ned', 'ann')::text), 'later', 'and is not told why');

-- No answer, and a pass
select pg_temp.at('2027-03-01 06:09');
select pg_temp.minute();
select is(pg_temp.asked('kim', '2027-03-01'), 'ann:waiting', 'nine minutes is not ten');
select pg_temp.at('2027-03-01 06:10');
select pg_temp.minute();
select is(pg_temp.asked('kim', '2027-03-01'), 'ann:no_answer cy:waiting', 'then it is Cy, because Bo is asleep');
select pg_temp.sign_in('cy');
select is(public.answer_ask(pg_temp.ask_of('cy', 'kim'), false), 'passed', 'Cy passes');
select is(public.answer_ask(pg_temp.ask_of('cy', 'kim'), false), 'passed', 'twice is fine');
select is(pg_temp.status('kim', '2027-03-01'), 'asking', 'it is not over, because Bo wakes up at seven');
select pg_temp.at('2027-03-01 06:59');
select pg_temp.minute();
select is(pg_temp.asked('kim', '2027-03-01'), 'ann:no_answer cy:passed', 'nobody wakes Bo');
select pg_temp.at('2027-03-01 07:00');
select pg_temp.minute();
select is(pg_temp.asked('kim', '2027-03-01'), 'ann:no_answer cy:passed bo:waiting', 'seven is seven');

-- A late yes still works while the day is open
select pg_temp.sign_in('ann');
select is(public.answer_ask(pg_temp.ask_of('ann', 'kim'), true), 'yes', 'Ann says yes after all');
select is(public.answer_ask(pg_temp.ask_of('ann', 'kim'), true), 'yes', 'and again, after a lost connection');
reset role;
select isnt((select private.sub_view(u.id, h.id, true) -> 'days_off' from public.subs u, public.schools h where u.user_id = (select id from who where name = 'ann') and h.name = 'Ned School'), '[]', 'another school sees that day as not free');
select is((select private.sub_view(u.id, h.id, true) -> 'days_off' from public.subs u, public.schools h where u.user_id = (select id from who where name = 'ann') and h.name = 'Kim School'), '[]', 'and Kim, who booked it, does not');
select pg_temp.sign_in('ann');
select is(pg_temp.status('kim', '2027-03-01'), 'booked', 'the day is covered');
select is(pg_temp.alerts('kim'), '{Your day is covered!}', 'Kim hears it once');
select pg_temp.sign_in('bo');
select is(public.answer_ask(pg_temp.ask_of('bo', 'kim'), true), 'closed', 'Bo is too late');
select is(public.my_days() -> 'asks' -> 0 ->> 'why', 'covered', 'and hears why');
select is(public.my_days() -> 'days', '[]'::jsonb, 'without a day');
select pg_temp.sign_in('ann');
select is(public.day_plan(pg_temp.shift('kim', '2027-03-01')) ->> 'arrive', 'Side door. Ask for Kim.', 'the plan is open for Ann');
select unalike(public.day_plan(pg_temp.shift('kim', '2027-03-01'))::text, '%peanuts%', 'without the kids');
select is((public.day_plan(pg_temp.shift('kim', '2027-03-01')) ->> 'has_kids')::boolean, true, 'but it says there is more');
reset role;
select is((select string_agg(step ->> 'what', ' ') from jsonb_array_elements(private.steps_during('[{"at": "08:30", "what": "Circle"}, {"at": "09:00", "what": "Math"}, {"at": "10:15", "what": "Snack"}, {"at": "12:00", "what": "Lunch"}]',
  '2027-03-01 15:30:00Z', '2027-03-01 18:00:00Z', 'America/Chicago')) step), 'Math Snack', 'a plan shows what falls in the hours of the job');
set local role authenticated;
select pg_temp.sign_in('di');
select is(public.day_plan(pg_temp.shift('kim', '2027-03-01')), null, 'and closed for everyone else');
select pg_temp.sign_in('ned');
select is(public.who_can(pg_temp.teacher('ned'), '{2027-03-01}', 'day') -> 'line' -> 0 ->> 'state', 'busy', 'Ned only learns that Ann is not free');
select throws_ok($$select public.cancel_day(pg_temp.shift('kim', '2027-03-01'))$$, 'P0001', 'There is no such day.', 'and can not cancel for Kim');

-- Ann can't come
select pg_temp.sign_in('ann');
select throws_ok($$select public.set_day('2027-03-01', false)$$, 'P0001', null, 'a day far from now is closed for the calendar');
select lives_ok($$select public.back_out(pg_temp.shift('kim', '2027-03-01'))$$, 'Ann can not come');
select lives_ok($$select public.back_out(pg_temp.shift('kim', '2027-03-01'))$$, 'twice is fine');
select is(pg_temp.status('kim', '2027-03-01'), 'asking', 'the day is open again');
select is(pg_temp.alerts('kim'), '{"Ann cannot come today","Your day is covered!"}', 'Kim hears it at once');
select is(pg_temp.asked('kim', '2027-03-01'), 'ann:yes cy:passed bo:closed bo:waiting', 'and Bo, who never got to answer, is asked again');
select pg_temp.sign_in('ned');
select is(public.who_can(pg_temp.teacher('ned'), '{2027-03-01}', 'day') -> 'line' -> 0 ->> 'state', 'busy', 'nobody else gets those hours');
select pg_temp.sign_in('kim');
select is(public.my_days() -> 'days' -> 0 -> 'line' -> 0 ->> 'state', 'out', 'Kim sees who can not come');

-- Nobody
select pg_temp.sign_in('bo');
select public.answer_ask(pg_temp.ask_of('bo', 'kim'), false);
select is(pg_temp.status('kim', '2027-03-01'), 'nobody', 'nobody is left');
select is((pg_temp.alerts('kim'))[2], 'No one can cover today', 'Kim hears that too');
select pg_temp.at('2027-03-01 07:04');
select pg_temp.minute();
select is(cardinality(pg_temp.alerts('kim')), 3, 'not again after four minutes');
select pg_temp.at('2027-03-01 07:05');
select pg_temp.minute(), pg_temp.minute();
select is((pg_temp.alerts('kim'))[4], 'Still no one for today', 'but after five');
select is(cardinality(pg_temp.alerts('kim')), 4, 'once');
select pg_temp.sign_in('kim');
select throws_ok($$select public.ask_again(pg_temp.shift('kim', '2027-03-01'), 500)$$, '23514', null, 'pay has a limit');
select lives_ok($$select public.ask_again(pg_temp.shift('kim', '2027-03-01'), 30)$$, 'Kim offers $30');
select is((select count(*)::integer from jsonb_array_elements(public.my_days() -> 'days' -> 0 -> 'line') as l where l ->> 'state' = 'waiting'), 2, 'with less than an hour left, both are asked at once');
select unalike((select string_agg(l ->> 'name', ' ') from jsonb_array_elements(public.my_days() -> 'days' -> 0 -> 'line') as l), '%Ann%', 'and not Ann, who can not come');
select pg_temp.sign_in('cy');
select is((public.my_days() -> 'asks' -> 0 ->> 'rate')::integer, 30, 'for $30');
select is((select count(*)::integer from jsonb_array_elements(public.my_days() -> 'asks')), 1, 'without the request before it');
reset role;
create temp table older as select a.id from public.asks a where a.sub_id = pg_temp.sub('cy') order by a.asked_at limit 1;
grant select on older to authenticated;
set local role authenticated;
select is(public.answer_ask((select id from older), true), 'closed', 'which nobody can say yes to at the old pay');
select is(public.answer_ask(pg_temp.ask_of('cy', 'kim'), false), 'passed', 'Cy passes');
select is(public.my_days() -> 'asks' -> 0 ->> 'status', 'passed', 'still sees it');
select is(public.answer_ask(pg_temp.ask_of('cy', 'kim'), true), 'yes', 'and changes their mind before Bo answers');
select pg_temp.sign_in('bo');
select is(public.answer_ask(pg_temp.ask_of('bo', 'kim'), true), 'closed', 'and Bo is not');

-- The school doesn't need anyone
select pg_temp.sign_in('kim');
select lives_ok($$select public.cancel_day(pg_temp.shift('kim', '2027-03-01'))$$, 'Kim cancels');
select is((pg_temp.alerts('cy'))[cardinality(pg_temp.alerts('cy'))], 'Your shift today is off', 'Cy hears it');
select pg_temp.sign_in('cy');
select is(public.my_days() -> 'days' -> 0 ->> 'status', 'cancelled', 'and sees it');
select is(public.day_plan(pg_temp.shift('kim', '2027-03-01')), null, 'and the plan is closed');
select is(public.answer_ask(pg_temp.ask_of('bo', 'kim'), true), 'closed', 'nobody can say yes to a day that is off')
  from (select pg_temp.sign_in('bo')) as signed;

-- Tomorrow, over the night
select pg_temp.forget();
select pg_temp.at('2027-03-01 20:30');
select pg_temp.out('kim', '{2027-03-02}');
select is((public.my_days() -> 'days' -> 0 -> 'line' -> 0 ->> 'answer_by')::timestamptz, '2027-03-02 05:40 America/Chicago'::timestamptz, 'an hour would be after nine, so Ann has until the morning');
select pg_temp.at('2027-03-02 05:29');
select pg_temp.minute();
select is(pg_temp.asked('kim', '2027-03-02'), 'ann:waiting', 'the night is quiet');
select pg_temp.at('2027-03-02 05:40');
select pg_temp.minute();
select is(pg_temp.asked('kim', '2027-03-02'), 'ann:no_answer cy:waiting', 'and in the morning it goes on, ten minutes each');
select is((public.my_days() -> 'days' -> 0 -> 'line' -> 1 ->> 'answer_by')::timestamptz, '2027-03-02 05:50 America/Chicago'::timestamptz, 'as for any same day');
select pg_temp.forget();
select pg_temp.at('2027-03-01 21:00');
select pg_temp.out('kim', '{2027-03-02}');
select is(pg_temp.asked('kim', '2027-03-02'), null, 'nobody is asked after nine');
select is(pg_temp.status('kim', '2027-03-02'), 'asking', 'but it is not over');
select is((public.my_days() -> 'days' -> 0 ->> 'quiet_until')::timestamptz, '2027-03-02 05:30 America/Chicago'::timestamptz, 'and Kim sees when it starts');
select pg_temp.forget();
select pg_temp.at('2027-03-01 10:00');
select pg_temp.out('kim', '{2027-03-02}');
select is((public.my_days() -> 'days' -> 0 -> 'line' -> 0 ->> 'answer_by')::timestamptz, '2027-03-01 11:00 America/Chicago'::timestamptz, 'one hour for tomorrow');
select pg_temp.forget();
select pg_temp.out('kim', '{2027-03-04}');
select is((public.my_days() -> 'days' -> 0 -> 'line' -> 0 ->> 'answer_by')::timestamptz, '2027-03-02 10:00 America/Chicago'::timestamptz, 'one day for later');
select is(pg_temp.alerts('ann'), '{"Can you cover Thu, Mar 4?"}', 'and the alert says which day');

-- Planned days: several schools may ask, and the first yes closes the others
select pg_temp.out('ned', '{2027-03-04}');
select is(pg_temp.asked('ned', '2027-03-04'), 'ann:waiting', 'Ann can hear from two schools about a later day');
select pg_temp.sign_in('ann');
select is(public.answer_ask(pg_temp.ask_of('ann', 'kim'), true), 'yes', 'Ann picks Kim');
select is(public.answer_ask(pg_temp.ask_of('ann', 'ned'), true), 'closed', 'so Ned''s is closed');
select is((select one ->> 'why' from jsonb_array_elements(public.my_days() -> 'asks') as one where one ->> 'status' = 'closed'), 'busy', 'because Ann is busy');
select pg_temp.minute();
select is(pg_temp.asked('ned', '2027-03-04'), 'ann:closed di:waiting', 'and Ned''s next one is asked');

-- Half days and travel
select pg_temp.forget();
select pg_temp.out('kim', '{2027-03-04}', 'morning');
select pg_temp.sign_in('ann');
select public.answer_ask(pg_temp.ask_of('ann', 'kim'), true);
select is((select ends_at - starts_at from (select (d ->> 'starts_at')::timestamptz as starts_at, (d ->> 'ends_at')::timestamptz as ends_at from jsonb_array_elements(public.my_days() -> 'days') as d) as l), interval '4 hours', 'a morning ends at noon');
select pg_temp.sign_in('ned');
select is(public.who_can(pg_temp.teacher('ned'), '{2027-03-04}', 'afternoon') -> 'line' -> 0 ->> 'state', 'busy', 'no time to travel to the afternoon');
select pg_temp.sign_in('kim');
select public.save_teacher((select ortiz from made), 'Mr. Ortiz', 'Oak Room', '12:00', '15:00');
select is(public.who_can((select ortiz from made), '{2027-03-04}', 'day') -> 'line' -> 0 ->> 'state', 'ok', 'none is needed in the same school');
reset role;
update public.teachers set starts = '12:30' where school_id = pg_temp.school('ned');
set local role authenticated;
select pg_temp.sign_in('ned');
select is(public.who_can(pg_temp.teacher('ned'), '{2027-03-04}', 'day') -> 'line' -> 0 ->> 'state', 'ok', 'half an hour is enough');
reset role;
update public.teachers set starts = '08:00' where school_id = pg_temp.school('ned');
update public.subs set free_afternoons = '{}' where id = pg_temp.sub('cy');
set local role authenticated;
select pg_temp.sign_in('kim');
select is(public.who_can((select rivera from made), '{2027-03-05}', 'morning') -> 'line' -> 2 ->> 'state', 'ok', 'someone who only does mornings can do a morning');
select is(public.who_can((select rivera from made), '{2027-03-05}', 'day') -> 'line' -> 2 ->> 'state', 'busy', 'and not a whole day');

-- Who is never asked
reset role;
update public.subs set free_afternoons = free_mornings where id = pg_temp.sub('cy');
insert into public.sub_days (sub_id, day, free) values (pg_temp.sub('cy'), '2027-03-05', false);
update public.subs set paused_at = now() where id = pg_temp.sub('bo');
update public.matches set check_finished_on = '2026-03-05' where id = pg_temp.match('kim', 'ann');
set local role authenticated;
select pg_temp.sign_in('kim');
select is((select string_agg(l ->> 'state', ' ') from jsonb_array_elements(public.who_can((select rivera from made), '{2027-03-05}', 'day') -> 'line') as l), 'check away busy', 'a check that runs out on the day, a break, and a day off');
select is(public.who_can((select rivera from made), '{2027-03-04}', 'day') -> 'line' -> 0 ->> 'state', 'busy', 'the day before it still counts, only Ann is booked');
select pg_temp.out('kim', '{2027-03-05}');
select is(pg_temp.status('kim', '2027-03-05'), 'nobody', 'with nobody to ask, Kim hears it right away');
select is((select count(*)::integer from jsonb_array_elements(public.my_days() -> 'days') as d where d ->> 'day' = '2027-03-05' and jsonb_array_length(d -> 'line') = 0), 1, 'and nobody was asked');
reset role;
update public.matches set check_finished_on = '2026-12-01' where id = pg_temp.match('kim', 'ann');
update public.subs set paused_at = null where id = pg_temp.sub('bo');
delete from public.sub_days;
set local role authenticated;
select lives_ok($$select public.use_plan_b(pg_temp.shift('kim', '2027-03-05'), 'join')$$, 'Kim joins two rooms');
select lives_ok($$select public.use_plan_b(pg_temp.shift('kim', '2027-03-05'), 'join')$$, 'twice is fine');
select is(pg_temp.status('kim', '2027-03-05'), 'handled', 'and that is that');

-- The order the school set
select pg_temp.forget();
select public.set_call_order(jsonb_build_object('fri', jsonb_build_array(pg_temp.match('kim', 'cy'), pg_temp.match('kim', 'ann'))));
select pg_temp.out('kim', '{2027-03-05}');
select is((select string_agg(split_part(l ->> 'name', ' ', 1), ' ') from jsonb_array_elements(public.my_days() -> 'days' -> 0 -> 'line') as l), 'Cy Ann Bo', 'Cy first on Fridays, and whoever is not in it last');
-- A break while they are asked
select pg_temp.sign_in('cy');
select public.pause_me(true);
select is(pg_temp.asked('kim', '2027-03-05'), 'cy:closed ann:waiting', 'Cy takes a break, so Ann is asked');
select pg_temp.sign_in('kim');
select public.pause_sub(pg_temp.match('kim', 'ann'), true);
select is(pg_temp.asked('kim', '2027-03-05'), 'ann:closed cy:closed bo:waiting', 'the school pauses Ann, so Bo is');
select public.pause_sub(pg_temp.match('kim', 'ann'), false);
select pg_temp.sign_in('cy');
select public.pause_me(false);

-- Several days: one sub for all of them, or else one by one
select pg_temp.forget();
select pg_temp.out('kim', '{2027-03-03,2027-03-04}');
select is(pg_temp.asked('kim', '2027-03-03'), 'ann:waiting', 'Ann is asked for both');
select is(pg_temp.asked('kim', '2027-03-04'), 'ann:waiting', 'in one request');
select is(pg_temp.alerts('ann'), '{"Can you cover 2 days?"}', 'and one alert');
select pg_temp.sign_in('ann');
select public.answer_ask(pg_temp.ask_of('ann', 'kim'), false);
select pg_temp.sign_in('bo');
select public.answer_ask(pg_temp.ask_of('bo', 'kim'), false);
select pg_temp.sign_in('cy');
select public.answer_ask(pg_temp.ask_of('cy', 'kim'), false);
select is((select count(*)::integer from jsonb_array_elements(public.my_days() -> 'asks') as one where one ->> 'status' = 'waiting'), 0, 'Cy has no question left');
select pg_temp.sign_in('kim');
select is((select string_agg(split_part(l ->> 'name', ' ', 1), ' ') from jsonb_array_elements(public.my_days() -> 'days') as d, jsonb_array_elements(d -> 'line') as l where l ->> 'state' = 'waiting'), 'Ann Bo', 'then each day is asked by itself, one question per sub');
select pg_temp.sign_in('ann');
select is(public.answer_ask(pg_temp.ask_of('ann', 'kim'), true), 'yes', 'Ann can do Wednesday');
select is(pg_temp.status('kim', '2027-03-04'), 'asking', 'and Thursday is still open');
select pg_temp.sign_in('kim');
select public.cancel_day(pg_temp.shift('kim', '2027-03-04'));
select pg_temp.sign_in('bo');
select is(public.answer_ask(pg_temp.ask_of('bo', 'kim'), true), 'closed', 'until Kim cancels it');
select is((select one ->> 'why' from jsonb_array_elements(public.my_days() -> 'asks') as one where one ->> 'id' = pg_temp.ask_of('bo', 'kim')::text), 'cancelled', 'and Bo hears that');

-- Someone leaves the bench with a booked day
select pg_temp.sign_in('kim');
select public.end_match(pg_temp.match('kim', 'ann'));
select is(pg_temp.status('kim', '2027-03-03'), 'asking', 'a day whose sub is taken off opens again');
select is((pg_temp.alerts('ann'))[cardinality(pg_temp.alerts('ann'))], 'Your shift Wed, Mar 3 is off', 'and Ann hears it');
reset role;
select pg_temp.bench('kim', 'ann', 1);

-- Somebody deletes their account
select pg_temp.forget();
set local role authenticated;
select pg_temp.out('ned', '{2027-03-04}');
select pg_temp.sign_in('ann');
select public.answer_ask(pg_temp.ask_of('ann', 'ned'), true);
reset role;
delete from auth.users where id = pg_temp.person('ann');
select is(pg_temp.status('ned', '2027-03-04'), 'asking', 'their day opens again');
select is(pg_temp.asked('ned', '2027-03-04'), 'di:waiting', 'and the next one is asked');
select is(cardinality(pg_temp.alerts('ned')), 2, 'Ned heard about the yes and the end of it');
set local role authenticated;
select pg_temp.sign_in('di');
select public.answer_ask(pg_temp.ask_of('di', 'ned'), true);
reset role;
delete from auth.users where id = pg_temp.person('ned');
select is((pg_temp.alerts('di'))[cardinality(pg_temp.alerts('di'))], 'Your shift Thu, Mar 4 is off', 'a school that leaves tells its sub');

-- The team takes a school off
set local role authenticated;
select pg_temp.at('2027-03-01 10:00', 'America/Denver');
select pg_temp.out('rio', '{2027-03-04}');
select pg_temp.sign_in('di');
select public.answer_ask(pg_temp.ask_of('di', 'rio'), true);
reset role;
update public.schools set status = 'declined' where id = pg_temp.school('rio');
select is(pg_temp.status('rio', '2027-03-04'), 'cancelled', 'its days are off');
update public.schools set status = 'approved' where id = pg_temp.school('rio');

-- El Paso is an hour behind
select pg_temp.forget();
select pg_temp.bench('rio', 'di', 1);
set local role authenticated;
select pg_temp.at('2027-03-01 05:29', 'America/Denver');
select pg_temp.out('rio', '{2027-03-01}');
select is(pg_temp.asked('rio', '2027-03-01'), null, 'at 6:29 in Austin it is still quiet in El Paso');
select pg_temp.at('2027-03-01 05:30', 'America/Denver');
select pg_temp.minute();
select is(pg_temp.asked('rio', '2027-03-01'), 'di:waiting', 'and an hour later than in Austin it starts');
select is((public.my_days() -> 'days' -> 0 ->> 'starts_at')::timestamptz, '2027-03-01 15:00+00'::timestamptz, 'eight there is nine in Austin');
select is((public.my_days() -> 'days' -> 0 ->> 'offset')::integer, -420, 'and the phone knows');
reset role;
select is(private.zone_of('79830'), 'America/Chicago', 'Alpine is not on El Paso time');
select is(private.zone_of('79835-1234'), 'America/Denver', 'Canutillo is');

-- The clock change on March 14
select pg_temp.forget();
set local role authenticated;
select pg_temp.at('2027-03-12 10:00');
select pg_temp.out('kim', '{2027-03-12,2027-03-15}');
select is((select array_agg((d ->> 'offset')::integer order by d ->> 'day') from jsonb_array_elements(public.my_days() -> 'days') as d), '{-360,-300}', 'eight is eight on both sides of it');

-- A day that is already going
select pg_temp.forget();
select pg_temp.at('2027-03-02 09:07');
select pg_temp.out('kim', '{2027-03-02}');
select is((public.my_days() -> 'days' -> 0 ->> 'starts_at')::timestamptz, '2027-03-02 09:15 America/Chicago'::timestamptz, 'it starts at the next quarter of an hour');
select is((select count(*)::integer from jsonb_array_elements(public.my_days() -> 'days' -> 0 -> 'line') as l where l ->> 'state' = 'waiting'), 2, 'and everyone is asked at once');
select pg_temp.forget();
select pg_temp.at('2027-03-02 14:45');
select throws_ok($$select pg_temp.out('kim', '{2027-03-02}')$$, 'P0001', 'That day is over.', 'the last quarter is too late');

-- A teacher with an open day stays
select pg_temp.at('2027-03-02 10:00');
select pg_temp.out('kim', '{2027-03-04}');
select throws_ok($$select public.remove_teacher((select rivera from made))$$, 'P0001', 'This teacher has a day that is still open.', 'a teacher with an open day stays');
select public.cancel_day(pg_temp.shift('kim', '2027-03-04'));
select lives_ok($$select public.remove_teacher((select rivera from made))$$, 'and can go after that');
reset role;
select is((select count(*)::integer from public.teacher_kids), 0, 'with everything about the kids');

-- Never two at the same time, whatever happens above
insert into public.covers (id, school_id, teacher_id, request, part) select '00000000-0000-0000-0000-0000000000c1', pg_temp.school('kim'), id, gen_random_uuid(), 'day' from public.teachers where name = 'Mr. Ortiz';
insert into public.shifts (cover_id, school_id, teacher_id, day, starts_at, ends_at, status, sub_id)
select c.id, c.school_id, c.teacher_id, '2027-03-08', '2027-03-08 14:00+00', '2027-03-08 18:00+00', 'booked', pg_temp.sub('cy') from public.covers c where c.id = '00000000-0000-0000-0000-0000000000c1';
select throws_ok($$insert into public.shifts (cover_id, school_id, teacher_id, day, starts_at, ends_at, status, sub_id)
  select c.id, c.school_id, c.teacher_id, '2027-03-09', '2027-03-08 17:00+00', '2027-03-08 20:00+00', 'booked', pg_temp.sub('cy') from public.covers c where c.id = '00000000-0000-0000-0000-0000000000c1'$$,
  '23P01', null, 'the table itself refuses it');

-- Phones and sending
set local role authenticated;
select pg_temp.sign_in('cy');
select public.save_device('ExponentPushToken[one]', 'ios'), public.save_device('ExponentPushToken[one]', 'ios');
select pg_temp.sign_in('bo');
select public.save_device('ExponentPushToken[one]', 'ios');
reset role;
select is((select user_id from public.devices), pg_temp.person('bo'), 'a phone belongs to whoever signed in last');
set local role authenticated;
select pg_temp.sign_in('cy');
select public.forget_device('ExponentPushToken[one]');
reset role;
select is((select count(*)::integer from public.devices), 1, 'and only they can take it off');
delete from public.alerts;
select private.alert(pg_temp.person('bo'), 'ask', 'Hi', 'There', '/days', true, private.clock() + interval '1 hour'), private.alert(pg_temp.person('cy'), 'ask', 'Old', 'News', '/days', true, private.clock() - interval '1 minute');
select results_eq('select title, tokens, to_email, to_name from public.take_alerts()', $$values ('Hi', '{ExponentPushToken[one]}'::text[], 'bo@pgtap.test', 'Bo')$$, 'what is still worth sending is sent');
select is_empty('select * from public.take_alerts()', 'and nobody else takes it for two minutes');
select set_config('test.clock', (private.clock() + interval '3 minutes')::text, true);
select is((select tries from public.take_alerts()), 2::smallint, 'then it is tried again');
select public.alerts_sent(array(select id from public.alerts where title = 'Hi'), '[{"id": "t1", "token": "ExponentPushToken[one]"}]');
select set_config('test.clock', (private.clock() + interval '3 minutes')::text, true);
select is_empty('select * from public.take_alerts()', 'until it went');
select is_empty('select * from public.take_tickets()', 'a ticket is too new to ask about');
update private.push_tickets set created_at = now() - interval '20 minutes';
select results_eq('select token from public.take_tickets()', $$values ('ExponentPushToken[one]')$$, 'and later it is not');
select public.drop_devices('{ExponentPushToken[one]}');
select is((select count(*)::integer from public.devices), 0, 'a phone that is gone is forgotten');

select * from finish();
rollback;
