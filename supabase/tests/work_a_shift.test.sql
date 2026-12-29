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
create function pg_temp.forget() returns void language sql security definer as $$ delete from public.covers; delete from public.alerts; $$;
create function pg_temp.minute() returns void language sql security definer as $$ select private.tend_cover(c.id) from public.covers c; select private.tend_shift(x.id) from public.shifts x where x.status = 'booked'; $$;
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

-- Who may do any of this
set local role authenticated;
select pg_temp.new_day('2027-03-01 09:00', '2027-03-02');
select throws_ok('select * from public.shift_times', '42501', null, 'nobody reads the times directly');
select throws_ok('select * from public.shift_reviews', '42501', null, 'or the reviews');
select throws_ok('select * from public.shift_marks', '42501', null, 'or the marks');
select throws_ok($$select private.agree(pg_temp.d(), now(), now(), 'team')$$, '42501', null, 'the helpers are out of reach');
select throws_ok($$select private.sub_view(pg_temp.sub('ann'), pg_temp.school('kim'))$$, '42501', null, 'also the ones that changed');
select throws_ok($$select public.settle_dispute(pg_temp.d(), 'sub')$$, '42501', null, 'only the team settles things');
select throws_ok($$select public.school_record(pg_temp.school('kim'))$$, '42501', null, 'and sees a record');
select throws_ok($$select public.waiting_disputes()$$, '42501', null, 'and what is waiting');
select throws_ok($$select public.sub_is_here(pg_temp.d())$$, '42501', null, 'a sub can not act as the school');
select pg_temp.sign_in('bo');
select throws_ok($$select public.clock_in(pg_temp.d(), private.clock())$$, '42501', null, 'the clock itself is private');
select throws_ok($$select public.clock_in(pg_temp.d(), pg_temp.t('2027-03-02 07:50'))$$, 'P0001', 'There is no such day.', 'someone else can not clock in');
select throws_ok($$select public.say_sure(pg_temp.d())$$, 'P0001', 'There is no such day.', 'or say they come');
select is(public.day_plan(pg_temp.d()), null, 'or read the plan');
select pg_temp.sign_in('rio');
select throws_ok($$select public.sub_is_here(pg_temp.d())$$, 'P0001', 'There is no such day.', 'another school can not either');
select throws_ok($$select public.set_hours(pg_temp.d(), false)$$, 'P0001', 'There is no such day.', 'or set the hours');

-- The evening before
select pg_temp.at('2027-03-01 17:59');
select pg_temp.minute();
select is(pg_temp.alerts('ann'), '{}', 'nothing before 6:00');
select pg_temp.at('2027-03-01 18:00');
select pg_temp.minute(); select pg_temp.minute();
select is(pg_temp.alerts('ann'), array['See you tomorrow?'], 'one reminder at 6:00');
select pg_temp.sign_in('ann');
select public.say_sure(pg_temp.d()); select public.say_sure(pg_temp.d());
select pg_temp.sign_in('kim');
select is((public.my_days() -> 'days' -> 0 -> 'times' ->> 'sure_at')::timestamptz, pg_temp.t('2027-03-01 18:00'), 'the school sees they are sure');

-- On the way
select pg_temp.at('2027-03-02 07:39');
select pg_temp.minute();
select is(pg_temp.alerts('ann'), array['See you tomorrow?'], 'nothing more yet');
select pg_temp.at('2027-03-02 07:40');
select pg_temp.minute(); select pg_temp.minute();
select is(pg_temp.alerts('ann'), array['See you tomorrow?', 'On your way?'], 'asked 20 minutes before');
select pg_temp.sign_in('ann');
select throws_ok($$select public.say_on_way(pg_temp.d(), 'soon')$$, 'P0001', 'Something is missing.', 'only the answers we know');
select public.say_on_way(pg_temp.d(), 'almost');
select is(pg_temp.alerts('kim'), '{}', 'almost there is no alert');
select public.say_on_way(pg_temp.d(), 'late_10'); select public.say_on_way(pg_temp.d(), 'late_10');
select is(pg_temp.alerts('kim'), array['Ann is running late'], 'being late is one');

