-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Kim, Ned and seven more each run a school. Sam and Lee are subs, Pam is one who is not approved yet, and
-- Ana is on the team. Sam is free on Monday and Thursday, and goes 20 miles.
create temp table who (name text primary key, id uuid default gen_random_uuid());
insert into who (name) values ('kim'), ('ned'), ('sam'), ('lee'), ('pam'), ('ana'), ('s1'), ('s2'), ('s3'), ('s4'), ('s5'), ('far'), ('out');
grant select on who to authenticated;
delete from public.subs;
delete from public.schools;
insert into auth.users (id, email, aud, role, email_confirmed_at) select id, name || '@pgtap.test', 'authenticated', 'authenticated', now() from who;
insert into public.admins (user_id) select id from who where name = 'ana';
update public.profiles p set role = 'school', full_name = initcap(w.name) || ' Alvarez', phone = '+15550100101' from who w where w.id = p.id and w.name not in ('sam', 'lee', 'pam', 'ana');
update public.profiles p set role = 'sub', full_name = initcap(w.name) || ' Lastname', phone = '+15550100102' from who w where w.id = p.id and w.name in ('sam', 'lee', 'pam');
insert into public.schools (owner_id, name, street, city, state, zip, kid_count, age_min, age_max, teaching_styles, status)
select id, initcap(name) || ' School', '1 Secret Street', 'Austin', case when name = 'out' then 'LA' else 'TX' end,
  case when name = 'far' then '77002' else '78702' end, '1-10', 4, 11, '{projects}', 'approved'
from who where name not in ('sam', 'lee', 'pam', 'ana');
insert into public.subs (user_id, zip, state, experience, age_groups, training, free_mornings, free_afternoons, miles, hourly_rate, early_alerts, status, submitted_at)
select id, '78701', 'TX', '{teacher}', '{6-7}', '{cpr}', '{thu,mon}', '{mon}', 20, 25, false, case when name = 'pam' then 'in_review' else 'approved' end, now()
from who where name in ('sam', 'lee', 'pam');

create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Chicago')::date; $$;
-- The next Monday or Tuesday, and so on, at least a day away.
create function pg_temp.next_day(isodow integer) returns date language sql as $$
  select d::date from generate_series(pg_temp.today() + 1, pg_temp.today() + 7, '1 day') as d where extract(isodow from d) = isodow;
$$;
create function pg_temp.sign_in(who_name text) returns void language plpgsql security definer as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', (select id from who where name = who_name), 'role', 'authenticated', 'aal', case when who_name = 'ana' then 'aal2' else 'aal1' end)::text, true);
end;
$$;
create function pg_temp.person(who_name text) returns uuid language sql security definer as $$ select id from who where name = who_name; $$;
create function pg_temp.school(who_name text) returns uuid language sql security definer as $$ select id from public.schools where owner_id = pg_temp.person(who_name); $$;
create function pg_temp.sub(who_name text) returns uuid language sql security definer as $$ select id from public.subs where user_id = pg_temp.person(who_name); $$;
create function pg_temp.request(sub_name text, school_name text) returns uuid language sql security definer as $$
  select id from public.bench_requests where sub_id = pg_temp.sub(sub_name) and school_id = pg_temp.school(school_name) order by created_at desc, (status = 'open') desc limit 1;
$$;
create function pg_temp.found() returns text[] language sql as $$ select array(select one ->> 'name' from jsonb_array_elements(public.find_schools()) with ordinality as l (one, place) order by place); $$;
create function pg_temp.names(days text[]) returns text[] language sql as $$
  select array(select one ->> 'name' from jsonb_array_elements(public.search_subs(days, 4, 11, '{}', null, null, 0, 20) -> 'subs') as one);
$$;

