-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Kim runs a school in Austin and Rio one in El Paso, an hour behind. Ann and Bo are on both benches. Ana is on the team.
create temp table who (name text primary key, id uuid default gen_random_uuid());
insert into who (name) values ('kim'), ('rio'), ('ann'), ('bo'), ('ana');
grant select on who to authenticated;
delete from public.subs;
delete from public.schools;
delete from public.alerts;
insert into auth.users (id, email, aud, role, email_confirmed_at) select id, name || '@pgtap.test', 'authenticated', 'authenticated', now() from who;
insert into public.admins (user_id) select id from who where name = 'ana';
update public.profiles p set role = 'school', full_name = initcap(w.name) || ' Alvarez', phone = '+15550100101' from who w where w.id = p.id and w.name in ('kim', 'rio');
update public.profiles p set role = 'sub', full_name = initcap(w.name) || ' Lastname', phone = '+15550100102' from who w where w.id = p.id and w.name in ('ann', 'bo');
insert into public.schools (owner_id, name, street, city, state, zip, kid_count, age_min, age_max, teaching_styles, status)
select id, initcap(name) || ' School', '1 Secret Street', 'Austin', 'TX', case when name = 'rio' then '79901' else '78702' end, '1-10', 4, 11, '{projects}', 'approved'
from who where name in ('kim', 'rio');
insert into public.subs (user_id, zip, state, experience, age_groups, training, free_mornings, free_afternoons, miles, hourly_rate, early_alerts, status, submitted_at)
select id, '78701', 'TX', '{teacher}', '{6-7}', '{cpr}', '{mon,tue,wed,thu,fri}', '{mon,tue,wed,thu,fri}', 20, 25, true, 'approved', now()
from who where name in ('ann', 'bo');

-- The clock of the tests. Everything below happens in the week of Monday, March 1, 2027.
create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as $$ select coalesce(nullif(current_setting('test.clock', true), '')::timestamptz, now()); $$;
create function pg_temp.at(moment text) returns void language sql as $$ select set_config('test.clock', (moment::timestamp at time zone 'America/Chicago')::text, true); $$;
create function pg_temp.t(moment text) returns timestamptz language sql as $$ select moment::timestamp at time zone 'America/Chicago'; $$;
create function pg_temp.sign_in(who_name text) returns void language plpgsql security definer as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', (select id from who where name = who_name), 'role', 'authenticated', 'aal', case when who_name = 'ana' then 'aal2' else 'aal1' end)::text, true);
end;
$$;
create function pg_temp.person(who_name text) returns uuid language sql security definer as $$ select id from who where name = who_name; $$;
create function pg_temp.school(who_name text) returns uuid language sql security definer as $$ select id from public.schools where owner_id = pg_temp.person(who_name); $$;
create function pg_temp.sub(who_name text) returns uuid language sql security definer as $$ select id from public.subs where user_id = pg_temp.person(who_name); $$;
insert into public.matches (school_id, sub_id, days, reasons, message, hourly_rate, status, answered_at, benched_at, check_company, check_finished_on, check_ordered_at, check_saved_at, hire_list_at, hire_papers_at, hire_pay_at)
select pg_temp.school(h), pg_temp.sub(s), '{mon}', '{same_day}', 'Hi there', 25, 'bench', now(), '2027-01-01'::timestamptz + case s when 'bo' then interval '1 hour' else interval '0' end, 'Checkr', '2026-12-01', now(), now(), now(), now(), now()
from unnest(array['kim', 'rio']) as h, unnest(array['ann', 'bo']) as s;
insert into public.teachers (school_id, name, room, starts, ends) select pg_temp.school(h), 'Ms. ' || initcap(h), 'Maple Room', '08:00', '15:00' from unnest(array['kim', 'rio']) as h;
insert into public.teacher_plans (teacher_id, steps, arrive, places, emergency) select id, '[{"at":"08:00","what":"Circle"}]', 'Side door', 'Keys in the desk', 'Call Kim' from public.teachers;
insert into public.teacher_kids (teacher_id, allergies, pickup) select id, 'Leo: peanuts', 'Leo: Grandma' from public.teachers;