-- Not here yet. Ten minutes late moves everything by ten.
select pg_temp.at('2027-03-02 08:14');
select pg_temp.minute();
select ok(not 'Are you there?' = any (pg_temp.alerts('ann')), 'they said they are late, so we wait');
select pg_temp.at('2027-03-02 08:15');
select pg_temp.minute(); select pg_temp.minute();
select is((select count(*)::int from unnest(pg_temp.alerts('ann')) a where a = 'Are you there?'), 1, 'five minutes after that we ask them');
select is(pg_temp.alerts('kim'), array['Ann is running late'], 'the school not yet');
select pg_temp.sign_in('kim');
select throws_ok($$select public.sub_not_here(pg_temp.d())$$, 'P0001', 'It is too early to say that.', 'and it can not give up on them yet');
select pg_temp.at('2027-03-02 08:20');
select pg_temp.minute(); select pg_temp.minute();
select is(pg_temp.alerts('kim'), array['Ann is running late', 'Ann is not here yet'], 'ten minutes after that the school hears it');

-- Clocking in, and what opens with it
select pg_temp.sign_in('ann');
select is(public.day_plan(pg_temp.d()) -> 'kids', 'null'::jsonb, 'nothing about the kids before clocking in');
select is(public.day_plan(pg_temp.d()) ->> 'has_kids', 'true', 'only that there is something');
select pg_temp.at('2027-03-02 08:31');
select public.clock_in(pg_temp.d(), pg_temp.t('2027-03-02 08:22:40'));
select is((pg_temp.times(pg_temp.d())).in_at, pg_temp.t('2027-03-02 08:22'), 'the time of the tap is what counts, to the minute');
select public.clock_in(pg_temp.d(), pg_temp.t('2027-03-02 08:30'));
select is((pg_temp.times(pg_temp.d())).in_at, pg_temp.t('2027-03-02 08:22'), 'a second try changes nothing');
select is((pg_temp.alerts('kim'))[3], 'Ann is here', 'the school hears it once');
select is(cardinality(pg_temp.alerts('kim')), 3, 'and only once');
select is(public.day_plan(pg_temp.d()) -> 'kids', '{"allergies": "Leo: peanuts", "pickup": "Leo: Grandma"}'::jsonb, 'now the kids to know are open');
select throws_ok($$select public.back_out(pg_temp.d(), 'sick')$$, 'P0001', 'This day already started.', 'cancelling is over');
select pg_temp.sign_in('bo');
select is(public.day_plan(pg_temp.d()), null, 'still closed for anyone else');
select pg_temp.sign_in('kim');
select throws_ok($$select public.cancel_day(pg_temp.d())$$, 'P0001', 'The sub is already there.', 'the school can not send them off');
select throws_ok($$select public.sub_not_here(pg_temp.d())$$, 'P0001', 'The sub is already there.', 'or say they are missing');
select throws_ok($$select public.set_hours(pg_temp.d(), true, pg_temp.t('2027-03-02 08:22'), pg_temp.t('2027-03-02 08:30'))$$, 'P0001', 'This day is still going.', 'or settle the hours');
select throws_ok($$select public.rate_sub(pg_temp.d(), 5, true)$$, 'P0001', 'Reviews are closed.', 'or review it');
-- Taken off the bench in the middle of the day: the class keeps its teacher.
reset role;
savepoint bench;
update public.matches set status = 'ended', ended_by = 'school', ended_at = now() where id = (select match_id from public.shifts where id = pg_temp.d());
select is(pg_temp.status(pg_temp.d()), 'booked', 'a day someone is working goes on');
rollback to bench;
set local role authenticated;