-- Who may do any of this
set local role authenticated;
select pg_temp.sign_in('sam');
select throws_ok('select * from public.bench_requests', '42501', null, 'nobody reads the requests directly');
select throws_ok('select * from public.school_openings', '42501', null, 'or who is looking');
select throws_ok($$insert into public.sub_days values (pg_temp.sub('sam'), current_date, false)$$, '42501', null, 'or writes a day');
select throws_ok($$select private.school_card(gen_random_uuid(), gen_random_uuid())$$, '42501', null, 'the helpers are out of reach');
select throws_ok($$select * from public.prepare_request_email(auth.uid(), gen_random_uuid(), 'request')$$, '42501', null, 'and so are the emails');
select throws_ok($$select public.set_opening('{mon}', true)$$, '42501', null, 'a sub has no school to list');
select pg_temp.sign_in('kim');
select throws_ok($$select public.find_schools()$$, '42501', null, 'a school does not look for schools');
select throws_ok($$select public.pause_me(true)$$, '42501', null, 'or pauses a sub');
select throws_ok($$select public.confirm_week()$$, '42501', null, 'or confirms a week');
select throws_ok($$select public.set_day(pg_temp.next_day(1), false)$$, '42501', null, 'or takes a day off');
select pg_temp.sign_in('pam');
select throws_ok($$select public.find_schools()$$, '42501', null, 'someone who is not approved waits');
select throws_ok($$select public.ask_school(pg_temp.school('kim'), 25)$$, '42501', null, 'and can not ask');

-- Turning it on
select pg_temp.sign_in('sam');
select is(pg_temp.found(), '{}', 'nobody is listed until they say so');
select pg_temp.sign_in('kim');
select is(public.my_opening(), null, 'a school starts without one');
select throws_ok($$select public.set_opening('{}', true)$$, 'P0001', 'Subs need this answer.', 'it needs days');
select throws_ok($$select public.set_opening('{sun}', true)$$, '23514', null, 'on a weekday');
select lives_ok($$select public.set_opening('{thu,mon,thu}', true)$$, 'the school turns it on');
select is(public.my_opening(), '{"days": ["mon", "thu"], "is_on": true}'::jsonb, 'with each day once, in order');
select pg_temp.sign_in('ned');
select public.set_opening('{tue,mon}', true);
select pg_temp.sign_in('far');
select public.set_opening('{mon,thu}', true);
select pg_temp.sign_in('out');
select public.set_opening('{mon,thu}', true);
select pg_temp.sign_in('sam');
select is(pg_temp.found(), '{Kim School,Ned School}', 'the one with the most shared days first, and nobody too far or in another state');
select unalike(public.find_schools()::text, '%Secret Street%', 'no address');
select unalike(public.find_schools()::text, '%78702%', 'no zip code');
select unalike(public.find_schools()::text, '%Alvarez%', 'and nobody''s name');
select pg_temp.sign_in('ned');
select public.set_opening('{tue}', false);
select pg_temp.sign_in('sam');
select is(pg_temp.found(), '{Kim School}', 'off is off');