-- Books Ann at a school for a day, the way it happens: asked, then yes.
create function pg_temp.book(school_name text, on_day date) returns uuid language plpgsql security definer as $$
declare
  found uuid;
begin
  perform pg_temp.sign_in(school_name);
  perform public.ask_bench(gen_random_uuid(), array(select id from public.teachers where school_id = pg_temp.school(school_name)), array[on_day], 'day');
  perform pg_temp.sign_in('ann');
  perform public.answer_ask((select id from public.asks where sub_id = pg_temp.sub('ann') order by asked_at desc, status = 'waiting' desc limit 1), true);
  select id into found from public.shifts where school_id = pg_temp.school(school_name) and day = on_day and status = 'booked';
  delete from public.alerts;
  return found;
end;
$$;
create function pg_temp.forget() returns void language sql security definer as $$ delete from public.covers; delete from public.day_pay; delete from public.alerts; $$;
create function pg_temp.minute() returns void language sql security definer as $$ select private.tend_cover(c.id) from public.covers c; select private.tend_shift(x.id) from public.shifts x where x.status = 'booked'; select private.tend_pay(); $$;
create function pg_temp.alerts(who_name text) returns text[] language sql security definer as $$ select array(select title from public.alerts where user_id = pg_temp.person(who_name) order by created_at, title); $$;
create function pg_temp.times(shift uuid) returns public.shift_times language sql security definer as $$ select * from public.shift_times where shift_id = shift; $$;
create function pg_temp.state(shift uuid) returns text language sql security definer as $$ select state from public.shift_times where shift_id = shift; $$;
create function pg_temp.final(shift uuid) returns text language sql security definer as $$ select private.time_words(final_in, 'America/Chicago') || ' to ' || private.time_words(final_out, 'America/Chicago') from public.shift_times where shift_id = shift; $$;
create function pg_temp.status(shift uuid) returns text language sql security definer as $$ select status from public.shifts where id = shift; $$;
create function pg_temp.mark(shift uuid) returns uuid language sql security definer as $$ select id from public.shift_marks where shift_id = shift order by made_at desc limit 1; $$;
create function pg_temp.counts(mark uuid) returns boolean language sql security definer as $$ select private.mark_counts(m) from public.shift_marks m where id = mark; $$;
create temp table day (id uuid);
grant select, insert, update, delete on day to authenticated;
create function pg_temp.d() returns uuid language sql as $$ select id from day; $$;
create function pg_temp.new_day(booked text, on_day date, school_name text default 'kim') returns void language plpgsql as $$
begin
  perform pg_temp.forget();
  perform pg_temp.at(booked);
  delete from day;
  insert into day values (pg_temp.book(school_name, on_day));
end;
$$;

