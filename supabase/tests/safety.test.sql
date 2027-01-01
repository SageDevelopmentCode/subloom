-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Kim runs a school in Austin and Rio another. Ann, Bo and Cy are on both benches. Ana is on the team. Dee is new.
create temp table who (name text primary key, id uuid default gen_random_uuid());
insert into who (name) values ('kim'), ('rio'), ('ann'), ('bo'), ('cy'), ('ana'), ('dee');
grant select on who to authenticated;
delete from public.subs;
delete from public.schools;
delete from public.alerts;
delete from private.known_people;
delete from private.activity;
insert into auth.users (id, email, aud, role, email_confirmed_at) select id, name || '@pgtap.test', 'authenticated', 'authenticated', now() from who;
insert into public.admins (user_id) select id from who where name = 'ana';
update public.profiles p set role = 'school', full_name = initcap(w.name) || ' Alvarez', phone = '+15550100101' from who w where w.id = p.id and w.name in ('kim', 'rio');
update public.profiles p set role = 'sub', full_name = initcap(w.name) || ' Lastname', phone = '+1555010011' || length(w.name) from who w where w.id = p.id and w.name in ('ann', 'bo', 'cy', 'dee');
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
  perform private.tend_reports();
  perform private.tend_cover(c.id) from public.covers c;
  perform private.tend_shift(x.id) from public.shifts x where x.status = 'booked';
end;
$$;
create function pg_temp.alerts(who_name text) returns text[] language sql security definer as $$ select array(select title from public.alerts where user_id = pg_temp.person(who_name) order by created_at, title); $$;
create function pg_temp.bodies(who_name text) returns text language sql security definer as $$ select string_agg(title || ' ' || body, ' | ') from public.alerts where user_id = pg_temp.person(who_name); $$;
create function pg_temp.state_of(shift uuid) returns text language sql security definer as $$ select x.status || coalesce(' ' || private.name_of_sub(x.sub_id), '') from public.shifts x where x.id = shift; $$;
create function pg_temp.asked(shift uuid) returns text language sql security definer as $$ select string_agg(private.name_of_sub(a.sub_id), ', ' order by a.asked_at, private.name_of_sub(a.sub_id)) from public.asks a join public.ask_days d on d.ask_id = a.id where d.shift_id = shift and a.status = 'waiting'; $$;
create function pg_temp.pause_of(who_name text) returns uuid language sql security definer as $$ select id from public.team_pauses where person = pg_temp.person(who_name) and ended_at is null; $$;
create function pg_temp.day_of(who_name text, shift uuid) returns jsonb language plpgsql as $$
begin
  perform pg_temp.sign_in(who_name);
  return (select d from jsonb_array_elements(public.my_days() -> 'days') d where (d ->> 'id')::uuid = shift);
end;
$$;
create function pg_temp.no_pings() returns void language sql security definer as $$ delete from realtime.messages; $$;
create function pg_temp.pings(who_name text) returns bigint language sql security definer as $$ select count(*) from realtime.messages where topic = 'person:' || pg_temp.person(who_name); $$;
create function pg_temp.posts() returns text language sql security definer as $$ select coalesce(string_agg(convert_from(body, 'UTF8'), ' | '), '') from net.http_request_queue where url = 'http://signups.test/hook'; $$;
create function pg_temp.lines() returns text[] language sql security definer as $$ select array(select words from private.activity where person is null order by at, words); $$;
create function pg_temp.fresh() returns void language sql security definer as $$
  delete from public.team_pauses; delete from public.match_reports; delete from public.covers; delete from public.alerts; delete from net.http_request_queue; delete from private.activity;
  update public.matches set status = 'bench', ended_by = null, ended_at = null where true;
  update public.subs set status = 'approved'; update public.schools set status = 'approved';
  delete from private.known_people; delete from public.team_asks;
$$;
select vault.create_secret('http://signups.test/hook', 'DISCORD_SIGNUPS_WEBHOOK_URL') where not exists (select 1 from vault.secrets where name = 'DISCORD_SIGNUPS_WEBHOOK_URL');
create temp table ids (name text primary key, id uuid default gen_random_uuid());
insert into ids (name) values ('one'), ('two'), ('three'), ('note');
grant select on ids to authenticated;
create function pg_temp.id(what text) returns uuid language sql as $$ select id from ids where name = what; $$;

-- Who may do any of this ------------------------------------------------------------------------------

