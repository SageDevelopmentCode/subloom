-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Kim and Rio run schools in Austin. Ann and Bo sub for both. Ana is on the team.
create temp table who (name text primary key, id uuid default gen_random_uuid());
insert into who (name) values ('kim'), ('rio'), ('ann'), ('bo'), ('ana');
grant select on who to authenticated;
delete from public.subs;
delete from public.schools;
delete from public.alerts;
delete from private.activity;
insert into auth.users (id, email, aud, role, email_confirmed_at) select id, name || '@pgtap.test', 'authenticated', 'authenticated', now() from who;
insert into public.admins (user_id) select id from who where name = 'ana';
update public.profiles p set role = 'school', full_name = initcap(w.name) || ' Alvarez', phone = '+15550100101' from who w where w.id = p.id and w.name in ('kim', 'rio');
update public.profiles p set role = 'sub', full_name = initcap(w.name) || ' Lastname', phone = '+15550100102' from who w where w.id = p.id and w.name in ('ann', 'bo');
insert into public.schools (owner_id, name, street, city, state, zip, kid_count, age_min, age_max, teaching_styles, status)
select id, initcap(name) || ' School', '1 Secret Street', 'Austin', 'TX', '78702', '1-10', 4, 11, '{projects}', 'approved' from who where name in ('kim', 'rio');
insert into public.subs (user_id, zip, state, experience, age_groups, training, free_mornings, free_afternoons, miles, hourly_rate, early_alerts, status, submitted_at)
select id, '78701', 'TX', '{teacher}', '{6-7}', '{cpr}', '{mon,tue,wed,thu,fri}', '{mon,tue,wed,thu,fri}', 20, 25, true, 'approved', now() from who where name in ('ann', 'bo');

-- The clock of the tests.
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
select pg_temp.school(h), pg_temp.sub(s), '{mon}', '{same_day}', 'Hi there', 25, 'bench', now(), now(), 'Checkr', '2026-12-01', now(), now(), now(), now(), now() from unnest(array['kim', 'rio']) as h, unnest(array['ann', 'bo']) as s;
insert into public.teachers (school_id, name, room, starts, ends) select pg_temp.school(h), 'Ms. ' || initcap(h), 'Maple Room', '08:00', '15:00' from unnest(array['kim', 'rio']) as h;
insert into public.teacher_plans (teacher_id, steps) select id, '[{"at":"08:00","what":"Circle"}]' from public.teachers where name = 'Ms. Kim';

-- A day that was worked. Ann came at 7:56 and left at 15:02.
create function pg_temp.worked(school_name text, sub_name text, on_day date) returns uuid language plpgsql security definer as $$
declare
  teacher uuid := (select id from public.teachers where school_id = pg_temp.school(school_name));
  cover uuid;
  made uuid;
begin
  insert into public.covers (school_id, teacher_id, request, part) values (pg_temp.school(school_name), teacher, gen_random_uuid(), 'day') returning id into cover;
  insert into public.shifts (cover_id, school_id, teacher_id, day, starts_at, ends_at, status, match_id, sub_id, hourly_rate, booked_at)
  select cover, pg_temp.school(school_name), teacher, on_day, (on_day + time '08:00') at time zone 'America/Chicago', (on_day + time '15:00') at time zone 'America/Chicago', 'booked', m.id, m.sub_id, 25, (on_day - 2)::timestamptz
  from public.matches m where m.school_id = pg_temp.school(school_name) and m.sub_id = pg_temp.sub(sub_name) returning id into made;
  update public.shift_times set in_at = (on_day + time '07:56') at time zone 'America/Chicago', in_by = 'sub', out_at = (on_day + time '15:02') at time zone 'America/Chicago' where shift_id = made;
  return made;
end;
$$;
-- What a school says about that day, at 5:00. `both`: the sub wrote one too, so it shows.
create function pg_temp.rated(shift uuid, stars integer, tags text[], both_in boolean default true) returns uuid language plpgsql security definer as $$
declare
  x public.shifts := (select s from public.shifts s where s.id = shift);