-- Pay
create function pg_temp.pay(shift uuid default pg_temp.d()) returns public.day_pay language sql security definer as $$ select * from public.day_pay where shift_id = shift; $$;
create function pg_temp.pay_id(shift uuid default pg_temp.d()) returns uuid language sql security definer as $$ select id from public.day_pay where shift_id = shift; $$;
create function pg_temp.owed(shift uuid default pg_temp.d()) returns integer language sql security definer as $$ select cents - private.paid_cents(id) from public.day_pay where shift_id = shift; $$;
create function pg_temp.paid(shift uuid default pg_temp.d()) returns text[] language sql security definer as $$ select array(select p.status from public.day_payments p join public.day_pay d on d.id = p.pay_id where d.shift_id = shift order by p.marked_at, p.id); $$;
create function pg_temp.problem(shift uuid default pg_temp.d()) returns public.pay_problems language sql security definer as $$ select p.* from public.pay_problems p join public.day_pay d on d.id = p.pay_id where d.shift_id = shift order by p.made_at desc limit 1; $$;
create function pg_temp.count_payments() returns integer language sql security definer as $$ select count(*)::int from public.day_payments; $$;
create function pg_temp.said() returns text language sql security definer as $$ select string_agg(title || ' ' || body, ' ') from public.alerts; $$;
create function pg_temp.no_alerts() returns void language sql security definer as $$ delete from public.alerts; $$;
-- A day Ann worked from 7:56 to 3:04, that Kim said is right at 4:00.
create function pg_temp.worked(booked text, on_day date, more boolean default false) returns uuid language plpgsql as $$
declare made uuid;
begin
  if not more then perform pg_temp.forget(); delete from day; end if;
  perform pg_temp.at(booked);
  made := pg_temp.book('kim', on_day);
  if not more then insert into day values (made); end if;
  perform pg_temp.sign_in('ann');
  perform pg_temp.at(on_day || ' 07:56');
  perform public.clock_in(made, pg_temp.t(on_day || ' 07:56'));
  perform pg_temp.at(on_day || ' 15:04');
  perform public.clock_out(made, pg_temp.t(on_day || ' 15:04'), null, 'good');
  perform pg_temp.sign_in('kim');
  perform pg_temp.at(on_day || ' 16:00');
  perform public.set_hours(made, true, pg_temp.t(on_day || ' 07:56'), pg_temp.t(on_day || ' 15:04'));
  perform pg_temp.no_alerts();
  return made;
end;
$$;
set local role authenticated;

-- When a day is owed
select pg_temp.new_day('2027-03-01 09:00', '2027-03-02');
select pg_temp.sign_in('ann');
select pg_temp.at('2027-03-02 07:56');
select public.clock_in(pg_temp.d(), pg_temp.t('2027-03-02 07:56'));
select pg_temp.at('2027-03-02 15:04');
select public.clock_out(pg_temp.d(), pg_temp.t('2027-03-02 15:04'), null, 'good');
select is(pg_temp.pay_id(), null, 'nothing is owed before the hours are agreed');
select is(jsonb_array_length(public.my_pay() -> 'waiting'), 1, 'it is not final yet');
select is(jsonb_array_length(public.my_pay() -> 'days'), 0, 'and not in the total');
select pg_temp.sign_in('kim');
select is(public.my_pay() -> 'waiting' -> 0 ->> 'name', 'Ann Lastname', 'the school sees that too');
select public.set_hours(pg_temp.d(), true, pg_temp.t('2027-03-02 07:56'), pg_temp.t('2027-03-02 14:00'));
select is(pg_temp.pay_id(), null, 'other hours are a question first');
select pg_temp.sign_in('ann');
select public.answer_hours(pg_temp.d(), true);
select is(pg_temp.owed(), 15167, 'then they count, by the minute: 6 h 4 min at $25');
select is(jsonb_array_length(public.my_pay() -> 'waiting'), 0, 'and nothing is waiting');
select pg_temp.worked('2027-03-01 09:00', '2027-03-02');
select is(pg_temp.owed(), 17833, '7:56 to 3:04 is $178.33');
select is((select private_is_out from (select has_function_privilege('authenticated', 'private.tend_pay()', 'execute') as private_is_out) x), false, 'the job is out of reach');

-- Who sees it
select throws_ok('select * from public.day_pay', '42501', null, 'nobody reads pay directly');
select throws_ok('select * from public.day_payments', '42501', null, 'or payments');
select throws_ok('select * from public.pay_problems', '42501', null, 'or problems');
select throws_ok('select public.waiting_pay_problems()', '42501', null, 'only the team sees what is waiting');
select pg_temp.sign_in('rio');
select is(jsonb_array_length(public.my_pay() -> 'days'), 0, 'another school sees nothing');
select throws_ok($$select public.mark_paid(gen_random_uuid(), array[pg_temp.pay_id()], 'cash', '2027-03-02', 17833)$$, 'P0001', 'This changed in the meantime.', 'and can not mark it');
select pg_temp.sign_in('bo');
select is(jsonb_array_length(public.my_pay() -> 'days'), 0, 'nor does another sub');
select throws_ok($$select public.tell_pay_problem(pg_temp.pay_id(), 'other', 'Hi')$$, 'P0001', 'There is no such payment.', 'who can not say anything about it');
select pg_temp.sign_in('ann');
select throws_ok($$select public.mark_paid(gen_random_uuid(), array[pg_temp.pay_id()], 'cash', '2027-03-02', 17833)$$, '42501', null, 'a sub can not mark their own');