set local role authenticated;
select pg_temp.at('2027-03-01 09:00');
select pg_temp.sign_in('kim');
select throws_ok('select * from public.team_pauses', '42501', null, 'nobody reads the pauses directly');
select throws_ok('select * from public.pause_days', '42501', null, 'or the days');
select throws_ok('select * from public.match_report_notes', '42501', null, 'or what was added');
select throws_ok('select * from public.team_asks', '42501', null, 'or who asked for a call');
select throws_ok('select * from private.known_people', '42501', null, 'or who was taken off');
select throws_ok($$select private.hold_person(null, pg_temp.sub('ann'), null, null)$$, '42501', null, 'the helpers are out of reach');
select throws_ok($$select private.look_alikes(pg_temp.person('ann'))$$, '42501', null, 'all of them');
select throws_ok($$select public.start_pause(pg_temp.sub('ann'))$$, '42501', null, 'a school can not pause a sub for everyone');
select throws_ok($$select public.end_pause(gen_random_uuid())$$, '42501', null, 'or end it');
select throws_ok($$select public.tell_paused(gen_random_uuid(), 'Hi')$$, '42501', null, 'or write to someone who is paused');
select throws_ok($$select public.decide_report(gen_random_uuid(), 'none')$$, '42501', null, 'or decide');
select throws_ok($$select public.read_report(gen_random_uuid())$$, '42501', null, 'or read a report');
select throws_ok($$select public.waiting_people()$$, '42501', null, 'or see who waits');
select throws_ok($$select public.safety_of(pg_temp.sub('ann'))$$, '42501', null, 'or what there is about someone');
select throws_ok($$select public.settle_ask(gen_random_uuid())$$, '42501', null, 'or settle it');

-- A worry without a day together waits for the team -----------------------------------------------------

select is(public.send_report(pg_temp.id('one'), pg_temp.match('kim', 'ann'), 'child', true, ' Secret words '), false, 'without a day together nobody is paused');
select is(public.send_report(pg_temp.id('one'), pg_temp.match('kim', 'ann'), 'child', true, ' Secret words '), false, 'sending it twice is fine');
select is(jsonb_array_length(public.my_reports()), 1, 'and still one report');
select is(public.my_reports() -> 0 ->> 'name', 'Ann', 'about Ann');
select is((public.my_reports() -> 0 ->> 'read_by')::timestamptz, pg_temp.t('2027-03-02 09:00'), 'read in a day');
select is((public.my_reports() -> 0 ->> 'decide_by')::timestamptz, pg_temp.t('2027-03-04 09:00'), 'decided in three');
select throws_ok($$select public.send_report(gen_random_uuid(), pg_temp.match('kim', 'ann'), 'because')$$, '23514', null, 'a report has a reason');
select pg_temp.sign_in('rio');
select throws_ok($$select public.send_report(gen_random_uuid(), pg_temp.match('kim', 'ann'), 'child')$$, 'P0001', 'There is no such match.', 'someone else can not report it');
select throws_ok($$select public.add_to_report(gen_random_uuid(), pg_temp.id('one'), 'More')$$, 'P0001', 'This report is closed.', 'or add to it');
select is(public.my_reports(), '[]', 'or see it');
select pg_temp.sign_in('ann');
select is(public.my_reports(), '[]', 'whoever it is about sees nothing');
select unalike(public.my_matches()::text, '%report%', 'anywhere');
select throws_ok($$select public.add_to_report(gen_random_uuid(), pg_temp.id('one'), 'More')$$, 'P0001', 'This report is closed.', 'and can not find out');
select pg_temp.sign_in('kim');
select public.add_to_report(pg_temp.id('note'), pg_temp.id('one'), ' More of it '); select public.add_to_report(pg_temp.id('note'), pg_temp.id('one'), ' More of it ');
select throws_ok($$select public.add_to_report(gen_random_uuid(), pg_temp.id('one'), '  ')$$, 'P0001', 'Something is missing.', 'nothing is nothing');
select is(public.my_reports() -> 0 ->> 'added', '1', 'adding twice is once');
select is(pg_temp.alerts('ann'), '{}', 'Ann hears nothing');
select alike(pg_temp.posts(), '%Safety report. Read it now.%', 'the team hears');
select alike(pg_temp.posts(), '%Someone added to a report%', 'both');
select ok(pg_temp.posts() !~* 'secret|more of it|ann|kim|child', 'and never who or what');
select is(pg_temp.lines(), array['A safety report came in'], 'nor in the Activity list');

-- The promises. Discord hears once before each
select pg_temp.at('2027-03-02 02:59'); select pg_temp.minute();
select unalike(pg_temp.posts(), '%within%', 'nothing before 18 hours');
select pg_temp.at('2027-03-02 03:00'); select pg_temp.minute(); select pg_temp.minute();
select is((select count(*) from regexp_matches(pg_temp.posts(), 'Read this report within 6 hours', 'g')), 1::bigint, 'once at 18 hours');
select pg_temp.sign_in('ana');
select is(public.open_report(pg_temp.id('one')) -> 'notes' -> 0 ->> 'body', 'More of it', 'the team sees what was added');
select pg_temp.no_pings();
select public.read_report(pg_temp.id('one'));
select is(pg_temp.pings('kim'), 1::bigint, 'the phone of whoever told us looks again');
select is(pg_temp.pings('ann'), 0::bigint, 'and nobody else''s');
select pg_temp.sign_in('kim');
select is((public.my_reports() -> 0 ->> 'read_at')::timestamptz, pg_temp.t('2027-03-02 03:00'), 'and Kim sees that someone read it');
select pg_temp.at('2027-03-03 21:00'); select pg_temp.minute(); select pg_temp.minute();
select is((select count(*) from regexp_matches(pg_temp.posts(), 'Decide about this report within 12 hours', 'g')), 1::bigint, 'and once before three days');