begin
  insert into public.shift_reviews (shift_id, side, school_id, sub_id, stars, again, tags, created_at) values (shift, 'school', x.school_id, x.sub_id, stars, stars > 2, tags, x.ends_at + interval '2 hours');
  if both_in then
    insert into public.shift_reviews (shift_id, side, school_id, sub_id, answers, again, created_at) values (shift, 'sub', x.school_id, x.sub_id, '{"plan":"yes","friendly":"yes","safe":"yes","described":"yes"}', true, x.ends_at + interval '3 hours');
  end if;
  return shift;
end;
$$;
create temp table days (name text primary key, id uuid);
grant select on days to authenticated;
create function pg_temp.d(which text) returns uuid language sql security definer as $$ select id from days where name = which; $$;
create function pg_temp.ask_of(which text) returns public.review_asks language sql security definer as $$ select * from public.review_asks where shift_id = pg_temp.d(which); $$;
create function pg_temp.mine(which text) returns jsonb language sql as $$ select one from jsonb_array_elements(public.my_days() -> 'reviews') one where (one ->> 'id')::uuid = pg_temp.d(which); $$;
create function pg_temp.alerts(who_name text) returns text[] language sql security definer as $$ select array(select a.title || ' ' || a.body || ' ' || a.href from public.alerts a where a.user_id = pg_temp.person(who_name) order by a.created_at, a.href); $$;
create function pg_temp.lines() returns text[] language sql security definer as $$ select array(select words from private.activity where kind in ('review', 'decision') order by id); $$;
create function pg_temp.forget() returns void language sql security definer as $$ delete from public.alerts; delete from private.activity; $$;
-- What went out to Discord.
create temp table posts (body text);
create or replace function private.post_to_discord(secret_name text, payload jsonb) returns void language plpgsql security definer as $$ begin insert into pg_temp.posts values (payload::text); end; $$;
create function pg_temp.posts() returns text language sql security definer as $$ select coalesce(string_agg(body, ' '), '') from posts; $$;

select pg_temp.at('2027-05-10 09:00');
insert into days values
  ('late', pg_temp.rated(pg_temp.worked('kim', 'ann', '2027-05-03'), 2, '{late,hard_time}')),
  ('good', pg_temp.rated(pg_temp.worked('kim', 'ann', '2027-05-04'), 5, '{on_time}')),
  ('fine', pg_temp.rated(pg_temp.worked('rio', 'ann', '2027-05-05'), 4, '{}')),
  ('hidden', pg_temp.rated(pg_temp.worked('kim', 'ann', '2027-05-06'), 1, '{no_plan}', false)),
  ('bo', pg_temp.rated(pg_temp.worked('kim', 'bo', '2027-05-07'), 1, '{left_early}'));
select pg_temp.forget();

-- Who may do any of this
set local role authenticated;
select pg_temp.sign_in('ann');
select throws_ok('select * from public.review_asks', '42501', null, 'nobody reads the requests directly');
select throws_ok($$select private.reviews_of_sub(pg_temp.sub('bo'))$$, '42501', null, 'or the reviews of someone else');
select throws_ok($$select private.tell_about_review(pg_temp.person('bo'), pg_temp.d('bo'))$$, '42501', null, 'or sends an alert');
select throws_ok('select public.waiting_review_asks()', '42501', null, 'only the team sees what waits');
select throws_ok('select public.open_review_ask(gen_random_uuid())', '42501', null, 'or opens one');
select throws_ok($$select public.decide_review_ask(gen_random_uuid(), 'removed', '{late}')$$, '42501', null, 'or decides');

