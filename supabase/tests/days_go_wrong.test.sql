-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Kim runs a school in Austin and Rio another. Ann, Bo and Cy are on both benches. Ana is on the team.
create temp table who (name text primary key, id uuid default gen_random_uuid());
insert into who (name) values ('kim'), ('rio'), ('ann'), ('bo'), ('cy'), ('ana');
grant select on who to authenticated;
delete from public.subs;
delete from public.schools;
delete from public.alerts;
delete from private.known_people;
delete from private.activity;
insert into auth.users (id, email, aud, role, email_confirmed_at) select id, name || '@pgtap.test', 'authenticated', 'authenticated', now() from who;
insert into public.admins (user_id) select id from who where name = 'ana';
update public.profiles p set role = 'school', full_name = initcap(w.name) || ' Alvarez', phone = '+15550100101' from who w where w.id = p.id and w.name in ('kim', 'rio');
update public.profiles p set role = 'sub', full_name = initcap(w.name) || ' Lastname', phone = '+1555010011' || length(w.name) from who w where w.id = p.id and w.name in ('ann', 'bo', 'cy');
insert into public.schools (owner_id, name, street, city, state, zip, kid_count, age_min, age_max, teaching_styles, status, submitted_at)
select id, initcap(name) || ' School', '1 Secret Street', 'Austin', 'TX', '78702', '1-10', 4, 11, '{projects}', 'approved', now() from who where name in ('kim', 'rio');
insert into public.subs (user_id, zip, state, experience, age_groups, training, free_mornings, free_afternoons, miles, hourly_rate, early_alerts, status, submitted_at)
select id, '78701', 'TX', '{teacher}', '{6-7}', '{cpr}', '{mon,tue,wed,thu,fri}', '{mon,tue,wed,thu,fri}', 20, 25, true, 'approved', now() from who where name in ('ann', 'bo', 'cy');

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
select pg_temp.school(h), pg_temp.sub(s), '{mon}', '{same_day}', 'Hi there', 25, 'bench', now(), '2027-01-01'::timestamptz + case s when 'ann' then interval '0' when 'bo' then interval '1 hour' else interval '2 hours' end, 'Checkr', '2026-12-01', now(), now(), now(), now(), now()
from unnest(array['kim', 'rio']) as h, unnest(array['ann', 'bo', 'cy']) as s;
insert into public.teachers (school_id, name, room, starts, ends) select pg_temp.school(h), 'Ms. ' || initcap(h), 'Maple Room', '08:00', '15:00' from unnest(array['kim', 'rio']) as h;
insert into public.teachers (school_id, name, starts, ends) select pg_temp.school('kim'), 'Mr. ' || n, '08:00', '15:00' from unnest(array['Two', 'Three']) as n;
insert into public.teachers (school_id, name, starts, ends) select pg_temp.school('kim'), 'Mr. Short', '08:00', '09:30';
insert into public.teacher_plans (teacher_id, steps, arrive, places, emergency) select id, '[{"at":"08:00","what":"Circle"}]', 'Side door', 'Keys in the desk', 'Call Kim' from public.teachers;

create function pg_temp.match(school_name text, sub_name text) returns uuid language sql security definer as $$ select id from public.matches where school_id = pg_temp.school(school_name) and sub_id = pg_temp.sub(sub_name); $$;
create function pg_temp.shift(school_name text, on_day date) returns uuid language sql security definer as $$ select id from public.shifts where school_id = pg_temp.school(school_name) and day = on_day order by left_at nulls first, created_at desc limit 1; $$;
-- Yes to the newest question, or to the one about this day.
create function pg_temp.yes(sub_name text, shift uuid default null) returns void language plpgsql security definer as $$
begin
  perform pg_temp.sign_in(sub_name);
  perform public.answer_ask((select id from public.asks where sub_id = pg_temp.sub(sub_name) and status = 'waiting' and (shift is null or id in (select d.ask_id from public.ask_days d where d.shift_id = yes.shift)) order by asked_at desc limit 1), true);
end;
$$;
create function pg_temp.ask(school_name text, on_days date[]) returns void language plpgsql security definer as $$
begin
  perform pg_temp.sign_in(school_name);
  perform public.ask_bench(gen_random_uuid(), array(select id from public.teachers where school_id = pg_temp.school(school_name)), on_days, case when cardinality(on_days) = 1 then 'day' else 'days' end);
end;
$$;
create function pg_temp.minute() returns void language plpgsql security definer as $$
begin
  perform private.tend_pause(p.id) from public.team_pauses p where p.ended_at is null;
  perform private.tend_check(x.id) from public.shifts x where private.check_misses(x);
  perform private.tend_cover(c.id) from public.covers c;
  perform private.tend_shift(x.id) from public.shifts x where x.status = 'booked';
  perform private.tend_pay();
end;
$$;
create function pg_temp.alerts(who_name text) returns text[] language sql security definer as $$ select array(select title from public.alerts where user_id = pg_temp.person(who_name) order by created_at, title); $$;
create function pg_temp.bodies(who_name text) returns text language sql security definer as $$ select string_agg(title || ' ' || body, ' | ') from public.alerts where user_id = pg_temp.person(who_name); $$;
create function pg_temp.state_of(shift uuid) returns text language sql security definer as $$ select x.status || coalesce(' ' || private.name_of_sub(x.sub_id), '') from public.shifts x where x.id = shift; $$;
create function pg_temp.asked(shift uuid) returns text language sql security definer as $$ select string_agg(private.name_of_sub(a.sub_id), ', ' order by a.asked_at, private.name_of_sub(a.sub_id)) from public.asks a join public.ask_days d on d.ask_id = a.id where d.shift_id = shift and a.status = 'waiting'; $$;