-- Marking it as paid
select pg_temp.sign_in('kim');
select throws_ok($$select public.mark_paid(gen_random_uuid(), array[pg_temp.pay_id()], 'cash', '2027-03-02', 17500)$$, 'P0001', 'This changed in the meantime.', 'only for the amount that is owed');
select throws_ok($$select public.mark_paid(gen_random_uuid(), array[pg_temp.pay_id()], 'cash', '2027-03-03', 17833)$$, 'P0001', 'That date does not fit.', 'not tomorrow');
select throws_ok($$select public.mark_paid(gen_random_uuid(), array[pg_temp.pay_id()], 'cash', '2027-03-01', 17833)$$, 'P0001', 'That date does not fit.', 'not before the day');
select throws_ok($$select public.mark_paid(gen_random_uuid(), array[pg_temp.pay_id()], 'gold', '2027-03-02', 17833)$$, 'P0001', 'Something is missing.', 'only the ways we know');
select throws_ok($$select public.mark_paid(gen_random_uuid(), '{}', 'cash', '2027-03-02', 0)$$, 'P0001', 'Something is missing.', 'and for a day');
select public.mark_paid('00000000-0000-4000-8000-000000000001', array[pg_temp.pay_id()], 'check', '2027-03-02', 17833);
select public.mark_paid('00000000-0000-4000-8000-000000000001', array[pg_temp.pay_id()], 'check', '2027-03-02', 17833);
select is(pg_temp.count_payments(), 1, 'a second tap changes nothing');
select throws_ok($$select public.mark_paid(gen_random_uuid(), array[pg_temp.pay_id()], 'cash', '2027-03-02', 17833)$$, 'P0001', 'This changed in the meantime.', 'and it is not paid twice');
select is(pg_temp.owed(), 0, 'nothing is owed');
select is(pg_temp.alerts('ann'), '{}', 'the sub hears nothing yet');

-- Undo
select public.undo_paid('00000000-0000-4000-8000-000000000001');
select public.undo_paid('00000000-0000-4000-8000-000000000001');
select is(pg_temp.owed(), 17833, 'it is owed again');
select pg_temp.at('2027-03-02 16:10'); select pg_temp.minute();
select is(pg_temp.alerts('ann'), '{}', 'and the sub never heard of it');
select public.mark_paid('00000000-0000-4000-8000-000000000002', array[pg_temp.pay_id()], 'check', '2027-03-02', 17833);
select pg_temp.at('2027-03-02 16:11'); select pg_temp.minute();
select is(pg_temp.alerts('ann'), '{}', 'not within two minutes');
select pg_temp.at('2027-03-02 16:12'); select pg_temp.minute(); select pg_temp.minute();
select is(pg_temp.alerts('ann'), array['Did you get it?'], 'then once');
select unalike(pg_temp.said(), '%$%', 'without the amount');
select public.undo_paid('00000000-0000-4000-8000-000000000002');
select is(pg_temp.alerts('ann'), array['Did you get it?', 'Not paid yet'], 'an undo after that is news');

-- The sub answers
select public.mark_paid('00000000-0000-4000-8000-000000000003', array[pg_temp.pay_id()], 'cash', '2027-03-02', 17833);
select pg_temp.sign_in('bo');
select throws_ok($$select public.answer_paid('00000000-0000-4000-8000-000000000003', true)$$, 'P0001', 'There is no such payment.', 'nobody answers for someone else');
select pg_temp.sign_in('ann');
select public.answer_paid('00000000-0000-4000-8000-000000000003', true); select public.answer_paid('00000000-0000-4000-8000-000000000003', true);
select is(pg_temp.paid(), array['undone', 'undone', 'got'], 'the sub got it');
select pg_temp.sign_in('kim');
select throws_ok($$select public.undo_paid('00000000-0000-4000-8000-000000000003')$$, 'P0001', 'It is too late to undo that.', 'and that is final');
select is(public.my_pay() -> 'days' -> 0 -> 'payments' -> 0 ->> 'status', 'got', 'the school sees it');
select is(jsonb_array_length(public.my_pay(2026) -> 'days'), 0, 'in its own year');