-- Asking
select throws_ok($$select public.ask_school(pg_temp.school('ned'), 25)$$, 'P0001', 'This school is not looking right now.', 'one that is off can not be asked');
select throws_ok($$select public.ask_school(pg_temp.school('far'), 25)$$, 'P0001', 'This school is not looking right now.', 'or one that is too far');
select throws_ok($$select public.ask_school(gen_random_uuid(), 25)$$, 'P0001', 'This school is not looking right now.', 'or none at all');
select throws_ok($$select public.ask_school(pg_temp.school('kim'), 24)$$, 'P0001', 'Something changed.', 'the rate is the one they saw');
select lives_ok($$select public.ask_school(pg_temp.school('kim'), 25)$$, 'Sam asks Kim');
select is(public.ask_school(pg_temp.school('kim'), 25), pg_temp.request('sam', 'kim'), 'twice is the same request');
select is(jsonb_array_length(public.my_requests()), 1, 'and Sam sees one');
select is(public.my_requests() -> 0 ->> 'sub', null, 'with the school in it');
select is(public.my_requests() -> 0 -> 'days', '["mon", "thu"]'::jsonb, 'for the days both have');
select is(pg_temp.found(), '{Kim School}', 'the school stays in the list');
select pg_temp.sign_in('kim');
select is(public.my_requests() -> 0 -> 'sub' ->> 'name', 'Sam L.', 'Kim sees who asked, by their short name');
select unalike(public.my_requests()::text, '%+1555%', 'without a phone number');
select pg_temp.sign_in('ned');
select is(public.my_requests(), '[]', 'nobody else does');
select throws_ok($$select public.answer_request(pg_temp.request('sam', 'kim'), true)$$, 'P0001', 'There is no such request.', 'or answers it');
select pg_temp.sign_in('lee');
select throws_ok($$select public.take_back_request(pg_temp.request('sam', 'kim'))$$, 'P0001', 'This request is closed.', 'or takes it back');
select pg_temp.sign_in('sam');
select throws_ok($$select public.answer_request(pg_temp.request('sam', 'kim'), true)$$, 'P0001', 'There is no such request.', 'and Sam can not say yes for Kim');

-- The emails
reset role;
select results_eq($$select to_name, to_email, sub_name, days from public.prepare_request_email(pg_temp.person('sam'), pg_temp.request('sam', 'kim'), 'request')$$,
  $$values ('Kim', 'kim@pgtap.test', 'Sam L.', '{mon,thu}'::text[])$$, 'the school gets an email');
select is_empty($$select * from public.prepare_request_email(pg_temp.person('lee'), pg_temp.request('sam', 'kim'), 'request')$$, 'only when the one who asked sends it');
select is_empty($$select * from public.prepare_request_email(pg_temp.person('kim'), pg_temp.request('sam', 'kim'), 'request_no')$$, 'and there is no no to send');
select public.request_emailed(pg_temp.request('sam', 'kim'), 'request');
select is_empty($$select * from public.prepare_request_email(pg_temp.person('sam'), pg_temp.request('sam', 'kim'), 'request')$$, 'once');

-- Yes
set local role authenticated;
select pg_temp.sign_in('kim');
create temp table made as select public.answer_request(pg_temp.request('sam', 'kim'), true) as id;
select isnt((select id from made), null, 'Kim says yes');
select is(public.answer_request(pg_temp.request('sam', 'kim'), true), (select id from made), 'twice is the same match');
select throws_ok($$select public.answer_request(pg_temp.request('sam', 'kim'), false)$$, 'P0001', 'This request is closed.', 'and it can not turn into a no');
select is(public.my_requests(), '[]', 'nothing is waiting any more');
select is(public.my_matches() -> 0 ->> 'status', 'talking', 'the two can talk');
select is((public.my_matches() -> 0 ->> 'asked')::boolean, true, 'and it says that Sam asked');
select is((public.my_matches() -> 0 ->> 'unseen')::boolean, false, 'Kim has no dot, because Kim did it');
select lives_ok($$select public.offer_times((select id from made), 'interview', array[now() + interval '2 days'], 'https://zoom.us/j/1')$$, 'the interview comes next');
select pg_temp.sign_in('sam');
select is((public.my_matches() -> 0 ->> 'unseen')::boolean, true, 'Sam has a dot');
select is(public.my_requests() -> 0 ->> 'status', 'accepted', 'the request says yes');
select is(pg_temp.found(), '{}', 'and the school is no longer in the list');
select throws_ok($$select public.ask_school(pg_temp.school('kim'), 25)$$, 'P0001', 'You two are already in touch.', 'or can be asked again');
select throws_ok($$select public.take_back_request(pg_temp.request('sam', 'kim'))$$, 'P0001', 'This request is closed.', 'and it is too late to take it back');
reset role;
-- As it was before Kim offered a time.
update public.matches set sub_news = 'request_yes' where id = (select id from made);
select is((select news from public.prepare_match_email(pg_temp.person('kim'), (select id from made), 'news')), 'request_yes', 'the yes goes out by email');