-- Clocking out
select pg_temp.sign_in('ann');
select pg_temp.at('2027-03-02 15:10');
select pg_temp.minute(); select pg_temp.minute();
select is((select count(*)::int from unnest(pg_temp.alerts('ann')) a where a = 'Did you clock out?'), 1, 'one reminder to clock out');
select isnt(public.day_plan(pg_temp.d()) -> 'kids', 'null'::jsonb, 'late pickups still have the list');
select pg_temp.at('2027-03-02 16:00');
select is(public.day_plan(pg_temp.d()), null, 'an hour after the day it closes by itself');
select pg_temp.at('2027-03-02 15:12');
select throws_ok($$select public.clock_out(pg_temp.d(), pg_temp.t('2027-03-02 08:00'))$$, 'P0001', 'Those times do not fit.', 'out before in');
select throws_ok($$select public.clock_out(pg_temp.d(), pg_temp.t('2027-03-02 15:10'), pg_temp.t('2027-03-02 05:00'))$$, 'P0001', 'Those times do not fit.', 'or hours before the day');
select public.clock_out(pg_temp.d(), pg_temp.t('2027-03-02 15:12:20'), null, 'good', ' Great class ');
select public.clock_out(pg_temp.d(), pg_temp.t('2027-03-02 15:20'));
select is((pg_temp.times(pg_temp.d())).out_at, pg_temp.t('2027-03-02 15:12'), 'out once');
select is((pg_temp.times(pg_temp.d())).note, 'Great class', 'with the note');
select ok(not (pg_temp.times(pg_temp.d())).fixed, 'and no hand changed the times');
select is(public.day_plan(pg_temp.d()), null, 'everything about the class closes');
select is(public.my_days() ->> 'done', '1', 'one more day done');
select is(public.my_days() -> 'days' -> 0 ->> 'arrive', null, 'also which door');

-- The school says the hours are right
select pg_temp.at('2027-03-02 17:29');
select pg_temp.minute();
select ok(not 'How was Ann today?' = any (pg_temp.alerts('kim')), 'not before 5:30');
select pg_temp.at('2027-03-02 17:30');
select pg_temp.minute(); select pg_temp.minute();
select is((select count(*)::int from unnest(pg_temp.alerts('kim')) a where a = 'How was Ann today?'), 1, 'one reminder at 5:30');
select pg_temp.sign_in('kim');
select is(public.my_days() -> 'days' -> 0 -> 'times' ->> 'note', 'Great class', 'the note is there to read');
select public.set_hours(pg_temp.d(), true, pg_temp.t('2027-03-02 08:22'), pg_temp.t('2027-03-02 15:12'));
select public.set_hours(pg_temp.d(), true, pg_temp.t('2027-03-02 08:22'), pg_temp.t('2027-03-02 15:12'));
select is(pg_temp.state(pg_temp.d()), 'agreed', 'the same times settle it');
select is(pg_temp.final(pg_temp.d()), '8:22 to 3:12', 'with those hours');
select throws_ok($$select public.set_hours(pg_temp.d(), false)$$, 'P0001', 'There is no such day.', 'and that is final');

-- Reviews: closed until both are in
select throws_ok($$select public.rate_sub(pg_temp.d(), 6, true)$$, '23514', null, 'five stars is the most');
select throws_ok($$select public.rate_sub(pg_temp.d(), 5, true, '{lovely}')$$, '23514', null, 'only the words we know');
select public.rate_sub(pg_temp.d(), 2, false, '{late}'); select public.rate_sub(pg_temp.d(), 5, true);
select is(public.my_days() -> 'days' -> 0 -> 'review', '{"tags": ["late"], "again": false, "stars": 2}'::jsonb, 'the first one stays');
select pg_temp.sign_in('ann');
select is(public.my_days() -> 'days' -> 0 -> 'their_review', 'null'::jsonb, 'Ann does not see it yet');
select throws_ok($$select public.rate_school(pg_temp.d(), '{"plan":"yes"}', true)$$, 'P0001', 'Something is missing.', 'every question needs an answer');
select public.rate_school(pg_temp.d(), '{"plan":"yes","friendly":"somewhat","safe":"yes","described":"no","extra":"x"}', true);
select is(public.my_days() -> 'days' -> 0 -> 'their_review', '{"tags": ["late"], "stars": 2}'::jsonb, 'now she does, without "not again"');
select is(public.my_days() -> 'rating', 'null'::jsonb, 'one review is not a rating');
select pg_temp.sign_in('kim');
select is(public.my_days() -> 'days' -> 0 -> 'their_review', '{"tags": [], "answers": {"plan": "yes", "safe": "yes", "friendly": "somewhat", "described": "no"}}'::jsonb, 'and so does the school');
select is((public.my_days() -> 'days' -> 0 ->> 'can_review')::boolean, true, 'open for a week');
select pg_temp.at('2027-03-09 15:01');
select is((public.my_days() -> 'days' -> 0 ->> 'can_review')::boolean, false, 'and then not');