create function pg_temp.day_of(who_name text, shift uuid) returns jsonb language plpgsql as $$
begin
  perform pg_temp.sign_in(who_name);
  return (select d from jsonb_array_elements(public.my_days() -> 'days') d where (d ->> 'id')::uuid = shift);
end;
$$;
create function pg_temp.pay_of(who_name text, for_what text default 'short_notice') returns jsonb language plpgsql as $$
begin
  perform pg_temp.sign_in(who_name);
  return (select d from jsonb_array_elements(public.my_pay() -> 'days') d where d ->> 'why' = for_what limit 1);
end;
$$;
create function pg_temp.lines() returns text[] language sql security definer as $$ select array(select words from private.activity where kind <> 'joining' order by at, id); $$;
create function pg_temp.fresh() returns void language sql security definer as $$
  delete from public.team_pauses; delete from public.day_pay; delete from public.school_closures; delete from public.school_cancels; delete from public.covers; delete from public.alerts; delete from private.activity;
  update public.matches set status = 'bench', ended_by = null, ended_at = null, check_finished_on = '2026-12-01' where true;
$$;
-- Asks for one teacher and one day, and Ann (or someone else) says yes. The alerts so far are forgotten.
create function pg_temp.book(teacher text, on_day date, sub_name text default 'ann') returns uuid language plpgsql security definer as $$
declare
  found uuid;
begin
  perform pg_temp.sign_in('kim');
  -- Only the one who says yes can be asked.
  update public.matches set paused_at = now() where sub_name <> 'ann' and sub_id <> pg_temp.sub(sub_name);
  perform public.ask_bench(gen_random_uuid(), array(select id from public.teachers where name = teacher), array[on_day], 'day');
  select x.id into found from public.shifts x join public.teachers t on t.id = x.teacher_id where t.name = teacher and x.day = on_day and x.status = 'asking';
  if sub_name is not null then
    perform pg_temp.yes(sub_name, found);
    update public.matches set paused_at = null where paused_at is not null;
    delete from public.alerts; delete from private.activity;
  end if;
  perform pg_temp.sign_in('kim');
  return found;
end;
$$;
create function pg_temp.clock_in(shift uuid) returns void language sql as $$ select public.clock_in(shift, current_setting('test.clock')::timestamptz); $$;
create function pg_temp.forget() returns void language sql security definer as $$ delete from public.alerts; delete from private.activity; $$;
create function pg_temp.marks() returns bigint language sql security definer as $$ select count(*) from public.shift_marks; $$;
create function pg_temp.cents(for_what text) returns int[] language sql security definer as $$ select array(select cents from public.day_pay where why = for_what order by cents); $$;
create function pg_temp.leave_of(shift uuid) returns public.shift_leaves language sql security definer as $$ select * from public.shift_leaves l where l.shift_id = shift; $$;
create function pg_temp.rest(shift uuid) returns uuid language sql security definer as $$ select id from public.shifts where rest_of = shift and status <> 'cancelled'; $$;
create function pg_temp.final(shift uuid) returns text language sql security definer as $$ select private.time_words(final_in, 'America/Chicago') || ' to ' || private.time_words(final_out, 'America/Chicago') from public.shift_times where shift_id = shift; $$;
create function pg_temp.correct_check(sub_name text, finished date) returns void language sql security definer as $$ update public.matches set check_finished_on = finished where id = pg_temp.match('kim', sub_name); $$;
create temp table d (name text primary key, id uuid);
grant select, insert, update, delete on d to authenticated;
create function pg_temp.keep(what text, shift uuid) returns void language sql as $$ insert into d values (what, shift) on conflict (name) do update set id = excluded.id; $$;
create function pg_temp.d(what text default 'a') returns uuid language sql as $$ select id from d where name = what; $$;

-- Who may do any of this ------------------------------------------------------------------------------

set local role authenticated;
select pg_temp.at('2027-03-01 09:00');
select pg_temp.sign_in('kim');
select throws_ok('select * from public.school_closures', '42501', null, 'nobody reads closed days directly');
select throws_ok('select * from public.school_cancels', '42501', null, 'or what was cancelled');
select throws_ok('select * from public.shift_leaves', '42501', null, 'or who left');
select throws_ok($$select private.kids_are_safe(gen_random_uuid(), null)$$, '42501', null, 'the helpers are out of reach');
select throws_ok($$select private.tend_check(gen_random_uuid())$$, '42501', null, 'all of them');
select pg_temp.sign_in('ann');
select throws_ok($$select public.close_days(array['2027-03-03'::date])$$, '42501', null, 'a sub can not close a school');
select throws_ok($$select public.open_days(array['2027-03-03'::date])$$, '42501', null, 'or open it');

-- A school cancels with time to spare --------------------------------------------------------------------

select pg_temp.keep('a', pg_temp.book('Ms. Kim', '2027-03-03'));
select pg_temp.sign_in('rio');
select throws_ok($$select public.cancel_day(pg_temp.d(), 'plans', 'none')$$, 'P0001', 'There is no such day.', 'another school can not cancel');
select pg_temp.sign_in('ann');
select throws_ok($$select public.cancel_day(pg_temp.d(), 'plans', 'none')$$, '42501', null, 'nor can the sub');
select pg_temp.sign_in('kim');
select throws_ok($$select public.cancel_day(pg_temp.d(), 'because')$$, 'P0001', 'Something is missing.', 'only the reasons we have');
select public.cancel_day(pg_temp.d(), 'teacher_back', 'day'); select public.cancel_day(pg_temp.d(), 'teacher_back', 'day');
select is(pg_temp.bodies('ann'), 'Your shift Wed, Mar 3 is off Kim School: the teacher is back. This never counts against you.', 'Ann hears it once, with the reason and without pay');
select is(pg_temp.cents('short_notice'), '{}', 'two days before is not short notice');
select is(pg_temp.day_of('ann', pg_temp.d()) -> 'cancel' ->> 'reason', 'teacher_back', 'she sees why');
select is((pg_temp.day_of('kim', pg_temp.d()) -> 'cancel' ->> 'can_add')::boolean, false, 'and no pay can be added');
select throws_ok($$select public.add_short_pay(pg_temp.d(), 'day')$$, 'P0001', 'There is no such day.', 'not from outside the app either');
select is(pg_temp.lines(), array['cancelled Wed, Mar 3 with {other}', 'Your shift Wed, Mar 3 is off'], 'Activity says who and which day, never why');
select is(pg_temp.marks(), 0::bigint, 'and nothing is on a record');