-- No, and asking again
set local role authenticated;
select pg_temp.sign_in('lee');
select public.ask_school(pg_temp.school('kim'), 25);
select pg_temp.sign_in('kim');
select is(public.answer_request(pg_temp.request('lee', 'kim'), false), null, 'Kim says no to Lee');
select is(public.answer_request(pg_temp.request('lee', 'kim'), false), null, 'twice is fine');
select throws_ok($$select public.answer_request(pg_temp.request('lee', 'kim'), true)$$, 'P0001', 'This request is closed.', 'but no is no');
select pg_temp.sign_in('lee');
select is(public.my_requests() -> 0 ->> 'status', 'declined', 'Lee hears it');
select isnt(public.find_schools() -> 0 ->> 'ask_again_at', null, 'and when to ask again');
select throws_ok($$select public.ask_school(pg_temp.school('kim'), 25)$$, 'P0001', 'You asked this school not long ago.', 'not before that');
reset role;
select is((select to_email from public.prepare_request_email(pg_temp.person('kim'), pg_temp.request('lee', 'kim'), 'request_no')), 'lee@pgtap.test', 'the no goes out by email');
update public.bench_requests set created_at = now() - interval '31 days', expires_at = now() - interval '24 days' where id = pg_temp.request('lee', 'kim');
set local role authenticated;
select is(public.find_schools() -> 0 ->> 'ask_again_at', null, 'after 30 days');
select lives_ok($$select public.ask_school(pg_temp.school('kim'), 25)$$, 'they can');

-- No answer
reset role;
update public.bench_requests set created_at = now() - interval '8 days', expires_at = now() - interval '1 day' where id = pg_temp.request('lee', 'kim') and status = 'open';
set local role authenticated;
select is(public.my_requests() -> 0 ->> 'status', 'expired', 'a week is enough');
select throws_ok($$select public.ask_school(pg_temp.school('kim'), 25)$$, 'P0001', 'You asked this school not long ago.', 'and no answer counts as a no');
select pg_temp.sign_in('kim');
select is(public.my_requests(), '[]', 'the school no longer sees it');
select throws_ok($$select public.answer_request(pg_temp.request('lee', 'kim'), true)$$, 'P0001', 'This request is closed.', 'or can say yes');

-- Five at most, and taking one back
reset role;
delete from public.bench_requests;
insert into public.school_openings (school_id, days, on_at) select pg_temp.school(name), '{mon}', now() from who where name ~ '^s\d$' on conflict (school_id) do nothing;
set local role authenticated;
select pg_temp.sign_in('lee');
select public.ask_school(pg_temp.school(name), 25) from who where name ~ '^s\d$';
select throws_ok($$select public.ask_school(pg_temp.school('kim'), 25)$$, 'P0001', 'Five open requests is the most.', 'five is the most');
select lives_ok($$select public.take_back_request(pg_temp.request('lee', 's1'))$$, 'Lee takes one back');
select lives_ok($$select public.take_back_request(pg_temp.request('lee', 's1'))$$, 'twice is fine');
select lives_ok($$select public.ask_school(pg_temp.school('s1'), 25)$$, 'and may ask that one again');
select public.take_back_request(pg_temp.request('lee', 's1'));
select throws_ok($$select public.ask_school(pg_temp.school('s1'), 25)$$, 'P0001', 'You asked this school not long ago.', 'once');
select lives_ok($$select public.ask_school(pg_temp.school('kim'), 25)$$, 'and there is room for another');