-- Nobody answers
select pg_temp.worked('2027-03-01 09:00', '2027-03-02');
select public.mark_paid('00000000-0000-4000-8000-000000000004', array[pg_temp.pay_id()], 'cash', '2027-03-02', 17833);
select pg_temp.at('2027-03-02 21:00'); select pg_temp.minute();
select is(pg_temp.alerts('ann'), '{}', 'not in the evening');
select pg_temp.at('2027-03-03 08:00'); select pg_temp.minute();
select pg_temp.at('2027-03-04 17:00'); select pg_temp.minute(); select pg_temp.minute();
select pg_temp.at('2027-03-07 17:00'); select pg_temp.minute();
select is((select count(*)::int from unnest(pg_temp.alerts('ann')) a where a = 'Did you get it?'), 2, 'asked twice at most');
select pg_temp.at('2027-03-09 16:00'); select pg_temp.minute();
select is(pg_temp.paid(), array['closed'], 'after a week it closes');
select pg_temp.sign_in('ann');
select public.answer_paid('00000000-0000-4000-8000-000000000004', true);
select is(pg_temp.paid(), array['got'], 'and they can still say yes');
select pg_temp.worked('2027-03-01 09:00', '2027-03-02');
select public.mark_paid('00000000-0000-4000-8000-000000000005', array[pg_temp.pay_id()], 'cash', '2027-03-02', 17833);
select pg_temp.sign_in('ann');
select pg_temp.at('2027-03-08 12:00');
select public.answer_paid('00000000-0000-4000-8000-000000000005', false);
select pg_temp.at('2027-03-10 12:00'); select pg_temp.minute();
select is(pg_temp.paid(), array['marked'], '"wait a few days" gives it more time');

-- Several days at once
select pg_temp.worked('2027-03-01 09:00', '2027-03-02');
select pg_temp.worked('2027-03-02 17:00', '2027-03-03', true);
select throws_ok($$select public.mark_paid(gen_random_uuid(), array(select (d ->> 'id')::uuid from jsonb_array_elements(public.my_pay() -> 'days') d), 'payroll', '2027-03-02', 35666)$$, 'P0001', 'That date does not fit.', 'not before the last of them');
select public.mark_paid('00000000-0000-4000-8000-000000000006', array(select (d ->> 'id')::uuid from jsonb_array_elements(public.my_pay() -> 'days') d), 'payroll', '2027-03-03', 35666);
select is(pg_temp.count_payments(), 2, 'one for each day');
select pg_temp.at('2027-03-03 16:05'); select pg_temp.minute();
select is(pg_temp.alerts('ann'), array['Did you get it?'], 'one question for all of it');
select alike(pg_temp.said(), '%2 days%', 'that says how many');

-- The hours change after it was paid
select pg_temp.new_day('2027-03-01 09:00', '2027-03-02');
select pg_temp.sign_in('kim');
select pg_temp.at('2027-03-02 16:00');
select public.set_hours(pg_temp.d(), true, pg_temp.t('2027-03-02 08:00'), pg_temp.t('2027-03-02 15:00'));
select is(pg_temp.owed(), 17500, 'booked hours, as nobody clocked in');
select public.mark_paid('00000000-0000-4000-8000-000000000007', array[pg_temp.pay_id()], 'cash', '2027-03-02', 17500);
select pg_temp.sign_in('ann');
select public.clock_out(pg_temp.d(), pg_temp.t('2027-03-02 15:30'), pg_temp.t('2027-03-02 08:00'), 'good');
select is((public.my_pay() -> 'days' -> 0 ->> 'checking')::boolean, true, 'the hours are being checked');
select pg_temp.sign_in('kim');
select public.settle_hours(pg_temp.d(), true);
select is(pg_temp.owed(), 1250, 'only the rest is owed');
select is((public.my_pay() -> 'days' -> 0 ->> 'checking')::boolean, false, 'and it can be paid');
select public.mark_paid('00000000-0000-4000-8000-000000000008', array[pg_temp.pay_id()], 'cash', '2027-03-02', 1250);
select is(pg_temp.owed(), 0, 'in a second payment');