-- Short notice -------------------------------------------------------------------------------------------

select pg_temp.fresh();
select pg_temp.at('2027-03-01 12:00');
select pg_temp.keep('a', pg_temp.book('Ms. Kim', '2027-03-02'));
select throws_ok($$select public.cancel_day(pg_temp.d(), 'plans')$$, 'P0001', 'This day starts in less than 24 hours. Say if you pay for the short notice.', 'under a day they have to say');
select throws_ok($$select public.cancel_day(pg_temp.d(), 'plans', 'lots')$$, 'P0001', null, 'with one of three');
select is(pg_temp.state_of(pg_temp.d()), 'booked Ann', 'and nothing happens until then');
select public.cancel_day(pg_temp.d(), 'plans', 'hours');
select is(pg_temp.bodies('ann'), 'Your shift tomorrow is off Kim School: plans changed. You get paid for the short notice. This never counts against you.', 'one alert for both, without the amount');
select is(pg_temp.cents('short_notice'), array[5000], 'two hours at $25');
select is((pg_temp.pay_of('ann') ->> 'cents')::int, 5000, 'Ann sees it on her Pay screen');
select is((pg_temp.pay_of('kim') ->> 'cents')::int, 5000, 'and Kim on hers');
select is(pg_temp.pay_of('kim') ->> 'match_id', pg_temp.match('kim', 'ann')::text, 'with who it is about');
select is((pg_temp.day_of('ann', pg_temp.d()) -> 'cancel' ->> 'cents')::int, 5000, 'and on the day');
select is(pg_temp.lines(), array['cancelled Tue, Mar 2 with {other}', 'pays {other} for short notice on Tue, Mar 2', 'Your shift tomorrow is off'], 'Activity has no amount');
select pg_temp.sign_in('kim');
select lives_ok($$select public.mark_paid(gen_random_uuid(), array[(pg_temp.pay_of('kim') ->> 'id')::uuid], 'cash', '2027-03-01', 5000)$$, 'it can be paid before the day');
select throws_ok($$select public.mark_paid(gen_random_uuid(), array[(pg_temp.pay_of('kim') ->> 'id')::uuid], 'cash', '2027-03-01', 5000)$$, 'P0001', null, 'once');

-- It can go up later, never down.
select pg_temp.forget();
select public.add_short_pay(pg_temp.d(), 'hours');
select is(pg_temp.alerts('ann'), '{}', 'the same again changes nothing');
select public.add_short_pay(pg_temp.d(), 'day');
select is(pg_temp.cents('short_notice'), array[17500], 'the whole day');
select is(pg_temp.bodies('ann'), 'You get paid for short notice Kim School, Tue, Mar 2.', 'Ann hears it');
select public.add_short_pay(pg_temp.d(), 'hours');
select is(pg_temp.cents('short_notice'), array[17500], 'less is not possible');
select is((pg_temp.pay_of('kim') ->> 'paid_cents')::int, 5000, 'what was paid stays paid');
select throws_ok($$select public.add_short_pay(pg_temp.d(), 'none')$$, 'P0001', 'Something is missing.', 'nor taking it back');
select pg_temp.sign_in('rio');
select throws_ok($$select public.add_short_pay(pg_temp.d(), 'day')$$, 'P0001', 'There is no such day.', 'or for another school');

-- "No", and later yes.
select pg_temp.fresh();
select pg_temp.keep('a', pg_temp.book('Ms. Kim', '2027-03-02'));
select public.cancel_day(pg_temp.d(), 'plans', 'none');
select unalike(pg_temp.bodies('ann'), '%paid%', 'a no is not in the alert');
select is(pg_temp.day_of('ann', pg_temp.d()) -> 'cancel' ->> 'pay', 'none', 'she sees it in the app');
select is(pg_temp.pay_of('ann'), null, 'nothing is owed, so there is nothing to dispute');
select pg_temp.at('2027-03-06 12:00');
select isnt(pg_temp.day_of('kim', pg_temp.d()), null, 'the day stays for a week');
select isnt(pg_temp.day_of('ann', pg_temp.d()), null, 'for both');
select pg_temp.sign_in('kim');
select public.add_short_pay(pg_temp.d(), 'hours');
select is(pg_temp.cents('short_notice'), array[5000], 'Kim can still say yes');
select pg_temp.at('2027-03-08 12:01');
select throws_ok($$select public.add_short_pay(pg_temp.d(), 'day')$$, 'P0001', 'There is no such day.', 'for a week');