-- An invite settles a request, and so does leaving
select pg_temp.sign_in('kim');
select lives_ok($$select public.send_invite(pg_temp.sub('lee'), '{mon}', '{planned}', 'Hi Lee!', 25)$$, 'Kim invites Lee without reading it');
reset role;
select is((select status from public.bench_requests where id = pg_temp.request('lee', 'kim')), 'ended', 'which settles the request');
update public.schools set status = 'declined' where id = pg_temp.school('s2');
select is((select status from public.bench_requests where id = pg_temp.request('lee', 's2')), 'ended', 'a school that leaves takes its requests along');
update public.subs set status = 'in_review' where id = pg_temp.sub('lee');
select is((select count(*) from public.bench_requests where sub_id = pg_temp.sub('lee') and status = 'open'), 0::bigint, 'and so does a sub');
update public.subs set status = 'approved' where id = pg_temp.sub('lee');

-- Pausing
set local role authenticated;
select pg_temp.sign_in('ned');
select is((select count(*) from unnest(pg_temp.names('{mon}'))), 2::bigint, 'Ned finds both');
select pg_temp.sign_in('sam');
select lives_ok($$select public.pause_me(true)$$, 'Sam takes a break');
select throws_ok($$select public.ask_school(pg_temp.school('s3'), 25)$$, 'P0001', 'You are paused.', 'and can not ask meanwhile');
select pg_temp.sign_in('ned');
select is(pg_temp.names('{mon}'), '{Lee L.}', 'Ned finds only Lee');
select throws_ok($$select public.send_invite(pg_temp.sub('sam'), '{mon}', '{planned}', 'Hi Sam!', 25)$$, 'P0001', 'This sub is taking a break.', 'and can not invite Sam from a page that was open');
select pg_temp.sign_in('kim');
select is((select (one -> 'sub' ->> 'paused')::boolean from jsonb_array_elements(public.my_matches()) as one where one ->> 'status' = 'talking'), true, 'Kim, who talks to Sam, sees it');
select pg_temp.sign_in('sam');
select lives_ok($$select public.pause_me(false)$$, 'and back');
select pg_temp.sign_in('ned');
select is((select count(*) from unnest(pg_temp.names('{mon}'))), 2::bigint, 'Ned finds both again');

-- A week that is still right comes first
reset role;
update public.subs set week_confirmed_at = now() - interval '20 days' where id = pg_temp.sub('sam');
update public.subs set week_confirmed_at = now() - interval '2 days' where id = pg_temp.sub('lee');
set local role authenticated;
select is(pg_temp.names('{mon}'), '{Lee L.,Sam L.}', 'a fresh week goes first');
reset role;
update public.subs set week_confirmed_at = now() - interval '20 days' where id = pg_temp.sub('lee');
set local role authenticated;
select pg_temp.sign_in('sam');
select lives_ok($$select public.confirm_week()$$, 'Sam says it is still right');
select pg_temp.sign_in('ned');
select is(pg_temp.names('{mon}'), '{Sam L.,Lee L.}', 'and is first now');
select pg_temp.sign_in('lee');
update public.subs set free_mornings = '{mon,tue}' where user_id = auth.uid();
select is((select week_confirmed_at > now() - interval '1 minute' from public.subs where user_id = auth.uid()), true, 'changing the week says the same');
reset role;
update public.subs set week_confirmed_at = now() - interval '20 days' where id = pg_temp.sub('lee');
set local role authenticated;
update public.subs set hourly_rate = 26 where user_id = auth.uid();
select is((select week_confirmed_at < now() - interval '1 day' from public.subs where user_id = auth.uid()), true, 'changing the rate does not');