-- Three reviews make a rating
reset role;
select is(private.sub_rating(pg_temp.sub('ann')), null, 'still nothing after one');
insert into public.shifts (cover_id, school_id, teacher_id, day, starts_at, ends_at) select cover_id, school_id, teacher_id, day - n, starts_at - n * interval '1 day', ends_at - n * interval '1 day' from public.shifts, generate_series(6, 7) n where id = pg_temp.d();
insert into public.shift_reviews (shift_id, side, school_id, sub_id, stars, again) select id, 'school', school_id, pg_temp.sub('ann'), 5, true from public.shifts where id <> pg_temp.d();
insert into public.shift_reviews (shift_id, side, school_id, sub_id, answers, again) select id, 'sub', school_id, pg_temp.sub('ann'), '{}', true from public.shifts where id <> pg_temp.d();
select is(private.sub_rating(pg_temp.sub('ann')), '{"count": 3, "stars": 4.0}'::jsonb, 'three make one');
select is(private.sub_view(pg_temp.sub('ann'), pg_temp.school('rio')) -> 'rating', '{"count": 3, "stars": 4.0}'::jsonb, 'other schools see it');
select is(private.school_card(pg_temp.school('kim'), pg_temp.sub('bo')) -> 'rating', '{"again": 3, "count": 3}'::jsonb, 'and subs see who would go back');
set local role authenticated;

-- The school says something else
select pg_temp.new_day('2027-03-01 09:00', '2027-03-02');
select pg_temp.at('2027-03-02 07:50');
select public.clock_in(pg_temp.d(), pg_temp.t('2027-03-02 07:50'));
select pg_temp.at('2027-03-02 15:00');
select public.clock_out(pg_temp.d(), pg_temp.t('2027-03-02 15:00'), pg_temp.t('2027-03-02 07:45'));
select ok((pg_temp.times(pg_temp.d())).fixed, 'a changed time says so');
select pg_temp.sign_in('kim');
select public.set_hours(pg_temp.d(), true, pg_temp.t('2027-03-02 08:10'), pg_temp.t('2027-03-02 15:00'), 'Came at 8:10');
select is(pg_temp.state(pg_temp.d()), 'changed', 'now Ann has to look');
select is((pg_temp.alerts('ann'))[cardinality(pg_temp.alerts('ann'))], 'Is this right?', 'and hears it');
select pg_temp.sign_in('ann');
savepoint asked;
select public.answer_hours(pg_temp.d(), true); select public.answer_hours(pg_temp.d(), true);
select is(pg_temp.final(pg_temp.d()), '8:10 to 3:00', 'her yes takes the hours of the school');
rollback to asked;
select pg_temp.at('2027-03-04 15:00');
select pg_temp.minute();
select is(pg_temp.final(pg_temp.d()), '8:10 to 3:00', 'two days without an answer do too');
rollback to asked;
select throws_ok($$select public.answer_hours(pg_temp.d(), false, ' ')$$, 'P0001', 'Something is missing.', 'a no needs words');
select public.answer_hours(pg_temp.d(), false, 'I was at the side door at 7:45');
select is(pg_temp.state(pg_temp.d()), 'answered', 'then the school looks once more');
select is((pg_temp.alerts('kim'))[cardinality(pg_temp.alerts('kim'))], 'Ann sees it differently', 'and hears it');
select pg_temp.sign_in('kim');
savepoint answered;
select public.settle_hours(pg_temp.d(), true);
select is(pg_temp.final(pg_temp.d()), '7:45 to 3:00', 'the school can take hers');
rollback to answered;
select pg_temp.at('2027-03-04 15:01');
select pg_temp.minute();
select is(pg_temp.state(pg_temp.d()), 'disputed', 'no answer goes to our team');
rollback to answered;
select public.settle_hours(pg_temp.d(), false); select public.settle_hours(pg_temp.d(), false);
select pg_temp.sign_in('ana');
select is(public.waiting_disputes() -> 0 ->> 'kind', 'hours', 'the team has it on the list');
select is(public.open_dispute(pg_temp.d()) ->> 'sub_words', 'I was at the side door at 7:45', 'with both sides');
select is(public.open_dispute(pg_temp.d()) ->> 'school_words', 'Came at 8:10', 'of it');
select is(public.school_record(pg_temp.school('kim')) ->> 'covered', '0', 'it does not count until it is settled');
select throws_ok($$select public.settle_dispute(pg_temp.d(), 'both')$$, 'P0001', 'Something is missing.', 'one side is right');
select public.settle_dispute(pg_temp.d(), 'sub'); select public.settle_dispute(pg_temp.d(), 'school');
select is(pg_temp.final(pg_temp.d()), '7:45 to 3:00', 'decided once');
select is(public.waiting_disputes(), '[]', 'and off the list');
select is(public.open_dispute(pg_temp.d()) ->> 'settled', 'sub', 'the page still says how');
select is(public.sub_record(pg_temp.sub('ann')) ->> 'covered', '1', 'now it counts');
select is((pg_temp.alerts('kim'))[cardinality(pg_temp.alerts('kim'))], 'We looked at today', 'both sides hear it');