-- A sub who disagrees about it, and one who waits.
select pg_temp.at('2027-03-07 12:00');
select pg_temp.sign_in('ann');
select throws_ok($$select public.tell_pay_problem((pg_temp.pay_of('ann') ->> 'id')::uuid, 'hours', null, null, pg_temp.t('2027-03-02 08:00'), pg_temp.t('2027-03-02 12:00'))$$, 'P0001', 'There is no such day.', 'there are no hours to disagree about');
select throws_ok($$select public.tell_pay_problem((pg_temp.pay_of('ann') ->> 'id')::uuid, 'not_paid')$$, 'P0001', 'Give the school a little time.', 'three days, as always');
select pg_temp.forget();
select pg_temp.at('2027-03-09 12:05');
select lives_ok($$select public.tell_pay_problem((pg_temp.pay_of('ann') ->> 'id')::uuid, 'not_paid')$$, 'then she can say so');
select pg_temp.sign_in('ana');
select is(public.open_pay_problem((public.waiting_pay_problems() -> 0 ->> 'id')::uuid) ->> 'why', 'short_notice', 'our team sees what it is for');
select is((public.open_pay_problem((public.waiting_pay_problems() -> 0 ->> 'id')::uuid) ->> 'has_day')::boolean, false, 'and is not offered hours');
select throws_ok($$select public.settle_pay_problem((public.waiting_pay_problems() -> 0 ->> 'id')::uuid, 'hours', pg_temp.t('2027-03-02 08:00'), pg_temp.t('2027-03-02 12:00'))$$, 'P0001', 'There is no such day.', 'nor can set them');
select lives_ok($$select public.settle_pay_problem((public.waiting_pay_problems() -> 0 ->> 'id')::uuid, 'owed')$$, 'but can settle it');

-- A short day, a day that started, an old app, and a day nobody had.
select pg_temp.fresh();
select pg_temp.at('2027-03-01 12:00');
select pg_temp.keep('a', pg_temp.book('Mr. Short', '2027-03-02'));
select public.cancel_day(pg_temp.d(), 'plans', 'hours');
select is(pg_temp.cents('short_notice'), array[3750], 'two hours of a day of an hour and a half is that day');
select pg_temp.fresh();
select pg_temp.keep('a', pg_temp.book('Ms. Kim', '2027-03-02'));
select pg_temp.at('2027-03-02 08:20');
select lives_ok($$select public.cancel_day(pg_temp.d(), 'plans', 'day')$$, 'someone who is not there yet can be called off');
select is(pg_temp.cents('short_notice'), array[17500], 'and paid for it');
select pg_temp.fresh();
select pg_temp.at('2027-03-01 12:00');
select pg_temp.keep('a', pg_temp.book('Ms. Kim', '2027-03-02'));
select lives_ok($$select public.cancel_day(pg_temp.d())$$, 'an app from before still works');
select is(pg_temp.bodies('ann'), 'Your shift tomorrow is off Kim School does not need a sub. This never counts against you.', 'with the words from before');
select is((pg_temp.day_of('kim', pg_temp.d()) -> 'cancel' ->> 'can_add')::boolean, true, 'and pay can be added');
select pg_temp.keep('b', pg_temp.book('Mr. Two', '2027-03-02', null));
select lives_ok($$select public.cancel_day(pg_temp.d('b'))$$, 'a day that is still asked for needs no reason');
select is(pg_temp.day_of('kim', pg_temp.d('b')) ->> 'cancel', null, 'and has nothing to say');

-- Exactly a day before.
select pg_temp.fresh();
select pg_temp.at('2027-03-01 07:59');
select pg_temp.keep('a', pg_temp.book('Ms. Kim', '2027-03-02'));
select lives_ok($$select public.cancel_day(pg_temp.d(), 'plans')$$, '24 hours and a minute is not short');

-- Asked for again after it was paid.
select pg_temp.fresh();
select pg_temp.at('2027-03-01 12:00');
select pg_temp.keep('a', pg_temp.book('Ms. Kim', '2027-03-02'));
select public.cancel_day(pg_temp.d(), 'plans', 'hours');
select public.ask_again(pg_temp.d());
select is(pg_temp.cents('short_notice'), array[5000], 'asking again does not take it back');
select pg_temp.sign_in('ann'); select public.answer_ask((select (a ->> 'id')::uuid from jsonb_array_elements(public.my_days() -> 'asks') a where a ->> 'status' = 'waiting'), false);
select pg_temp.yes('bo', pg_temp.d());
select pg_temp.at('2027-03-02 08:00');
select pg_temp.clock_in(pg_temp.d());
select pg_temp.at('2027-03-02 15:00');
select public.clock_out(pg_temp.d(), pg_temp.t('2027-03-02 15:00'), null, 'good');
select pg_temp.sign_in('kim');
select public.set_hours(pg_temp.d(), true, pg_temp.t('2027-03-02 08:00'), pg_temp.t('2027-03-02 15:00'));
select is(pg_temp.cents('worked'), array[17500], 'Bo is owed the day he worked');
select is(pg_temp.cents('short_notice'), array[5000], 'and Ann her short notice');
select is(pg_temp.pay_of('kim') ->> 'match_id', pg_temp.match('kim', 'ann')::text, 'each with their own name');
select is(pg_temp.pay_of('kim', 'worked') ->> 'match_id', pg_temp.match('kim', 'bo')::text, 'on the same day');
select is(jsonb_array_length((select public.my_pay() -> 'waiting')), 0, 'and nothing waits');

-- The same sub again.
select pg_temp.fresh();
select pg_temp.at('2027-03-01 12:00');
select pg_temp.keep('a', pg_temp.book('Ms. Kim', '2027-03-02'));
select public.cancel_day(pg_temp.d(), 'plans', 'day');
select public.ask_again(pg_temp.d());
select pg_temp.yes('ann', pg_temp.d());
select is(pg_temp.cents('short_notice'), '{}', 'a day that is on again is not paid twice');
select is(pg_temp.state_of(pg_temp.d()), 'booked Ann', 'and Ann has it');

-- The school is closed -------------------------------------------------------------------------------------