-- A school that pays late
select pg_temp.worked('2027-03-01 09:00', '2027-03-02');
select pg_temp.at('2027-03-05 10:00'); select pg_temp.minute();
select is(pg_temp.alerts('kim'), '{}', 'not before three days');
select pg_temp.at('2027-03-06 10:00'); select pg_temp.minute(); select pg_temp.at('2027-03-07 10:00'); select pg_temp.minute();
select is(pg_temp.alerts('kim'), '{}', 'not on the weekend');
select pg_temp.at('2027-03-08 09:59'); select pg_temp.minute();
select is(pg_temp.alerts('kim'), '{}', 'not before 10');
select pg_temp.at('2027-03-08 10:00'); select pg_temp.minute(); select pg_temp.minute();
select is(pg_temp.alerts('kim'), array['Did you pay Ann?'], 'one kind reminder');
select unalike(pg_temp.said(), '%$%', 'without the amount');
select pg_temp.at('2027-03-10 10:00'); select pg_temp.minute();
select is(array_length(pg_temp.alerts('kim'), 1), 1, 'never two close together');
select pg_temp.at('2027-03-11 10:30'); select pg_temp.minute();
select pg_temp.at('2027-03-15 10:30'); select pg_temp.minute(); select pg_temp.at('2027-03-22 10:30'); select pg_temp.minute();
select is(array_length(pg_temp.alerts('kim'), 1), 2, 'and two at most');
select is(pg_temp.alerts('ann'), array['Still not paid? Tell us'], 'after two weeks the sub hears where to tell us');

-- Problems: it did not arrive
select pg_temp.worked('2027-03-01 09:00', '2027-03-02');
select pg_temp.sign_in('ann');
select throws_ok($$select public.tell_pay_problem(pg_temp.pay_id(), 'not_paid')$$, 'P0001', 'Give the school a little time.', 'a school has three days');
select throws_ok($$select public.tell_pay_problem(pg_temp.pay_id(), 'other', '  ')$$, 'P0001', 'Something is missing.', 'something else needs words');
select pg_temp.sign_in('kim');
select public.mark_paid('00000000-0000-4000-8000-000000000009', array[pg_temp.pay_id()], 'check', '2027-03-02', 17833);
select pg_temp.sign_in('ann');
select public.tell_pay_problem(pg_temp.pay_id(), 'not_paid', 'No check in the mail'); select public.tell_pay_problem(pg_temp.pay_id(), 'not_paid', 'No check in the mail');
select throws_ok($$select public.tell_pay_problem(pg_temp.pay_id(), 'other', 'Hi')$$, 'P0001', 'You already told them.', 'one at a time');
select is(pg_temp.owed(), 17833, 'it is owed again');
select is(pg_temp.alerts('kim'), array['Ann has a question about pay'], 'the school hears it once');
select pg_temp.at('2027-03-09 10:00'); select pg_temp.minute();
select is(array_length(pg_temp.alerts('kim'), 1), 1, 'without a reminder on top');
select pg_temp.sign_in('rio');
select throws_ok($$select public.answer_pay_problem((pg_temp.problem()).id, 'reply', 'Hi')$$, 'P0001', 'There is no such problem.', 'another school can not answer');
select pg_temp.sign_in('kim');
select public.answer_pay_problem((pg_temp.problem()).id, 'paid', 'I mailed it on Tuesday');
select is(pg_temp.owed(), 0, 'the school says it did pay');
select is(pg_temp.paid(), array['marked'], 'so the sub is asked again');
select pg_temp.sign_in('ann');
select public.answer_paid('00000000-0000-4000-8000-000000000009', true);
select is((pg_temp.problem()).ended_by, 'sub', 'and once it arrived, the problem is over');