-- My reviews
select is(jsonb_array_length(public.my_days() -> 'reviews'), 3, 'Ann sees the three that show');
select is(pg_temp.mine('hidden'), null, 'not one that is not open yet');
select is(pg_temp.mine('bo'), null, 'and not one about Bo');
select unalike((public.my_days() -> 'reviews')::text, '%again%', 'never if they want her again');
select is(pg_temp.mine('late') ->> 'who', 'Kim School', 'it says who wrote it');
select is((pg_temp.mine('late') ->> 'new')::boolean, true, 'it is new');
select is((pg_temp.mine('late') ->> 'ask_by')::timestamptz, pg_temp.t('2027-05-24 09:00'), 'two weeks from now, as long as it is not opened');
select is(pg_temp.mine('good') ->> 'ask_by', null, 'nothing to ask about five stars');
select is(public.my_days() -> 'rating', '{"count": 3, "stars": 3.7}'::jsonb, 'her stars');
select public.see_review(pg_temp.d('late'));
select public.see_review(pg_temp.d('bo'));
select pg_temp.at('2027-05-12 09:00');
select public.see_review(pg_temp.d('late'));
select is((pg_temp.mine('late') ->> 'ask_by')::timestamptz, pg_temp.t('2027-05-24 09:00'), 'the two weeks start once');
select is((pg_temp.mine('late') ->> 'new')::boolean, false, 'and it is not new any more');
select pg_temp.sign_in('bo');
select is((pg_temp.mine('bo') ->> 'new')::boolean, true, 'nobody opens a review for someone else');
select pg_temp.sign_in('kim');
select is(public.my_days() -> 'reviews', '[]'::jsonb, 'a school sees nothing there');

-- The time to ask
select pg_temp.sign_in('ann');
select pg_temp.at('2027-06-01 17:00');
select is((pg_temp.mine('fine') ->> 'ask_by')::timestamptz, pg_temp.t('2027-06-04 18:00'), 'never later than 30 days after it shows');
select pg_temp.at('2027-06-04 18:00');
select is(pg_temp.mine('fine') ->> 'ask_by', null, 'and then not');
select throws_ok($$select public.ask_about_review(pg_temp.d('fine'), '{mixed_up}')$$, 'P0001', 'The time to ask is over.', 'too late');
select pg_temp.at('2027-05-24 09:00');
select throws_ok($$select public.ask_about_review(pg_temp.d('late'), '{late}')$$, 'P0001', 'The time to ask is over.', 'two weeks after she saw it');
reset role;
insert into public.team_pauses (person, sub_id, made_at, decide_by, ended_at, ended_as) values (pg_temp.person('ann'), pg_temp.sub('ann'), pg_temp.t('2027-05-14 09:00'), pg_temp.t('2027-05-17 09:00'), pg_temp.t('2027-05-17 09:00'), 'back');
set local role authenticated;
select is((pg_temp.mine('late') ->> 'ask_by')::timestamptz, pg_temp.t('2027-05-27 09:00'), 'three days of a pause are added');
select pg_temp.at('2027-06-22 09:00');
reset role;
insert into public.team_pauses (person, sub_id, made_at, decide_by) values (pg_temp.person('ann'), pg_temp.sub('ann'), pg_temp.t('2027-06-12 09:00'), pg_temp.t('2027-06-15 09:00'));
set local role authenticated;
select is(pg_temp.mine('late') ->> 'ask_by', null, 'a pause that starts later does not open it again');
reset role;
update public.team_pauses set made_at = pg_temp.t('2027-05-11 09:00') where ended_at is null;
set local role authenticated;
select pg_temp.at('2027-05-12 09:00');
select throws_ok($$select public.ask_about_review(pg_temp.d('late'), '{late}')$$, 'P0001', 'Our team paused this account.', 'not while she is paused');
select is(jsonb_array_length(public.my_days() -> 'reviews'), 3, 'she can still read them');
reset role;
delete from public.team_pauses;
set local role authenticated;