select pg_temp.fresh();
select pg_temp.at('2027-03-01 12:00');
select pg_temp.keep('tomorrow', pg_temp.book('Ms. Kim', '2027-03-02'));
select pg_temp.keep('later', pg_temp.book('Mr. Two', '2027-03-04', 'bo'));
select pg_temp.keep('asking', pg_temp.book('Mr. Three', '2027-03-04', null));
select pg_temp.keep('other', pg_temp.book('Ms. Kim', '2027-03-05'));
select pg_temp.forget();
select throws_ok($$select public.close_days(array['2027-03-06'::date])$$, 'P0001', 'That day can not be closed.', 'weekends are closed anyway');
select throws_ok($$select public.close_days(array['2027-02-26'::date])$$, 'P0001', 'That day can not be closed.', 'and yesterday is over');
select throws_ok($$select public.close_days('{}')$$, 'P0001', 'Something is missing.', 'a day is needed');
select throws_ok($$select public.close_days(array['2027-03-02'::date, '2027-03-04'])$$, 'P0001', null, 'Ann starts in under a day, so they have to say');
select is(pg_temp.state_of(pg_temp.d('later')), 'booked Bo', 'and nothing is half done');
select is(public.my_days() -> 'closed', '[]', 'not even the day itself');
select is(public.close_days(array['2027-03-04'::date, '2027-03-02'], 'hours'), '{"told": 2, "stayed": 0}', 'two subs are told');
select is(public.close_days(array['2027-03-04'::date, '2027-03-02'], 'hours'), '{"told": 0, "stayed": 0}', 'once');
select is(public.my_days() -> 'closed', '["2027-03-02", "2027-03-04"]', 'both days are closed');
select is(pg_temp.bodies('ann'), 'Your shift tomorrow is off Kim School is closed. You get paid for the short notice. This never counts against you.', 'Ann hears it with pay');
select is(pg_temp.bodies('bo'), 'Your shift Thu, Mar 4 is off Kim School is closed. This never counts against you.', 'Bo has time to spare, and hears it without');
select is(pg_temp.cents('short_notice'), array[5000], 'only the day that is close is paid');
select is(pg_temp.state_of(pg_temp.d('asking')), 'cancelled', 'a day that was asked for is off');
select is(pg_temp.asked(pg_temp.d('asking')), null, 'and nobody is asked any more');
select is(pg_temp.state_of(pg_temp.d('other')), 'booked Ann', 'other days stay');
select is(pg_temp.marks(), 0::bigint, 'nothing goes on a record');
select ok('is closed for 2 days' = any (pg_temp.lines()), 'one line in Activity');
select is((select count(*) from unnest(pg_temp.lines()) l where l like 'is closed%'), 1::bigint, 'and only one');
select throws_ok($$select public.ask_bench(gen_random_uuid(), array(select (t ->> 'id')::uuid from jsonb_array_elements(public.my_teachers()) t where t ->> 'name' = 'Ms. Kim'), array['2027-03-04'::date], 'day')$$, 'P0001', 'The school is closed that day.', 'nobody is asked for a closed day');
select throws_ok($$select public.ask_again(pg_temp.d('later'))$$, 'P0001', 'The school is closed that day.', 'or asked again');
select pg_temp.minute();
select is(pg_temp.state_of(pg_temp.d('asking')), 'cancelled', 'and it stays that way');
select pg_temp.sign_in('rio');
select is(public.my_days() -> 'closed', '[]', 'another school is open');
select pg_temp.sign_in('ann');
select ok(not (public.my_days() ? 'closed'), 'a sub gets no list');
select pg_temp.sign_in('kim');

-- Open again.
select pg_temp.forget();
select public.open_days(array['2027-03-04'::date]); select public.open_days(array['2027-03-04'::date]);
select is(public.my_days() -> 'closed', '["2027-03-02"]', 'one day is open again');
select is(pg_temp.state_of(pg_temp.d('later')), 'cancelled Bo', 'the sub does not come back by themselves');
select is(pg_temp.alerts('bo'), '{}', 'and hears nothing');
select is(pg_temp.lines(), array['is open again for Thu, Mar 4'], 'Activity says it once');
select lives_ok($$select public.ask_again(pg_temp.d('later'))$$, 'and it can be asked for again');
select is(public.close_days(array['2027-03-04'::date]), '{"told": 0, "stayed": 0}', 'and closed again');

-- One is there already.
select pg_temp.fresh();
select pg_temp.at('2027-03-01 12:00');
select pg_temp.keep('here', pg_temp.book('Ms. Kim', '2027-03-02'));
select pg_temp.keep('coming', pg_temp.book('Mr. Two', '2027-03-02', 'bo'));
select pg_temp.at('2027-03-02 07:58');
select pg_temp.sign_in('ann'); select pg_temp.clock_in(pg_temp.d('here'));
select pg_temp.forget();
select pg_temp.sign_in('kim');
select is(public.close_days(array['2027-03-02'::date], 'none'), '{"told": 1, "stayed": 1}', 'who is there stays');
select is(pg_temp.state_of(pg_temp.d('here')), 'booked Ann', 'with her day');
select is(pg_temp.alerts('ann'), '{}', 'the school talks to her first');
select is(pg_temp.state_of(pg_temp.d('coming')), 'cancelled Bo', 'who is on the way is told');
select pg_temp.sign_in('ann');
select pg_temp.at('2027-03-02 09:00');
select public.clock_out(pg_temp.d('here'), pg_temp.t('2027-03-02 09:00'), null, 'good');
select is(pg_temp.state_of(pg_temp.d('here')), 'booked Ann', 'and her hours count');
select pg_temp.sign_in('ana');
select is(public.school_record(pg_temp.school('kim')) ->> 'cancelled_late', '0', 'a closed day is not a late cancel');
select is(public.school_record(pg_temp.school('kim')) ->> 'closed_days', '1', 'our team sees it by itself');