-- A decision
select pg_temp.sign_in('ana');
select throws_ok($$select public.decide_report(pg_temp.id('one'), 'maybe')$$, 'P0001', 'Something is missing.', 'only what we know');
select throws_ok($$select public.decide_report(pg_temp.id('one'), 'off')$$, 'P0001', 'Something is missing.', 'taking someone off needs words for them');
select public.decide_report(pg_temp.id('one'), 'none', '{hotline,school}', ' We talked to everyone. ');
select throws_ok($$select public.decide_report(pg_temp.id('one'), 'none')$$, 'P0001', 'This report changed since you opened it.', 'and only once');
select is(pg_temp.alerts('kim'), array['News from Subloom'], 'Kim hears there is news');
select is(pg_temp.alerts('ann'), '{}', 'Ann still nothing');
select pg_temp.sign_in('kim');
select is(public.my_reports() -> 0 ->> 'answer', 'We talked to everyone.', 'and reads it in the app');
select throws_ok($$select public.add_to_report(gen_random_uuid(), pg_temp.id('one'), 'More')$$, 'P0001', 'This report is closed.', 'then it is closed');

-- Real danger pauses a sub who is there -------------------------------------------------------------------

select pg_temp.fresh();
select pg_temp.at('2027-03-01 09:00');
select pg_temp.ask('kim', array['2027-03-02']::date[]); select pg_temp.yes('ann');
select pg_temp.ask('kim', array['2027-03-04']::date[]); select pg_temp.yes('ann');
select pg_temp.ask('rio', array['2027-03-03']::date[]); select pg_temp.yes('ann');
select pg_temp.ask('rio', array['2027-03-10']::date[]); select pg_temp.yes('ann');
select pg_temp.sign_in('kim');
select is(public.send_report(gen_random_uuid(), pg_temp.match('kim', 'ann'), 'child', false, 'x'), false, 'a booked day that has not started is not a day together');
select pg_temp.sign_in('ana');
select public.decide_report((select (public.waiting_reports() -> 0 ->> 'id')::uuid), 'none');
select pg_temp.at('2027-03-02 07:55'); select pg_temp.sign_in('ann');
select public.clock_in(pg_temp.shift('kim', '2027-03-02'), pg_temp.t('2027-03-02 07:55'));
select pg_temp.at('2027-03-02 10:07'); select pg_temp.sign_in('kim');
select is(public.send_report(gen_random_uuid(), pg_temp.match('kim', 'ann'), 'person', false, 'x'), false, 'an unsafe person waits for the team');
create temp table first_day as select pg_temp.shift('kim', '2027-03-02') as id;
grant select on first_day to authenticated;
select is(public.send_report(pg_temp.id('two'), pg_temp.match('kim', 'ann'), 'child', false, 'Secret words', (select id from first_day)), true, 'a child at risk pauses Ann at once');
select isnt(pg_temp.pause_of('ann'), null, 'she is paused');
select ok('News from Subloom' = any (pg_temp.alerts('ann')), 'and hears that there is news');
select ok(pg_temp.bodies('ann') !~* 'pause|report|child|worry', 'never what on a lock screen');
select ok('Someone has to take over now' = any (pg_temp.alerts('kim')), 'the school she is at hears it now');
select ok('Ann cannot come Wed, Mar 3' = any (pg_temp.alerts('rio')) or 'Ann cannot come tomorrow' = any (pg_temp.alerts('rio')), 'and the one that has her tomorrow');
select ok(pg_temp.bodies('rio') !~* 'pause|report', 'without a reason on the lock screen');
select is(pg_temp.state_of((select id from first_day)), 'booked Ann', 'today stays hers, with her hours');
select is(pg_temp.state_of(pg_temp.shift('rio', '2027-03-03')), 'asking', 'tomorrow is open again');
select is(pg_temp.asked(pg_temp.shift('rio', '2027-03-03')), 'Bo', 'and Bo is asked');
select is(pg_temp.state_of(pg_temp.shift('kim', '2027-03-04')), 'asking', 'Thursday too, within three days');
select is(pg_temp.state_of(pg_temp.shift('rio', '2027-03-10')), 'booked Ann', 'next week waits');
select ok(pg_temp.posts() ~ 'Someone is paused until you decide', 'the team hears it is serious');
select ok(pg_temp.posts() !~* 'secret|ann |kim', 'without who');
select is(pg_temp.lines(), array['A safety report came in', 'A safety report came in', 'A safety report came in', 'Our team paused an account'], 'the Activity list neither');
reset role;
select ok(not exists (select 1 from private.activity where words = 'News from Subloom' or kind in ('account', 'sub_stop')), 'and no alert that gives the name away');
set local role authenticated;