-- Asking
select throws_ok($$select public.ask_about_review(pg_temp.d('bo'), '{left_early}')$$, 'P0001', 'There is no such review.', 'not about one of someone else');
select throws_ok($$select public.ask_about_review(pg_temp.d('hidden'), '{no_plan}')$$, 'P0001', 'There is no such review.', 'not about one that does not show, and it does not say there is one');
select throws_ok($$select public.ask_about_review(pg_temp.d('good'), '{mixed_up}')$$, 'P0001', 'The time to ask is over.', 'not about five stars');
select throws_ok($$select public.ask_about_review(pg_temp.d('late'), '{}')$$, 'P0001', 'Something is missing.', 'she says what is wrong');
select throws_ok($$select public.ask_about_review(pg_temp.d('late'), '{left_early}')$$, 'P0001', 'Something is missing.', 'only what the review says');
select throws_ok($$select public.ask_about_review(pg_temp.d('late'), '{hard_time}')$$, 'P0001', 'Something is missing.', 'an opinion is not a fact');
select throws_ok($$select public.ask_about_review(pg_temp.d('late'), '{other}', '  ')$$, 'P0001', 'Something is missing.', 'something else needs words');
select pg_temp.sign_in('kim');
select throws_ok($$select public.ask_about_review(pg_temp.d('late'), '{late}')$$, 'P0001', 'There is no such review.', 'a school can not ask yet');
select pg_temp.sign_in('ann');
select public.ask_about_review(pg_temp.d('late'), '{late}', ' The SECRET gate was locked. ');
select public.ask_about_review(pg_temp.d('late'), '{mixed_up}', 'Twice');
select is((pg_temp.ask_of('late')).words, 'The SECRET gate was locked.', 'once for each review, and the first one counts');
select is((pg_temp.mine('late') -> 'ask' ->> 'decide_by')::timestamptz, pg_temp.t('2027-05-15 09:00'), 'we promise three days');
select is(pg_temp.mine('late') ->> 'ask_by', null, 'there is nothing more to ask');
select is(pg_temp.mine('late') ->> 'stars', '2', 'it still shows');
select is(public.my_days() -> 'rating', '{"count": 3, "stars": 3.7}'::jsonb, 'and still counts while we look');
select is(pg_temp.alerts('kim'), '{}', 'the school hears nothing');
select pg_temp.sign_in('kim');
select unalike(public.my_days()::text, '%ask_by%', 'and sees nothing');
select is(pg_temp.posts() ~ 'Someone asks us to look at a review', true, 'the team hears it in Discord');
select is(pg_temp.posts() ~* 'ann |kim|secret|late', false, 'without who or what');
select is(pg_temp.lines(), array['asked us to look at a review'], 'and it is in the Activity list');

-- The team looks
select pg_temp.sign_in('ana');
select is(public.waiting_review_asks() -> 0 ->> 'name', 'Ann Lastname', 'it waits for the team');
create temp table opened as select public.open_review_ask((pg_temp.ask_of('late')).id) as one;
select is(one -> 'review' -> 'tags', '["late", "hard_time"]'::jsonb, 'with the review') from opened;
select unalike(one::text, '%again%', 'and never if they want her again') from opened;
select is((one -> 'facts' ->> 'in_at')::timestamptz, pg_temp.t('2027-05-03 07:56'), 'the clock') from opened;
select is((one -> 'facts' ->> 'due_at')::timestamptz, pg_temp.t('2027-05-03 08:00'), 'when she was due') from opened;
select is(one -> 'rating', '{"count": 3, "stars": 3.7, "count_without": 2, "stars_without": 4.5}'::jsonb, 'and what a yes does') from opened;
select is(one -> 'asked', '1'::jsonb, 'and how often she asked') from opened;
select throws_ok($$select public.decide_review_ask((pg_temp.ask_of('late')).id, 'removed')$$, 'P0001', 'Something is missing.', 'a fact has to be wrong');
select throws_ok($$select public.decide_review_ask((pg_temp.ask_of('late')).id, 'removed', '{hard_time}')$$, 'P0001', 'Something is missing.', 'an opinion is not enough');
select throws_ok($$select public.decide_review_ask((pg_temp.ask_of('late')).id, 'removed', '{left_early}')$$, 'P0001', 'Something is missing.', 'or something it does not say');
select throws_ok($$select public.decide_review_ask((pg_temp.ask_of('late')).id, 'stays')$$, 'P0001', 'Something is missing.', 'one that stays needs a reason');
select throws_ok($$select public.decide_review_ask((pg_temp.ask_of('late')).id, 'maybe', '{late}', 'right')$$, 'P0001', 'Something is missing.', 'only the two answers');