-- What our team counts.
select pg_temp.fresh();
select pg_temp.at('2027-03-01 12:00');
select pg_temp.keep('a', pg_temp.book('Ms. Kim', '2027-03-02')); select public.cancel_day(pg_temp.d(), 'plans', 'none'); select public.ask_again(pg_temp.d());
select pg_temp.keep('b', pg_temp.book('Mr. Two', '2027-03-05', 'bo')); select public.cancel_day(pg_temp.d('b'), 'plans');
select pg_temp.sign_in('ana');
select is(public.school_record(pg_temp.school('kim')) ->> 'cancelled_late', '1', 'one late cancel, also after asking again');
select pg_temp.sign_in('ann');
select ok(public.my_days()::text !~ 'cancelled_late' and public.my_matches()::text !~ 'cancelled_late', 'subs never see that');
select throws_ok($$select public.school_record(pg_temp.school('kim'))$$, '42501', null, 'anywhere');

-- Leaving in the middle of a day -----------------------------------------------------------------------------

create function pg_temp.at_work() returns void language plpgsql as $$
begin
  perform pg_temp.fresh();
  perform pg_temp.at('2027-03-01 12:00');
  perform pg_temp.keep('a', pg_temp.book('Ms. Kim', '2027-03-02'));
  perform pg_temp.at('2027-03-02 08:00');
  perform pg_temp.sign_in('ann');
  perform pg_temp.clock_in(pg_temp.d());
  perform pg_temp.at('2027-03-02 10:03');
  perform pg_temp.forget();
end;
$$;
select pg_temp.at_work();
select throws_ok($$select public.leave_early(pg_temp.d(), 'soon')$$, 'P0001', 'Something is missing.', 'one of four');
select pg_temp.sign_in('bo');
select throws_ok($$select public.leave_early(pg_temp.d(), 'now')$$, 'P0001', 'There is no such day.', 'only for their own day');
select pg_temp.sign_in('ann');
select public.leave_early(pg_temp.d(), 'half_hour', pg_temp.t('2027-03-02 10:03')); select public.leave_early(pg_temp.d(), 'half_hour', pg_temp.t('2027-03-02 10:03'));
select is(pg_temp.bodies('kim'), 'Ann has to leave early Ann can stay until 10:33. Someone has to be with the kids.', 'Kim hears it once');
select is((pg_temp.day_of('kim', pg_temp.d()) -> 'times' -> 'leaving' ->> 'leave_by')::timestamptz, pg_temp.t('2027-03-02 10:33'), 'and sees until when');
select isnt(pg_temp.day_of('kim', pg_temp.d()) ->> 'phone', null, 'with a number to call');
select ok(pg_temp.lines() @> array['has to leave {other} early'], 'Activity says it, and nothing about why');
select pg_temp.sign_in('ann');
select pg_temp.at('2027-03-02 10:05');
select public.leave_early(pg_temp.d(), 'now', pg_temp.t('2027-03-02 10:05'));
select alike(pg_temp.bodies('kim'), '%Ann has to go now. Someone has to be with the kids.%', 'she can change how long she has');
select pg_temp.minute();
select is(cardinality(pg_temp.alerts('kim')), 2, 'not again right away');
select pg_temp.at('2027-03-02 10:09'); select pg_temp.minute(); select pg_temp.minute();
select is((pg_temp.alerts('kim'))[3], 'Is someone with the kids?', 'one reminder');
select is(cardinality(pg_temp.alerts('kim')), 3, 'and only one');

-- Someone takes over.
select pg_temp.sign_in('rio');
select throws_ok($$select public.take_over(pg_temp.d())$$, 'P0001', 'There is no such day.', 'another school can not say it');
select pg_temp.sign_in('kim');
select public.take_over(pg_temp.d()); select public.take_over(pg_temp.d());
select is(pg_temp.alerts('ann'), array['You can go now'], 'Ann can go');
select pg_temp.sign_in('ann');
select throws_ok($$select public.stay_after_all(pg_temp.d())$$, 'P0001', 'Someone is with the kids already.', 'and not stay after all');
select pg_temp.at('2027-03-02 10:20'); select pg_temp.minute(); select pg_temp.minute();
select is(pg_temp.alerts('ann'), array['You can go now', 'Did you clock out?'], 'she is asked to clock out');
select public.clock_out(pg_temp.d(), pg_temp.t('2027-03-02 10:12'), null, 'good');
select is(cardinality(pg_temp.alerts('kim')), 3, 'nobody asks who is with the kids any more');
select pg_temp.sign_in('kim');
select public.set_hours(pg_temp.d(), true, pg_temp.t('2027-03-02 08:00'), pg_temp.t('2027-03-02 10:12'));
select is(pg_temp.cents('worked'), array[5500], 'the hours so far are owed');
select is(pg_temp.marks(), 0::bigint, 'and nothing is on her record');

-- The rest of the day.
select isnt(public.ask_rest(pg_temp.d()), null, 'the bench is asked for the rest, also after she left');
select is(public.ask_rest(pg_temp.d()), pg_temp.rest(pg_temp.d()), 'once');
select is(pg_temp.asked(pg_temp.rest(pg_temp.d())), 'Bo, Cy', 'everyone but Ann');
select is((pg_temp.day_of('kim', pg_temp.rest(pg_temp.d())) ->> 'starts_at')::timestamptz, pg_temp.t('2027-03-02 10:30'), 'from the next quarter of an hour');