-- The rest of the day
select isnt(pg_temp.shift('kim', '2027-03-02'), (select id from first_day), 'the rest of today is a day of its own');
create temp table rest as select pg_temp.shift('kim', '2027-03-02') as id;
grant select on rest to authenticated;
select is(pg_temp.asked((select id from rest)), 'Bo, Cy', 'and everyone else is asked for it at once');
select is((pg_temp.day_of('kim', (select id from rest)) ->> 'starts_at')::timestamptz, pg_temp.t('2027-03-02 10:15'), 'from the next quarter');
select is(pg_temp.day_of('kim', (select id from first_day)) -> 'lost' ->> 'how', 'stop', 'Kim sees why today changed');
select is(pg_temp.day_of('rio', pg_temp.shift('rio', '2027-03-03')) -> 'lost' ->> 'name', 'Ann', 'Rio sees who it was');
select is(pg_temp.day_of('rio', pg_temp.shift('rio', '2027-03-03')) -> 'lost' ->> 'paused', 'true', 'and that she is paused');
select is(pg_temp.day_of('kim', (select id from first_day)) ->> 'rest', (select id::text from rest), 'one leads to the other');
select pg_temp.yes('bo', (select id from rest));
select is(pg_temp.day_of('kim', (select id from rest)) ->> 'again', 'true', 'covered again');
select is(pg_temp.day_of('kim', (select id from rest)) ->> 'name', 'Bo Lastname', 'by Bo');

-- What Ann can still do
select pg_temp.sign_in('ann');
select is(public.my_pause() ->> 'told', 'true', 'she hears that someone told us something');
select ok(public.my_pause()::text !~* 'kim|2027-03-02 0|child|secret|school', 'never who, what or where');
select is((public.my_pause() ->> 'decide_by')::timestamptz, pg_temp.t('2027-03-05 10:07'), 'and by when we decide');
select is(public.my_pause() ->> 'off', '2', 'and how many days are off');
select is(pg_temp.day_of('ann', (select id from first_day)) ->> 'stop', 'true', 'she sees that someone takes over');
select isnt(public.day_plan((select id from first_day)), null, 'the plan of the class she is with stays open');
select is(public.day_plan(pg_temp.shift('rio', '2027-03-10')), null, 'no other plan does');
select throws_ok($$select public.find_schools()$$, 'P0001', 'Our team paused this account.', 'no new schools');
select throws_ok($$select public.ask_school(pg_temp.school('kim'), 25)$$, 'P0001', 'Our team paused this account.', 'no new asks');
select is(public.my_matches(), '[]', 'no chats');
select throws_ok($$select public.send_message(gen_random_uuid(), pg_temp.match('kim', 'ann'), 'Was it you?')$$, null, null, 'and no way to write to anyone');
select pg_temp.at('2027-03-02 10:30');
select lives_ok($$select public.clock_out((select id from first_day), pg_temp.t('2027-03-02 10:30'))$$, 'she can clock out');
select pg_temp.sign_in('kim');
select lives_ok($$select public.set_hours((select id from first_day), true, pg_temp.t('2027-03-02 07:55'), pg_temp.t('2027-03-02 10:30'))$$, 'and the school agrees with her hours');
reset role;
select isnt((select cents from public.day_pay where shift_id = (select id from first_day)), null, 'so she is owed for them');
set local role authenticated;

-- Her side
select pg_temp.sign_in('ann');
select throws_ok($$select public.tell_side('  ')$$, 'P0001', 'Something is missing.', 'nothing is nothing');
select public.tell_side(' It was not like that. '); select public.tell_side('It was not like that.');
select public.ask_for_call(); select public.ask_for_call();
select is(public.my_pause() ->> 'words', 'It was not like that.', 'her side is saved');
select is((public.my_pause() ->> 'call_at')::timestamptz, pg_temp.t('2027-03-02 10:30'), 'and that she wants a call');
select is((select count(*) from regexp_matches(pg_temp.posts(), 'told us their side', 'g')), 1::bigint, 'the team hears it once');
select is((select count(*) from regexp_matches(pg_temp.posts(), 'asks us to call', 'g')), 1::bigint, 'and the call once');
select unalike(pg_temp.posts(), '%not like that%', 'never the words');

-- Reporting back never pauses anyone, and a second report does not start the days over
select is(public.send_report(gen_random_uuid(), pg_temp.match('kim', 'ann'), 'child', true, 'They did it'), false, 'she can report the school, and it waits for the team');
select is(pg_temp.pause_of('kim'), null, 'Kim is not paused by it');
select pg_temp.at('2027-03-02 12:00'); select pg_temp.sign_in('kim');
select is(public.send_report(gen_random_uuid(), pg_temp.match('kim', 'ann'), 'child', true, 'Again'), false, 'another report joins the first');
select pg_temp.sign_in('ann');
select is((public.my_pause() ->> 'decide_by')::timestamptz, pg_temp.t('2027-03-05 10:07'), 'the three days do not start over');