-- We take it off
select pg_temp.forget();
select pg_temp.at('2027-05-13 09:00');
select public.decide_review_ask((pg_temp.ask_of('late')).id, 'removed', '{late}');
select throws_ok($$select public.decide_review_ask((pg_temp.ask_of('late')).id, 'stays', null, 'right')$$, 'P0001', 'Someone answered this already.', 'once');
select is(public.waiting_review_asks(), '[]'::jsonb, 'nothing waits any more');
select is(pg_temp.alerts('ann'), array['News from Subloom Please open the app to read it. /reviews/' || pg_temp.d('late')], 'Ann hears there is news, and no more on a lock screen');
select is(pg_temp.alerts('kim'), array['News from Subloom Please open the app to read it. /reviews/' || pg_temp.d('late')], 'and so does the school');
select is(pg_temp.lines(), array['Our team took a review off'], 'in the Activity list without who');
select is(public.sub_record(pg_temp.sub('ann')) ->> 'stars', '3.3', 'our own page follows');
select pg_temp.sign_in('ann');
select is(public.my_days() -> 'rating', 'null'::jsonb, 'two reviews are not a rating');
select is(pg_temp.mine('late') -> 'ask' ->> 'answer', 'removed', 'she sees the answer');
select is(pg_temp.mine('late') ->> 'stars', null, 'and not the review');
select pg_temp.at('2027-05-11 09:00');
select is((select one -> 'their_review' from jsonb_array_elements(public.my_days() -> 'days') one where (one ->> 'id')::uuid = pg_temp.d('late')), '{"removed": true}'::jsonb, 'on the day itself it only says so');
select pg_temp.sign_in('kim');
select is((select one -> 'review' from jsonb_array_elements(public.my_days() -> 'days') one where (one ->> 'id')::uuid = pg_temp.d('late')), '{"tags": ["late", "hard_time"], "again": false, "stars": 2, "removed": true}'::jsonb, 'the school still sees what it wrote');
select isnt((select one -> 'their_review' from jsonb_array_elements(public.my_days() -> 'days') one where (one ->> 'id')::uuid = pg_temp.d('late')), 'null'::jsonb, 'and what Ann wrote');
select pg_temp.at('2027-05-13 10:00');
select is(public.my_days() -> 'reviews' -> 0 ->> 'who', 'Ann', 'it reads which one we took off');
select is(public.my_days() -> 'reviews' -> 0 -> 'found', '["late"]'::jsonb, 'and which fact was wrong');
select is(public.my_days() -> 'reviews' -> 0 -> 'ask', null, 'never that she asked');
select is((select count(*)::int from jsonb_array_elements(public.my_days() -> 'days') one where (one ->> 'id')::uuid = pg_temp.d('late') and (one ->> 'can_review')::boolean and one -> 'review' = 'null'), 0, 'it can not write another one');
reset role;
select is(private.sub_view(pg_temp.sub('ann'), pg_temp.school('rio')) -> 'rating', 'null'::jsonb, 'other schools see it at once');
set local role authenticated;

-- One that stays
select pg_temp.sign_in('bo');
select public.ask_about_review(pg_temp.d('bo'), '{other,left_early}', 'They told me to go');
select pg_temp.forget();
select pg_temp.sign_in('ana');
select public.decide_review_ask((pg_temp.ask_of('bo')).id, 'stays', '{left_early}', 'right');
select is((pg_temp.ask_of('bo')).found, null, 'nothing was wrong');
select is(array_length(pg_temp.alerts('bo'), 1), 1, 'Bo hears it');
select is(pg_temp.alerts('kim'), '{}', 'the school never does');
select is(pg_temp.lines(), array['Our team kept a review'], 'it is in the Activity list');
select pg_temp.sign_in('bo');
select is(pg_temp.mine('bo') -> 'ask' ->> 'why', 'right', 'with why');
select is(pg_temp.mine('bo') ->> 'stars', '1', 'and the review is still there');
select public.ask_about_review(pg_temp.d('bo'), '{mixed_up}');
select is((pg_temp.ask_of('bo')).answer, 'stays', 'asking again changes nothing');