-- "Until someone comes", and the next sub clocks in.
select pg_temp.at_work();
select public.leave_early(pg_temp.d(), 'until');
select is(pg_temp.bodies('kim'), 'Ann has to leave early Ann stays until someone takes over. Someone has to be with the kids.', 'she stays');
select pg_temp.sign_in('kim');
select public.ask_rest(pg_temp.d());
select is((pg_temp.day_of('kim', pg_temp.d()) ->> 'rest')::uuid, pg_temp.rest(pg_temp.d()), 'the day leads to the rest of it');
select pg_temp.yes('bo', pg_temp.rest(pg_temp.d()));
select pg_temp.sign_in('ann');
select throws_ok($$select public.stay_after_all(pg_temp.d())$$, 'P0001', 'Someone said yes to the rest of the day.', 'it is too late to stay');
select pg_temp.forget();
select pg_temp.at('2027-03-02 10:40');
select pg_temp.sign_in('bo'); select pg_temp.clock_in(pg_temp.rest(pg_temp.d()));
select is(pg_temp.alerts('ann'), array['You can go now'], 'when Bo is there, Ann can go');
select isnt((pg_temp.leave_of(pg_temp.d())).taken_at, null, 'by itself');

-- She never clocks out.
select pg_temp.at('2027-03-04 15:01'); select pg_temp.minute();
select is(pg_temp.final(pg_temp.d()), '8:00 to 10:40', 'her hours end when Bo came');

-- "I can stay."
select pg_temp.at_work();
select public.leave_early(pg_temp.d(), 'until');
select pg_temp.sign_in('kim'); select public.ask_rest(pg_temp.d());
select pg_temp.keep('rest', pg_temp.rest(pg_temp.d()));
select pg_temp.forget();
select pg_temp.sign_in('ann');
select public.stay_after_all(pg_temp.d()); select public.stay_after_all(pg_temp.d());
select is(pg_temp.alerts('kim'), array['Ann can stay'], 'Kim hears it once');
select is(pg_temp.state_of(pg_temp.d('rest')), 'cancelled', 'nobody else is needed');
select is(pg_temp.asked(pg_temp.d('rest')), null, 'or asked');
select is(pg_temp.day_of('kim', pg_temp.d('rest')), null, 'the rest is gone from the list');
select is(pg_temp.day_of('kim', pg_temp.d()) ->> 'left_at', null, 'the day is whole again');
select is(pg_temp.day_of('kim', pg_temp.d()) -> 'times' ->> 'leaving', null, 'and nobody leaves');
select pg_temp.sign_in('ann');
select public.leave_early(pg_temp.d(), 'ten', pg_temp.t('2027-03-02 10:01'));
select is(cardinality(pg_temp.alerts('kim')), 1, 'an older tap that comes late changes nothing');
select pg_temp.at('2027-03-02 11:00');
select public.leave_early(pg_temp.d(), 'ten', pg_temp.t('2027-03-02 11:00'));
select is((pg_temp.leave_of(pg_temp.d())).leave_by, pg_temp.t('2027-03-02 11:10'), 'and she can need to leave later after all');

-- She goes before anyone came, without a word more.
select pg_temp.forget();
select pg_temp.at('2027-03-02 11:10');
select public.clock_out(pg_temp.d(), pg_temp.t('2027-03-02 11:10'), null, 'good');
select is(pg_temp.bodies('kim'), 'Ann has left Is someone with the kids? Please tell us.', 'Kim hears that right away');

-- Without a connection.
select pg_temp.at_work();
select pg_temp.at('2027-03-02 10:30');
select public.leave_early(pg_temp.d(), 'ten', pg_temp.t('2027-03-02 10:03'));
select alike(pg_temp.bodies('kim'), '%Ann has to go now.%', 'a tap from half an hour ago says how it is now');
select is((pg_temp.leave_of(pg_temp.d())).leave_by, pg_temp.t('2027-03-02 10:13'), 'with the time she said');
select pg_temp.at('2027-03-04 15:01'); select pg_temp.minute();
select is(pg_temp.final(pg_temp.d()), '8:00 to 10:13', 'her hours end then when nobody says otherwise');

-- Before they are there, after they left, and near the end.
select pg_temp.fresh();
select pg_temp.at('2027-03-01 12:00');
select pg_temp.keep('a', pg_temp.book('Ms. Kim', '2027-03-02'));
select pg_temp.sign_in('ann');
select throws_ok($$select public.leave_early(pg_temp.d(), 'now')$$, 'P0001', 'Clock in first.', 'someone who is not there can not leave');
select pg_temp.sign_in('kim');
select throws_ok($$select public.ask_rest(pg_temp.d())$$, 'P0001', 'There is no such day.', 'and there is no rest');
select pg_temp.at_work();
select pg_temp.sign_in('kim');
select throws_ok($$select public.ask_rest(pg_temp.d())$$, 'P0001', 'There is no such day.', 'nor while she teaches');
select pg_temp.at('2027-03-02 14:20');
select pg_temp.sign_in('ann'); select public.leave_early(pg_temp.d(), 'half_hour');
select pg_temp.sign_in('kim');
select throws_ok($$select public.ask_rest(pg_temp.d())$$, 'P0001', 'The day is almost over.', 'under an hour nobody is asked');
select pg_temp.sign_in('ann'); select public.clock_out(pg_temp.d(), pg_temp.t('2027-03-02 14:30'), null, 'good');
select pg_temp.forget();
select lives_ok($$select public.leave_early(pg_temp.d(), 'now')$$, 'a tap that comes after they left is fine');
select is(pg_temp.alerts('kim'), '{}', 'and says nothing');

-- A sub our team paused while they teach can still leave, and a paused school can still say who is there.
select pg_temp.at_work();
select pg_temp.sign_in('ana'); select public.start_pause(pg_temp.school('kim'));
select pg_temp.sign_in('ann'); select lives_ok($$select public.leave_early(pg_temp.d(), 'until')$$, 'also at a school we paused');
select pg_temp.sign_in('kim');
select lives_ok($$select public.take_over(pg_temp.d())$$, 'which can say that someone is there');
select throws_ok($$select public.ask_rest(pg_temp.d())$$, 'P0001', 'Our team paused this account.', 'but asks nobody');
select throws_ok($$select public.close_days(array['2027-03-03'::date])$$, 'P0001', 'Our team paused this account.', 'and closes nothing');