-- Schools and new asks leave her out
select pg_temp.sign_in('kim');
select is((select one ->> 'unavailable' from jsonb_array_elements(public.my_matches()) one where one ->> 'id' = pg_temp.match('kim', 'ann')::text), 'true', 'her schools see that she is not available');
select ok(public.my_matches()::text !~* '"paused_by_team"|report', 'and no more');
select throws_ok($$select public.send_message(gen_random_uuid(), pg_temp.match('kim', 'ann'), 'Hi')$$, 'P0001', 'They are not available.', 'and can not write to her');
select unalike(public.search_subs('{mon}')::text, '%Ann%', 'she is not in the search');

-- One by one as they come near
select pg_temp.at('2027-03-07 07:59'); select pg_temp.minute();
select is(pg_temp.state_of(pg_temp.shift('rio', '2027-03-10')), 'booked Ann', 'just over three days: still hers');
select pg_temp.at('2027-03-07 08:00'); select pg_temp.minute();
select is(pg_temp.state_of(pg_temp.shift('rio', '2027-03-10')), 'asking', 'then it is let go');
reset role;
select is((select count(*) from public.shift_marks), 0::bigint, 'and nothing is on her record');
set local role authenticated;

-- The pause ends. Bo keeps what he took, and Ann can be asked for what is open
select pg_temp.sign_in('ana');
select ok(public.open_report(pg_temp.id('two')) -> 'pause' ->> 'words' = 'It was not like that.', 'the team reads her side with the report');
select is(public.open_report(pg_temp.id('two')) -> 'pause' ->> 'said_at' is not null, true, 'and when');
select is(jsonb_array_length(public.open_report(pg_temp.id('two')) -> 'others'), 4, 'and every other report between them');
select ok(exists (select 1 from jsonb_array_elements(public.open_report(pg_temp.id('two')) -> 'others') o where (o ->> 'back')::boolean), 'also the one the other way');
select public.decide_report(pg_temp.id('two'), 'back', '{hotline,school,sub}', 'We looked into it.', 'Thank you for waiting.');
select is(pg_temp.pause_of('ann'), null, 'Ann is back');
select pg_temp.sign_in('ann');
select is(public.my_pause() ->> 'ended_as', 'back', 'she sees it');
select is(public.my_pause() ->> 'answer', 'Thank you for waiting.', 'with what we wrote');
select isnt(public.my_matches(), '[]', 'everything is open again');
select is(pg_temp.state_of((select id from rest)), 'booked Bo', 'Bo keeps his day');
select pg_temp.sign_in('kim');
select is(pg_temp.day_of('kim', (select id from first_day)) -> 'lost' ->> 'paused', 'false', 'the school sees the pause is over');
select is(pg_temp.day_of('kim', (select id from first_day)) -> 'lost' ->> 'back', 'false', 'and Bo still takes over that day');
select is(public.send_report(gen_random_uuid(), pg_temp.match('kim', 'ann'), 'child', true, 'Once more'), false, 'and Kim can not pause her alone a second time');

-- No answer is an answer --------------------------------------------------------------------------------

select pg_temp.fresh();
select pg_temp.at('2027-03-01 09:00');
select pg_temp.sign_in('ana');
select is(public.waiting_people(), '[]', 'nobody waits');
select public.start_pause(pg_temp.sub('ann'), ' Please send us a new ID. ');
select public.start_pause(pg_temp.sub('ann'), null);
select is(jsonb_array_length(public.waiting_people()), 1, 'one pause, on the list until it is decided');
select is(public.waiting_people() -> 0 ->> 'name', 'Ann Lastname', 'with who it is');
select pg_temp.sign_in('ann');
select is(public.my_pause() ->> 'told', 'false', 'nobody told us anything this time');
select is(public.my_pause() ->> 'question', 'Please send us a new ID.', 'she reads what we ask');
select pg_temp.sign_in('ana');
select throws_ok($$select public.tell_paused(pg_temp.pause_of('ann'), ' ')$$, 'P0001', 'Something is missing.', 'an empty message is none');
select public.tell_paused(pg_temp.pause_of('ann'), 'Did you get this?');
select is(pg_temp.alerts('ann'), array['News from Subloom', 'News from Subloom'], 'she hears both');
select pg_temp.at('2027-03-03 21:00'); select pg_temp.minute(); select pg_temp.minute();
select is((select count(*) from regexp_matches(pg_temp.posts(), 'Decide about a pause within 12 hours', 'g')), 1::bigint, 'Discord reminds the team once');
select pg_temp.at('2027-03-09 09:00'); select pg_temp.minute();
select isnt(pg_temp.pause_of('ann'), null, 'nothing happens by itself after three days');
select public.end_pause(pg_temp.pause_of('ann'));
select is(pg_temp.pause_of('ann'), null, 'the team ends it');
select is((public.safety_of(pg_temp.sub('ann')) ->> 'pauses')::integer, 1, 'and her page remembers');
select throws_ok($$select public.start_pause(gen_random_uuid())$$, 'P0001', 'This one changed since you opened it.', 'nobody is paused who is not there');