-- Forgot to clock out, or in
select pg_temp.new_day('2027-03-01 09:00', '2027-03-02');
select pg_temp.at('2027-03-02 07:55');
select public.clock_in(pg_temp.d(), pg_temp.t('2027-03-02 07:55'));
select pg_temp.at('2027-03-02 18:00');
select pg_temp.sign_in('kim');
savepoint quiet;
select public.set_hours(pg_temp.d(), true, pg_temp.t('2027-03-02 07:55'), pg_temp.t('2027-03-02 15:00'));
select is(pg_temp.state(pg_temp.d()), 'agreed', 'the booked end stands in for a missing one');
select pg_temp.sign_in('ann');
select public.clock_out(pg_temp.d(), pg_temp.t('2027-03-02 15:30'));
select is(pg_temp.state(pg_temp.d()), 'answered', 'her own time, sent later, asks the school again');
rollback to quiet;
select pg_temp.at('2027-03-04 15:00');
select pg_temp.minute();
select is(pg_temp.final(pg_temp.d()), '7:55 to 3:00', 'nobody said anything, so the clock counts');
rollback to quiet;
select pg_temp.new_day('2027-03-01 09:00', '2027-03-02');
select pg_temp.at('2027-03-04 15:00');
select pg_temp.minute();
select is(pg_temp.state(pg_temp.d()), 'unknown', 'nobody clocked in and nobody said a thing');
select pg_temp.sign_in('ann');
select public.clock_out(pg_temp.d(), pg_temp.t('2027-03-02 15:00'), pg_temp.t('2027-03-02 08:00'));
select is(pg_temp.state(pg_temp.d()), 'open', 'she can still say when she was there');

-- Without a phone: the school lets her in, and her own tap comes later
select pg_temp.new_day('2027-03-01 09:00', '2027-03-02');
select throws_ok($$select public.clock_in(pg_temp.d(), pg_temp.t('2027-03-02 07:50'))$$, 'P0001', 'It is too early to clock in.', 'nobody clocks in the day before');
select pg_temp.at('2027-03-02 07:28');
select throws_ok($$select public.clock_in(pg_temp.d(), pg_temp.t('2027-03-02 07:28'))$$, 'P0001', 'It is too early to clock in.', 'or more than half an hour early');
select pg_temp.at('2027-03-02 08:12');
select pg_temp.sign_in('kim');
select public.sub_is_here(pg_temp.d()); select public.sub_is_here(pg_temp.d());
select is((pg_temp.times(pg_temp.d())).in_by, 'school', 'the school said it');
select pg_temp.sign_in('ann');
select isnt(public.day_plan(pg_temp.d()) -> 'kids', 'null'::jsonb, 'so the lists open for her');
select public.clock_in(pg_temp.d(), pg_temp.t('2027-03-02 07:52'));
select is((pg_temp.times(pg_temp.d())).in_at, pg_temp.t('2027-03-02 07:52'), 'her earlier tap counts');
select is(pg_temp.alerts('kim'), '{}', 'the school knows already');
select pg_temp.at('2027-03-02 15:05');
select public.clock_out(pg_temp.d(), pg_temp.t('2027-03-02 15:05'), null, 'happened', 'Leo fell.');
select is(pg_temp.alerts('kim'), array['Something happened today'], 'a hard day goes to the school at once');
select ok(not exists (select 1 from unnest(pg_temp.alerts('kim')) a where a like '%Leo%'), 'without what happened');