-- When a promise runs out
select pg_temp.at('2027-05-13 12:00');
select pg_temp.sign_in('ann');
select public.ask_about_review(pg_temp.d('fine'), '{mixed_up}');
reset role;
delete from posts;
select pg_temp.at('2027-05-15 23:59');
select private.tend_review_asks();
select is(pg_temp.posts(), '', 'nothing 12 hours and a minute before');
select pg_temp.at('2027-05-16 01:00');
select private.tend_review_asks(); select private.tend_review_asks();
select is((select count(*)::int from posts), 1, 'one reminder, 12 hours before');

-- The day plan
select is((select count(*)::int from public.shift_times where plan_opened_at is not null), 0, 'nobody opened a plan yet');
insert into days values ('next', pg_temp.worked('kim', 'ann', '2027-05-18')), ('bare', pg_temp.worked('rio', 'ann', '2027-05-19'));
update public.shift_times set in_at = null, in_by = null, out_at = null where shift_id in (pg_temp.d('next'), pg_temp.d('bare'));
set local role authenticated;
select pg_temp.at('2027-05-17 20:00');
select pg_temp.sign_in('bo');
select is(public.day_plan(pg_temp.d('next')), null, 'someone else can not open it');
select pg_temp.sign_in('ann');
select is(public.day_plan(pg_temp.d('next')) -> 'steps' -> 0 ->> 'what', 'Circle', 'Ann opens the plan');
select isnt(public.day_plan(pg_temp.d('bare')), null, 'and a day without one');
select pg_temp.at('2027-05-18 07:00');
select isnt(public.day_plan(pg_temp.d('next')), null, 'and again');
select unalike(public.my_days()::text, '%plan_opened%', 'nobody but our team sees when');
reset role;
select is((select plan_opened_at from public.shift_times where shift_id = pg_temp.d('next')), pg_temp.t('2027-05-17 20:00'), 'we keep the first time');
select is((select plan_opened_at from public.shift_times where shift_id = pg_temp.d('bare')), null, 'and nothing when there is no plan');

-- Someone deletes their account
select pg_temp.forget();
delete from public.schools where id = pg_temp.school('rio');
set local role authenticated;
select pg_temp.sign_in('ann');
select is((pg_temp.ask_of('fine')).answer, 'gone', 'the review went with the school');
select is(pg_temp.mine('fine') ->> 'who', 'Rio School', 'Ann can still read what it was about');
select is((select count(*)::int from unnest(pg_temp.alerts('ann')) one where one like 'News from Subloom Please open the app to read it. /reviews/%'), 1, 'and hears it');
select is(pg_temp.lines(), '{}', 'without a line of its own');
select pg_temp.sign_in('ana');
select throws_ok($$select public.decide_review_ask((pg_temp.ask_of('fine')).id, 'removed', '{mixed_up}')$$, 'P0001', 'Someone answered this already.', 'there is nothing left to decide');
select is(public.open_review_ask((pg_temp.ask_of('fine')).id) ->> 'with_name', 'Rio School', 'the page still opens');
select is(public.open_review_ask((pg_temp.ask_of('late')).id) ->> 'answer', 'removed', 'and an old one too');
reset role;
-- Only because all of this is one transaction: both links to Ann are cleared at once there.
update public.shifts set match_id = null;
delete from auth.users where id = pg_temp.person('ann');
select is((select count(*)::int from public.review_asks where asked_by = pg_temp.person('ann')), 0, 'everything about Ann goes with her');

select * from finish();
rollback;