-- A question that was open when the pause came goes to the next sub
select pg_temp.fresh();
select pg_temp.at('2027-03-01 09:00');
select pg_temp.ask('kim', array['2027-03-02']::date[]);
select is(pg_temp.asked(pg_temp.shift('kim', '2027-03-02')), 'Ann', 'Ann is asked first');
select pg_temp.sign_in('ana'); select public.start_pause(pg_temp.sub('ann'));
select is(pg_temp.asked(pg_temp.shift('kim', '2027-03-02')), 'Bo', 'then Bo, right away');

-- Nobody took it, and the pause ends
select pg_temp.fresh();
select pg_temp.at('2027-03-01 09:00');
select pg_temp.ask('kim', array['2027-03-03']::date[]); select pg_temp.yes('ann');
select pg_temp.sign_in('ana'); select public.start_pause(pg_temp.sub('bo')); select public.start_pause(pg_temp.sub('cy')); select public.start_pause(pg_temp.sub('ann'));
select is(pg_temp.state_of(pg_temp.shift('kim', '2027-03-03')), 'nobody', 'nobody is left');
select public.end_pause(pg_temp.pause_of('ann'));
select is(pg_temp.asked(pg_temp.shift('kim', '2027-03-03')), 'Ann', 'the one who is back is asked again');

-- A school is paused --------------------------------------------------------------------------------------

select pg_temp.fresh();
select pg_temp.at('2027-03-01 09:00');
select pg_temp.ask('kim', array['2027-03-02']::date[]); select pg_temp.yes('ann');
select pg_temp.ask('kim', array['2027-03-03']::date[]); select pg_temp.yes('ann');
select pg_temp.ask('kim', array['2027-03-10']::date[]); select pg_temp.yes('ann');
select pg_temp.ask('kim', array['2027-03-11']::date[]);
select pg_temp.at('2027-03-02 07:55'); select pg_temp.sign_in('ann');
select public.clock_in(pg_temp.shift('kim', '2027-03-02'), pg_temp.t('2027-03-02 07:55'));
select pg_temp.at('2027-03-02 09:00');
select is(public.send_report(pg_temp.id('three'), pg_temp.match('kim', 'ann'), 'place', true, 'The gate is open'), true, 'someone in danger now pauses the school');
select is(public.my_reports() -> 0 ->> 'pauses', 'true', 'and Ann sees that');
select is(pg_temp.state_of(pg_temp.shift('kim', '2027-03-02')), 'booked Ann', 'she finishes today, so the kids are not alone');
select is(pg_temp.state_of(pg_temp.shift('kim', '2027-03-03')), 'cancelled Ann', 'tomorrow is off');
select is(pg_temp.day_of('ann', pg_temp.shift('kim', '2027-03-03')) ->> 'school_paused', 'true', 'and she sees why');
select ok(pg_temp.bodies('ann') like '%This never counts against you.%', 'it never counts');
select is(pg_temp.state_of(pg_temp.shift('kim', '2027-03-10')), 'booked Ann', 'next week waits');
select is(pg_temp.asked(pg_temp.shift('kim', '2027-03-11')), null, 'nobody is asked for a school that is paused');
select pg_temp.minute();
select is(pg_temp.asked(pg_temp.shift('kim', '2027-03-11')), null, 'not later either');
select pg_temp.sign_in('kim');
select throws_ok($$select pg_temp.ask('kim', array['2027-03-05']::date[])$$, 'P0001', 'Our team paused this account.', 'Kim can not ask');
select throws_ok($$select public.search_subs('{mon}')$$, 'P0001', 'Our team paused this account.', 'or look for subs');
select is(jsonb_array_length(public.my_days() -> 'days') > 0, true, 'but sees what is going on');
select ok(public.my_pause()::text !~* 'ann|gate|place', 'and never who told us');
select pg_temp.at('2027-03-02 15:00'); select pg_temp.sign_in('ann');
select public.clock_out(pg_temp.shift('kim', '2027-03-02'), pg_temp.t('2027-03-02 15:00'));
select pg_temp.minute();
select pg_temp.sign_in('kim');
select lives_ok($$select public.my_pay()$$, 'pay is still there');
select pg_temp.sign_in('bo');
select unalike(public.find_schools()::text, '%Kim School%', 'subs do not find it');
select pg_temp.sign_in('ana');
select public.decide_report(pg_temp.id('three'), 'back', '{}', 'We fixed the gate with them.', null);
select isnt(pg_temp.asked(pg_temp.shift('kim', '2027-03-11')), null, 'and when it is back the asking goes on');
select is(pg_temp.state_of(pg_temp.shift('kim', '2027-03-03')), 'cancelled Ann', 'a day that was off stays off');

-- Taking someone off ------------------------------------------------------------------------------------------