-- Cancelling
select pg_temp.new_day('2027-03-01 09:00', '2027-03-04');
select public.back_out(pg_temp.d(), 'sick'); select public.back_out(pg_temp.d(), 'sick');
select is(pg_temp.status(pg_temp.d()), 'asking', 'the day opens again');
select is(pg_temp.alerts('kim'), array['Ann cannot come Thu, Mar 4'], 'the school hears it');
select is((pg_temp.alerts('bo'))[1] is not null, true, 'and the next one is asked at once');
select pg_temp.sign_in('kim');
select is(public.my_days() -> 'days' -> 0 -> 'marks' -> 0 ->> 'short', 'false', 'three days before is not short');
select ok(not (public.my_days() -> 'days' -> 0 -> 'marks' -> 0) ? 'reason', 'the school never gets the reason');
select throws_ok($$select public.count_mark(pg_temp.mark(pg_temp.d()), true)$$, 'P0001', 'There is no such day.', 'and it can not count');

select pg_temp.new_day('2027-03-01 09:00', '2027-03-02');
select pg_temp.at('2027-03-02 08:03');
select public.back_out(pg_temp.d(), 'travel');
select is(pg_temp.status(pg_temp.d()), 'asking', 'also just after the start, for as long as they are not in');
reset role;
select is((select starts_at from public.shifts where id = pg_temp.d()), pg_temp.t('2027-03-02 08:15'), 'the next one starts at the next quarter');
set local role authenticated;
select pg_temp.sign_in('kim');
select is(pg_temp.counts(pg_temp.mark(pg_temp.d())), false, 'nothing counts by itself');
savepoint short;
select public.count_mark(pg_temp.mark(pg_temp.d()), false); select public.count_mark(pg_temp.mark(pg_temp.d()), true);
select is(pg_temp.counts(pg_temp.mark(pg_temp.d())), false, '"we agreed" ends it');
rollback to short;
select public.count_mark(pg_temp.mark(pg_temp.d()), true);
select is(pg_temp.counts(pg_temp.mark(pg_temp.d())), false, 'she can answer first');
select is((pg_temp.alerts('ann'))[1], 'Your side counts too', 'and hears it');
select pg_temp.sign_in('ann');
select is(public.my_days() -> 'marks' -> 0 ->> 'kind', 'cancel', 'it is in her app');
savepoint said;
select pg_temp.at('2027-03-04 08:04');
select is(pg_temp.counts(pg_temp.mark(pg_temp.d())), true, 'no answer in two days, and it counts');
select throws_ok($$select public.answer_mark(pg_temp.mark(pg_temp.d()), 'told_first', 'x')$$, 'P0001', 'The two days are over.', 'too late to answer');
rollback to said;
select public.answer_mark(pg_temp.mark(pg_temp.d()), 'right');
select is(pg_temp.counts(pg_temp.mark(pg_temp.d())), true, '"they are right" counts right away');
rollback to said;
select public.answer_mark(pg_temp.mark(pg_temp.d()), 'told_first', 'I called at 6'); select public.answer_mark(pg_temp.mark(pg_temp.d()), 'right');
select pg_temp.at('2027-03-08 09:00');
select is(pg_temp.counts(pg_temp.mark(pg_temp.d())), false, 'a different story waits for our team, however long');
select pg_temp.sign_in('ana');
select is(public.open_dispute(pg_temp.mark(pg_temp.d())) ->> 'reason', 'travel', 'who can read why');
select public.settle_dispute(pg_temp.mark(pg_temp.d()), 'school');
select is(public.sub_record(pg_temp.sub('ann')) ->> 'late_cancels', '1', 'and decides');
select is(public.school_record(pg_temp.school('kim')) ->> 'late_cancels', '1', 'for both pages');