-- Problems: less than it should be
select pg_temp.worked('2027-03-01 09:00', '2027-03-02');
select public.mark_paid('00000000-0000-4000-8000-000000000010', array[pg_temp.pay_id()], 'cash', '2027-03-02', 17833);
select pg_temp.sign_in('ann');
select throws_ok($$select public.tell_pay_problem(pg_temp.pay_id(), 'amount', null, 17833)$$, 'P0001', 'That amount does not fit.', 'less means less');
select public.tell_pay_problem(pg_temp.pay_id(), 'amount', null, 15000);
select is(pg_temp.owed(), 2833, 'the rest is owed');
select pg_temp.sign_in('kim');
select public.mark_paid('00000000-0000-4000-8000-000000000011', array[pg_temp.pay_id()], 'cash', '2027-03-02', 2833);
select pg_temp.sign_in('ann');
select public.answer_paid('00000000-0000-4000-8000-000000000011', true);
select isnt((pg_temp.problem()).ended_at, null, 'and then it is over');
select pg_temp.worked('2027-03-01 09:00', '2027-03-02');
select public.mark_paid('00000000-0000-4000-8000-000000000012', array[pg_temp.pay_id()], 'cash', '2027-03-02', 17833);
select pg_temp.sign_in('ann');
select public.tell_pay_problem(pg_temp.pay_id(), 'amount', null, 15000);
select public.pay_is_fixed((pg_temp.problem()).id); select public.pay_is_fixed((pg_temp.problem()).id);
select is(pg_temp.owed(), 0, '"It is fixed" means the rest came');

-- Problems: the hours
select pg_temp.worked('2027-03-01 09:00', '2027-03-02');
select pg_temp.sign_in('ann');
select throws_ok($$select public.tell_pay_problem(pg_temp.pay_id(), 'hours', null, null, pg_temp.t('2027-03-02 07:56'), pg_temp.t('2027-03-02 15:04'))$$, 'P0001', 'Those are the same hours.', 'other hours than those');
select throws_ok($$select public.tell_pay_problem(pg_temp.pay_id(), 'hours', null, null, pg_temp.t('2027-03-02 03:00'), pg_temp.t('2027-03-02 15:04'))$$, 'P0001', 'Those times do not fit.', 'that can be true');
select public.tell_pay_problem(pg_temp.pay_id(), 'hours', 'I stayed for pickup', null, pg_temp.t('2027-03-02 07:56'), pg_temp.t('2027-03-02 15:56'));
select pg_temp.sign_in('kim');
select public.answer_pay_problem((pg_temp.problem()).id, 'use_hours');
select is(pg_temp.owed(), 20000, 'the school takes them, and the amount follows');
select is((pg_temp.problem()).ended_by, 'school', 'and it is over');
select is(pg_temp.final(pg_temp.d()), '7:56 to 3:56', 'on the day too');