-- A check that does not reach a booked day -----------------------------------------------------------------------

select pg_temp.fresh();
select pg_temp.at('2027-03-01 12:00');
select pg_temp.keep('a', pg_temp.book('Ms. Kim', '2027-03-10'));
select is(pg_temp.day_of('kim', pg_temp.d()) ->> 'check', null, 'nothing is wrong');
select pg_temp.correct_check('ann', '2026-03-09');
select is(pg_temp.day_of('kim', pg_temp.d()) -> 'check', '{"late": false, "runs_out": "2027-03-09", "renew_by": "2027-03-08"}', 'Kim sees which day, and by when');
select ok(not (pg_temp.day_of('ann', pg_temp.d()) ? 'check'), 'it is not on the day of the sub');
select pg_temp.minute();
select is(pg_temp.alerts('kim'), '{}', 'a week before nobody is alarmed');
select pg_temp.at('2027-03-04 09:00'); select pg_temp.minute(); select pg_temp.minute();
select is(pg_temp.bodies('kim'), 'Ann needs a new check Renew it by Mon, Mar 8 to keep Wed, Mar 10.', 'five days before, once');
select pg_temp.at('2027-03-08 23:00'); select pg_temp.minute();
select is(pg_temp.state_of(pg_temp.d()), 'booked Ann', 'the whole last day is theirs');
select pg_temp.correct_check('ann', '2027-03-08');
select pg_temp.at('2027-03-09 08:00'); select pg_temp.minute();
select is(pg_temp.state_of(pg_temp.d()), 'booked Ann', 'renewed in time, so nothing happens');
select pg_temp.correct_check('ann', '2026-03-09');
select pg_temp.forget();
select pg_temp.minute();
select is(pg_temp.state_of(pg_temp.d()), 'asking', 'not renewed, so the next sub is asked');
select is(pg_temp.asked(pg_temp.d()), 'Bo', 'never Ann');
select is(pg_temp.bodies('ann'), 'Your shift tomorrow is off Kim School needs a new check first. This never counts against you.', 'Ann hears it kindly');
select is(pg_temp.marks(), 0::bigint, 'nothing is on her record');
select is(pg_temp.day_of('kim', pg_temp.d()) -> 'lost' ->> 'how', 'check', 'Kim sees why');
select pg_temp.yes('bo', pg_temp.d());
select is((pg_temp.day_of('kim', pg_temp.d()) ->> 'again')::boolean, true, 'and that it is covered again');

-- Renewed after it was lost: she can be asked again, when it is her turn.
select pg_temp.fresh();
select pg_temp.at('2027-03-01 12:00');
select pg_temp.keep('a', pg_temp.book('Ms. Kim', '2027-03-02'));
select pg_temp.correct_check('ann', '2026-03-01'); select pg_temp.minute();
select is(pg_temp.asked(pg_temp.d()), 'Bo', 'a day that is close is asked for right away');
select pg_temp.correct_check('ann', '2027-03-01');
select pg_temp.sign_in('bo'); select public.answer_ask((select (a ->> 'id')::uuid from jsonb_array_elements(public.my_days() -> 'asks') a where a ->> 'status' = 'waiting'), false);
select is(pg_temp.asked(pg_temp.d()), 'Ann', 'after a new check Ann is asked again');
select pg_temp.yes('ann', pg_temp.d());
select is(pg_temp.day_of('kim', pg_temp.d()) ->> 'lost', null, 'and nothing was lost');

-- Someone who is there stays, whatever the date says.
select pg_temp.at_work();
select pg_temp.correct_check('ann', '2026-03-01'); select pg_temp.minute();
select is(pg_temp.state_of(pg_temp.d()), 'booked Ann', 'nobody is taken from a class');

-- Answered too late --------------------------------------------------------------------------------------------

select pg_temp.fresh();
select pg_temp.at('2027-03-02 07:10');
select pg_temp.keep('a', pg_temp.book('Ms. Kim', '2027-03-03', null));
create function pg_temp.first_ask(who_name text) returns jsonb language plpgsql as $$ begin perform pg_temp.sign_in(who_name); return public.my_days() -> 'asks' -> 0; end; $$;
select is(pg_temp.first_ask('ann') ->> 'covered_at', null, 'nobody has it yet');
select pg_temp.at('2027-03-02 12:30'); select pg_temp.minute();
select is(pg_temp.first_ask('ann') ->> 'status', 'no_answer', 'her time is over');
select pg_temp.at('2027-03-02 12:34'); select pg_temp.yes('bo', pg_temp.d());
select is(pg_temp.first_ask('ann') ->> 'why', 'covered', 'and someone else said yes');
select is((pg_temp.first_ask('ann') ->> 'covered_at')::timestamptz, pg_temp.t('2027-03-02 12:34'), 'she sees when');
select unalike(pg_temp.first_ask('ann')::text, '%Bo%', 'never who');

-- Someone leaves Subloom ----------------------------------------------------------------------------------------

reset role;
select pg_temp.fresh();
select pg_temp.at('2027-03-01 12:00');
select pg_temp.keep('a', pg_temp.book('Ms. Kim', '2027-03-02')); select public.cancel_day(pg_temp.d(), 'plans', 'day');
-- Only because all of this is one transaction: both links to Ann are cleared at once there.
update public.shifts set match_id = null;
delete from public.subs where id = pg_temp.sub('ann');
select is(pg_temp.cents('short_notice'), array[17500], 'what is owed stays when a sub leaves');
select lives_ok($$delete from public.schools where id = pg_temp.school('kim')$$, 'and a school can leave too');

select * from finish();
rollback;