-- Someone who does not come
select pg_temp.new_day('2027-03-01 09:00', '2027-03-02');
select pg_temp.at('2027-03-02 08:10');
select pg_temp.sign_in('kim');
select public.sub_not_here(pg_temp.d()); select public.sub_not_here(pg_temp.d());
select is(pg_temp.status(pg_temp.d()), 'asking', 'the day goes on without them');
select is((pg_temp.alerts('ann'))[1], 'Were you there?', 'and we ask them');
select is(jsonb_array_length(public.my_days() -> 'days' -> 0 -> 'marks'), 1, 'one mark, however often they tapped');
select ok(not exists (select 1 from jsonb_array_elements(public.my_days() -> 'days' -> 0 -> 'line') l where l ->> 'name' like 'Ann%' and l ->> 'state' <> 'out'), 'Ann is not asked again');
select pg_temp.sign_in('ann');
select throws_ok($$select public.clock_in(pg_temp.d(), pg_temp.t('2027-03-02 08:11'))$$, 'P0001', 'There is no such day.', 'the day is not hers any more');
select is(public.my_days() -> 'marks' -> 0 ->> 'school', 'Kim School', 'but she can answer');
select pg_temp.at('2027-03-02 14:40');
select pg_temp.new_day('2027-03-01 09:00', '2027-03-02');
select pg_temp.at('2027-03-02 14:40');
select pg_temp.sign_in('kim');
select public.sub_not_here(pg_temp.d());
select is(pg_temp.status(pg_temp.d()), 'nobody', 'with twenty minutes left nobody else is asked');

-- The same, said after the day
select pg_temp.new_day('2027-03-01 09:00', '2027-03-02');
select pg_temp.at('2027-03-02 16:00');
select pg_temp.sign_in('kim');
select public.set_hours(pg_temp.d(), false); select public.set_hours(pg_temp.d(), false);
select is(pg_temp.state(pg_temp.d()), 'missed', 'they did not come');
select pg_temp.sign_in('ann');
select throws_ok($$select public.rate_school(pg_temp.d(), '{"plan":"no","friendly":"no","safe":"no","described":"no"}', false)$$, 'P0001', 'Reviews are closed.', 'no review for a day nobody worked');
select public.answer_mark(pg_temp.mark(pg_temp.d()), 'was_there', 'Ask Pat');
select pg_temp.sign_in('ana');
select public.settle_dispute(pg_temp.mark(pg_temp.d()), 'sub');
select is(pg_temp.final(pg_temp.d()), '8:00 to 3:00', 'she was there, so the booked hours count');
select is(public.sub_record(pg_temp.sub('ann')) ->> 'no_shows', '0', 'and nothing is on her record');

-- El Paso is an hour behind: everything an hour later on Austin's clock
select pg_temp.new_day('2027-03-01 09:00', '2027-03-02', 'rio');
select pg_temp.at('2027-03-01 18:30');
select pg_temp.minute();
select is(pg_temp.alerts('ann'), '{}', '6:30 in Austin is 5:30 there');
select pg_temp.at('2027-03-01 19:00');
select pg_temp.minute();
select is(pg_temp.alerts('ann'), array['See you tomorrow?'], 'at 6:00 there');
select pg_temp.at('2027-03-02 08:40');
select pg_temp.minute();
select is((pg_temp.alerts('ann'))[2], 'On your way?', 'and 20 minutes before their 8:00');

-- A late yes gets time to drive
select pg_temp.new_day('2027-03-02 07:55', '2027-03-02');
select pg_temp.at('2027-03-02 08:20');
select pg_temp.minute();
select is(pg_temp.alerts('ann'), '{}', 'nobody chases someone who said yes at 7:55');
select is(pg_temp.alerts('kim'), '{}', 'and the school hears nothing yet');
select pg_temp.at('2027-03-02 08:35');
select pg_temp.minute();
select is(pg_temp.alerts('kim'), array['Ann is not here yet'], 'forty minutes after the yes it does');

reset role;
select ok(not exists (select 1 from public.alerts where title || body ~* 'maple|street|leo|peanut|side door|ms\.'), 'no alert says where, who or anything about kids');
select * from finish();
rollback;