-- Days off
select pg_temp.sign_in('sam');
select lives_ok($$select public.set_day(pg_temp.next_day(1), false)$$, 'Sam takes a Monday off');
select is((select count(*) from public.sub_days), 1::bigint, 'and sees it');
select lives_ok($$select public.set_day(pg_temp.next_day(2), true)$$, 'and can do one Tuesday');
select lives_ok($$select public.set_day(pg_temp.next_day(3), false)$$, 'a Wednesday off changes nothing');
select is((select count(*) from public.sub_days), 2::bigint, 'so it is not kept');
select throws_ok($$select public.set_day(pg_temp.today() - 1, false)$$, 'P0001', 'That day can not be changed.', 'not yesterday');
select throws_ok($$select public.set_day(pg_temp.next_day(6), false)$$, 'P0001', 'That day can not be changed.', 'not a Saturday');
select throws_ok($$select public.set_day(pg_temp.today() + 90, false)$$, 'P0001', 'That day can not be changed.', 'and not next season');
select pg_temp.sign_in('lee');
select is((select count(*) from public.sub_days), 0::bigint, 'Lee sees none of it');
select pg_temp.sign_in('ned');
select is(public.see_sub(pg_temp.sub('sam')) ->> 'days_off', null, 'a school that only looks does not either');
reset role;
update public.matches set status = 'bench', benched_at = now(), check_ordered_at = now(), check_company = 'Clear Checks', check_finished_on = pg_temp.today(), check_saved_at = now(), hire_list_at = now(), hire_papers_at = now(), hire_pay_at = now() where id = (select id from made);
set local role authenticated;
select pg_temp.sign_in('kim');
select is((select one -> 'sub' -> 'days_off' from jsonb_array_elements(public.my_matches()) as one where one ->> 'status' = 'bench'), jsonb_build_array(pg_temp.next_day(1)), 'their bench does, and only the day off');
select pg_temp.sign_in('sam');
select lives_ok($$select public.set_day(pg_temp.next_day(1), true)$$, 'Sam can do that Monday after all');
select is((select count(*) from public.sub_days), 1::bigint, 'which is their usual week again');

-- Invited by email
reset role;
insert into public.known_invites (school_id, name, email, knows, emailed_at) values
  (pg_temp.school('kim'), 'Pam Lastname', 'pam@pgtap.test', 'parent', now()),
  (pg_temp.school('ned'), 'Pam Lastname', 'pam@pgtap.test', 'parent', now());
set local role authenticated;
select pg_temp.sign_in('sam');
select is(public.my_inviters(), '[]', 'nobody asked Sam');
select pg_temp.sign_in('pam');
select is(jsonb_array_length(public.my_inviters()), 2, 'Pam sees who did');
select is(public.my_inviters() -> 0 ->> 'person', 'Kim', 'by first name');
select unalike(public.my_inviters()::text, '%Alvarez%', 'only the first name');
create temp table refused as select (one ->> 'id')::uuid as id from jsonb_array_elements(public.my_inviters()) as one where one ->> 'school' = 'Ned School';
select pg_temp.sign_in('sam');
select lives_ok($$select public.refuse_inviter((select id from refused))$$, 'somebody else''s invite');
select pg_temp.sign_in('pam');
select is(jsonb_array_length(public.my_inviters()), 2, 'stays');
select lives_ok($$select public.refuse_inviter((select id from refused))$$, 'Pam does not know Ned');
select lives_ok($$select public.refuse_inviter((select id from refused))$$, 'twice is fine');
select is(jsonb_array_length(public.my_inviters()), 1, 'and one is left');
reset role;
update auth.users set email_confirmed_at = null where id = pg_temp.person('pam');
set local role authenticated;
select is(public.my_inviters(), '[]', 'an email nobody proved shows nothing');

-- The team
select throws_ok($$select public.open_requests(pg_temp.sub('sam'))$$, '42501', null, 'only the team counts requests');
select pg_temp.sign_in('ana');
select is(public.open_requests(pg_temp.sub('sam')), 0, 'and sees how many are open');
select is(public.school_bench(pg_temp.school('kim')) -> 'listed_days', '["mon", "thu"]'::jsonb, 'and which days a school is looking for');
select is((public.school_bench(pg_temp.school('ned')) ->> 'listed_days'), null, 'or that it is not');

select * from finish();
rollback;