select pg_temp.fresh();
select pg_temp.at('2027-03-01 09:00');
select pg_temp.ask('kim', array['2027-03-03']::date[]); select pg_temp.yes('ann');
select pg_temp.ask('kim', array['2027-03-10']::date[]); select pg_temp.yes('ann');
select pg_temp.sign_in('ann');
select public.send_report(pg_temp.id('one'), pg_temp.match('kim', 'ann'), 'person', false, 'x');
select pg_temp.sign_in('ana');
select is(public.decide_report(pg_temp.id('one'), 'keep', '{}', null, 'Tell us about the gate.'), null, 'a pause that waits for more');
select is(public.open_report(pg_temp.id('one')) ->> 'handled_at', null, 'the report stays open');
select isnt(pg_temp.pause_of('kim'), null, 'Kim is paused');
select isnt(public.decide_report(pg_temp.id('one'), 'off', '{}', 'They are not on Subloom any more.', 'You can not use Subloom.'), null, 'then we take the school off, with an email');
select is(pg_temp.pause_of('kim'), null, 'which ends the pause');
reset role;
select is((select status || ': ' || status_note from public.schools where id = pg_temp.school('kim')), 'declined: You can not use Subloom.', 'an approved school can be taken off');
select is((select ended_as from public.team_pauses where person = pg_temp.person('kim')), 'off', 'as what it was');
select is((select count(*) from public.shifts where status = 'booked' and starts_at > private.clock()), 0::bigint, 'every booked day is off, also next week');
select is((select count(*) from public.matches where school_id = pg_temp.school('kim') and status = 'bench'), 0::bigint, 'and every bench');
select is((select count(*) from private.known_people), 1::bigint, 'we know them if they come back');
select ok((select email_key !~ 'kim' and phone_key !~ '5550' and length(email_key) = 64 from private.known_people), 'and can not read the email or phone');
-- Signs up again, with the same phone
update public.profiles set phone = '+15550100101', full_name = 'Dee Newname' where id = pg_temp.person('dee');
insert into public.subs (user_id, zip, state, experience, age_groups, training, free_mornings, free_afternoons, miles, hourly_rate, status, submitted_at) values (pg_temp.person('dee'), '78701', 'TX', '{teacher}', '{6-7}', '{cpr}', '{mon}', '{mon}', 20, 25, 'in_review', now());
set local role authenticated;
select is(public.safety_of(pg_temp.sub('dee')) -> 'alike' -> 0 -> 'same', '["phone"]', 'the same phone is noticed');
select is(public.safety_of(pg_temp.sub('dee')) -> 'alike' -> 0 ->> 'why', 'off', 'and why');
select is(public.safety_of(pg_temp.sub('cy')) -> 'alike', '[]', 'someone else is not');

-- Taken off without a pause first, while with the kids
reset role;
update public.schools set status = 'approved', status_note = null where id = pg_temp.school('kim');
select pg_temp.fresh();
select pg_temp.at('2027-03-02 07:00');
select pg_temp.ask('kim', array['2027-03-02']::date[]); select pg_temp.yes('ann', pg_temp.shift('kim', '2027-03-02'));
create temp table at_work as select pg_temp.shift('kim', '2027-03-02') as id;
select pg_temp.at('2027-03-02 08:00');
select public.clock_in((select id from at_work), pg_temp.t('2027-03-02 08:00'));
select pg_temp.at('2027-03-02 10:00');
update public.subs set status = 'declined' where id = pg_temp.sub('ann');
select ok('Someone has to take over now' = any (pg_temp.alerts('kim')), 'the school hears that someone has to take over');
select is(pg_temp.day_of('kim', (select id from at_work)) -> 'lost' ->> 'how', 'stop', 'and sees it on the day');
select is(pg_temp.day_of('kim', (select id from at_work)) -> 'lost' ->> 'paused', 'false', 'not as a pause, because it is not one');
select is(pg_temp.day_of('ann', (select id from at_work)) ->> 'stop', 'true', 'Ann is asked to stay until then');
select is(pg_temp.day_of('ann', (select id from at_work)) ->> 'phone', '+15550100101', 'and can still call the school');
select ok(pg_temp.day_of('kim', (select id from at_work)) ->> 'phone' like '+1555010011%', 'the school can still call her too');
select pg_temp.sign_in('ann');
select lives_ok($$select public.clock_out((select id from at_work), pg_temp.t('2027-03-02 10:00'))$$, 'and can still clock out');
select is(pg_temp.day_of('ann', (select id from at_work)) ->> 'phone', null, 'the number closes after that');
update public.subs set status = 'approved' where id = pg_temp.sub('ann');
select pg_temp.sign_in('ana');
set local role authenticated;

-- Let back while still with the kids
reset role;
create function pg_temp.at_work_paused(day date, sub text) returns uuid language plpgsql as $$
declare s uuid;
begin
  perform pg_temp.at(day || ' 07:00'); perform pg_temp.ask('kim', array[day]); perform pg_temp.yes(sub, pg_temp.shift('kim', day));
  s := pg_temp.shift('kim', day);
  perform pg_temp.at(day || ' 08:00'); perform pg_temp.sign_in(sub); perform public.clock_in(s, pg_temp.t(day || ' 08:00'));
  perform pg_temp.at(day || ' 10:00'); perform pg_temp.sign_in('ana'); perform public.start_pause(pg_temp.sub(sub));
  return s;