-- Our team
select pg_temp.worked('2027-03-01 09:00', '2027-03-02');
select public.mark_paid('00000000-0000-4000-8000-000000000013', array[pg_temp.pay_id()], 'cash', '2027-03-02', 17833);
select pg_temp.sign_in('ann');
select public.tell_pay_problem(pg_temp.pay_id(), 'not_paid');
select throws_ok($$select public.settle_pay_problem((pg_temp.problem()).id, 'paid')$$, '42501', null, 'a sub can not decide');
select throws_ok($$select public.open_pay_problem((pg_temp.problem()).id)$$, '42501', null, 'or read it like the team');
select pg_temp.sign_in('ana');
select is(jsonb_array_length(public.waiting_pay_problems()), 1, 'it is in To do right away');
select is(public.open_pay_problem((pg_temp.problem()).id) -> 'school' ->> 'phone', '+15550100101', 'with who to call');
select public.settle_pay_problem((pg_temp.problem()).id, 'paid'); select public.settle_pay_problem((pg_temp.problem()).id, 'owed');
select is(pg_temp.owed(), 0, 'it was paid, and that stays');
select is(jsonb_array_length(public.waiting_pay_problems()), 0, 'and it leaves the list');
select ok('We looked at your pay' = any (pg_temp.alerts('ann')) and 'We looked at your pay' = any (pg_temp.alerts('kim')), 'both hear it');
select pg_temp.worked('2027-03-01 09:00', '2027-03-02');
select public.mark_paid('00000000-0000-4000-8000-000000000014', array[pg_temp.pay_id()], 'cash', '2027-03-02', 17833);
select pg_temp.sign_in('ann');
select public.tell_pay_problem(pg_temp.pay_id(), 'other', 'It bounced');
select pg_temp.sign_in('ana');
select public.settle_pay_problem((pg_temp.problem()).id, 'owed');
select is(pg_temp.owed(), 17833, 'or it is still owed');
select pg_temp.sign_in('ann');
select pg_temp.at('2027-03-06 12:00');
select public.tell_pay_problem(pg_temp.pay_id(), 'hours', null, null, pg_temp.t('2027-03-02 08:00'), pg_temp.t('2027-03-02 15:00'));
select pg_temp.sign_in('ana');
select public.settle_pay_problem((pg_temp.problem()).id, 'hours', pg_temp.t('2027-03-02 08:00'), pg_temp.t('2027-03-02 15:00'));
select is(pg_temp.owed(), 17500, 'or the hours were different');

-- No-shows and cancelled days
select pg_temp.new_day('2027-03-01 09:00', '2027-03-02');
select pg_temp.sign_in('kim');
select pg_temp.at('2027-03-02 16:00');
select public.set_hours(pg_temp.d(), false);
select is(pg_temp.pay_id(), null, 'a no-show owes nothing');
select pg_temp.new_day('2027-03-01 09:00', '2027-03-02');
select pg_temp.sign_in('kim');
select public.cancel_day(pg_temp.d());
select is(pg_temp.pay_id(), null, 'neither does a cancelled day');

-- Leaving the bench changes nothing
select pg_temp.worked('2027-03-01 09:00', '2027-03-02');
reset role;
update public.subs set paused_at = now() where id = pg_temp.sub('ann');
update public.matches set status = 'ended', ended_at = now(), ended_by = 'school' where sub_id = pg_temp.sub('ann') and school_id = pg_temp.school('kim');
set local role authenticated;
select pg_temp.sign_in('ann');
select is((public.my_pay() -> 'days' -> 0 ->> 'cents')::int, 17833, 'a sub who left still sees what they are owed');
select pg_temp.sign_in('kim');
select public.mark_paid('00000000-0000-4000-8000-000000000015', array[pg_temp.pay_id()], 'cash', '2027-03-02', 17833);
select is(pg_temp.paid(), array['marked'], 'and can be paid');

-- One side deletes their account, then the other
reset role;
create temp table kept as select id from public.day_pay where shift_id = pg_temp.d();
grant select on kept to authenticated;
delete from auth.users where id = pg_temp.person('kim');
set local role authenticated;
select pg_temp.sign_in('ann');
select is(public.my_pay() -> 'days' -> 0 ->> 'name', 'Kim School', 'the name stays');
select is((public.my_pay() -> 'days' -> 0 ->> 'gone')::boolean, true, 'and that they left');
select public.answer_paid('00000000-0000-4000-8000-000000000015', true);
reset role;
select is((select count(*)::int from public.day_pay where id in (select id from kept)), 1, 'the record is kept');
update public.day_payments set status = 'missing' where pay_id in (select id from kept);
set local role authenticated;
select public.got_paid_anyway((select id from kept));
reset role;
select is((select cents - private.paid_cents(id) from public.day_pay where id in (select id from kept)), 0, 'the sub can settle it alone');
delete from auth.users where id = pg_temp.person('ann');
select is((select count(*)::int from public.day_pay where id in (select id from kept)), 0, 'and with both gone, so is the record');

select * from finish();
rollback;