end; $$;
select pg_temp.fresh();
create temp table stays as select pg_temp.at_work_paused('2027-03-03', 'ann') as id;
create temp table stays_rest as select pg_temp.shift('kim', '2027-03-03') as id;
select isnt((select id from stays_rest), (select id from stays), 'the rest of the day is asked for');
select public.end_pause(pg_temp.pause_of('ann'));
select is(pg_temp.state_of((select id from stays_rest)), 'cancelled', 'nobody said yes yet, so the asking stops');
select is(pg_temp.asked((select id from stays_rest)), null, 'and nobody is asked any more');
select ok('Ann can stay today' = any (pg_temp.alerts('kim')), 'the school hears that Ann can stay');
select is(pg_temp.day_of('ann', (select id from stays)) ->> 'stop', 'false', 'Ann goes on as before');
select is(pg_temp.day_of('kim', (select id from stays)) -> 'lost' ->> 'back', 'true', 'and nobody has to take over');
select is(pg_temp.day_of('kim', (select id from stays_rest)), null, 'the rest of the day is not on the list');
select pg_temp.sign_in('ana'); select public.start_pause(pg_temp.sub('ann'));
select is((select count(*) from public.shifts where rest_of = (select id from stays) and status = 'asking'), 1::bigint, 'a second pause asks for the rest of the day again');
select is(pg_temp.day_of('kim', (select id from stays)) ->> 'rest', (select id::text from public.shifts where rest_of = (select id from stays) and status = 'asking'), 'and the school sees the new one');

select pg_temp.fresh();
create temp table taken as select pg_temp.at_work_paused('2027-03-04', 'ann') as id;
create temp table taken_rest as select pg_temp.shift('kim', '2027-03-04') as id;
select pg_temp.yes('bo', (select id from taken_rest));
select pg_temp.sign_in('ana'); select public.end_pause(pg_temp.pause_of('ann'));
select matches(pg_temp.state_of((select id from taken_rest)), '^booked Bo', 'someone who said yes keeps the rest of the day');
select is(pg_temp.day_of('ann', (select id from taken)) ->> 'stop', 'true', 'Ann stays until they come');
select is(pg_temp.day_of('kim', (select id from taken)) -> 'lost' ->> 'back', 'false', 'and the school still sees that someone takes over');
select pg_temp.sign_in('ana');
set local role authenticated;

-- Leaving while paused
select public.start_pause(pg_temp.sub('cy'));
reset role;
select public.prepare_account_deletion(pg_temp.person('cy'));
delete from auth.users where id = pg_temp.person('cy');
select is((select why from private.known_people where person = (select id from who where name = 'cy')), 'paused', 'someone who leaves during a pause is remembered');
select is((select count(*) from public.team_pauses where person = (select id from who where name = 'cy')), 0::bigint, 'and the pause goes with the account');

-- Not approved, or one more thing -----------------------------------------------------------------------------

update public.subs set status = 'needs_more', status_note = 'Your ID' where user_id = pg_temp.person('dee');
delete from net.http_request_queue;
set local role authenticated;
select pg_temp.sign_in('dee');
select throws_ok($$select public.ask_team('look_again')$$, 'P0001', 'Something changed.', 'there is nothing to look at again yet');
select public.ask_team('call', ' After 3 please '); select public.ask_team('call');
select is(jsonb_array_length(public.my_asks()), 1, 'one call');
select ok(pg_temp.posts() ~ 'Someone asks us to call' and pg_temp.posts() !~* 'after 3|dee', 'the team hears it, without who or what');
select pg_temp.sign_in('ann');
select throws_ok($$select public.ask_team('call')$$, 'P0001', 'Something changed.', 'only someone who waits for an answer');
select pg_temp.sign_in('ana');
select is(public.safety_of(pg_temp.sub('dee')) -> 'asks' -> 0 ->> 'words', 'After 3 please', 'the team reads it on their page');
select public.settle_ask((public.safety_of(pg_temp.sub('dee')) -> 'asks' -> 0 ->> 'id')::uuid);
select is(public.safety_of(pg_temp.sub('dee')) -> 'asks', '[]', 'and marks it done');
reset role;
update public.subs set status = 'declined' where user_id = pg_temp.person('dee');
set local role authenticated;
select pg_temp.sign_in('dee');
select throws_ok($$select public.ask_team('bribe')$$, '23514', null, 'only what we know');
select public.ask_team('look_again', 'I sent the wrong paper');
select public.ask_team('not_me');
select is(jsonb_array_length(public.my_asks()), 2, 'both can be asked');
reset role;
update public.subs set status = 'needs_more' where user_id = pg_temp.person('dee');
set local role authenticated;
select is(public.my_asks(), '[]', 'our answer answers them');

select * from finish();
rollback;
