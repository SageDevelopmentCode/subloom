-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Kim (a...) runs a school Sam (d...) said yes to. Ned (b...) and Lee (e...) have nothing to do with them.
-- Ana (0...) is on the team, with her authenticator.
create temp table who (name text primary key, id uuid);
insert into who values
  ('kim', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), ('ned', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  ('sam', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'), ('lee', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'),
  ('ana', '00000000-0000-4000-8000-000000000000');
delete from public.subs;
delete from public.schools;
insert into auth.users (id, email, aud, role) select id, name || '@pgtap.test', 'authenticated', 'authenticated' from who;
insert into public.admins (user_id) select id from who where name = 'ana';
update public.profiles p set role = 'school', full_name = initcap(w.name) || ' Alvarez', phone = '+15550100101' from who w where w.id = p.id and w.name in ('kim', 'ned');
update public.profiles p set role = 'sub', full_name = initcap(w.name) || ' Lastname', phone = '+15550100102' from who w where w.id = p.id and w.name in ('sam', 'lee');
insert into public.schools (owner_id, name, street, city, state, zip, age_min, age_max, status)
select id, initcap(name) || ' School', '1 Secret Street', 'Austin', 'TX', '78702', 4, 11, 'approved' from who where name in ('kim', 'ned');
insert into public.subs (user_id, zip, experience, age_groups, training, free_mornings, miles, hourly_rate, early_alerts, status, submitted_at)
select id, '78701', '{teacher}', '{6-7}', '{cpr}', '{mon,thu}', 20, 25, false, 'approved', now() from who where name in ('sam', 'lee');
insert into public.matches (id, school_id, sub_id, days, reasons, message, hourly_rate, status, answered_at, school_seen_at, sub_seen_at)
select '11111111-1111-4111-8111-111111111111', h.id, s.id, '{thu}', '{same_day}', 'Could you be our Thursday sub?', 25, 'talking', now() - interval '1 hour', now(), now()
from public.schools h, public.subs s where h.owner_id = (select id from who where name = 'kim') and s.user_id = (select id from who where name = 'sam');

create function pg_temp.sign_in(who_name text) returns void language plpgsql security definer as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', (select id from who where name = who_name), 'role', 'authenticated', 'aal', case when who_name = 'ana' then 'aal2' else 'aal1' end)::text, true);
end;
$$;
create function pg_temp.m() returns uuid language sql immutable as $$ select '11111111-1111-4111-8111-111111111111'::uuid; $$;
create function pg_temp.mine() returns jsonb language sql as $$ select public.my_matches() -> 0; $$;
create function pg_temp.at(days integer) returns timestamptz language sql as $$ select date_trunc('hour', now()) + make_interval(days => days); $$;
create function pg_temp.say(words text) returns void language sql as $$ select public.send_message(gen_random_uuid(), pg_temp.m(), words); $$;
create function pg_temp.pings(person text) returns bigint language sql security definer as $$
  select count(*) from realtime.messages where topic = 'person:' || (select id from who where name = person);
$$;

-- Who may do any of this
set local role authenticated;
select throws_ok('select * from public.match_messages', '42501', null, 'nobody reads the messages directly');
select throws_ok('select * from public.match_times', '42501', null, 'or the times');
select throws_ok('select * from public.match_reports', '42501', null, 'or the reports');
select throws_ok($$select private.hold_match(pg_temp.m())$$, '42501', null, 'and the helpers are out of reach');
select pg_temp.sign_in('ned');
select throws_ok($$select pg_temp.say('Hello')$$, 'P0001', 'There is no such match.', 'another school can not write in it');
select is(public.read_messages(pg_temp.m()), '[]', 'or read it');
select throws_ok($$select public.offer_times(pg_temp.m(), 'interview', array[pg_temp.at(2)], 'https://zoom.us/j/1')$$, 'P0001', 'There is no such match.', 'or offer a time');
select throws_ok($$select public.join_bench(pg_temp.m())$$, 'P0001', 'There is no such match.', 'or hire');
select throws_ok($$select public.report_match(pg_temp.m(), 'rude')$$, 'P0001', 'There is no such match.', 'or report it');
select pg_temp.sign_in('lee');
select throws_ok($$select pg_temp.say('Hello')$$, 'P0001', 'There is no such match.', 'and neither can another sub');

-- Chat
select pg_temp.sign_in('kim');
select lives_ok($$select public.send_message('22222222-2222-4222-8222-222222222222', pg_temp.m(), '  Hi Sam!
')$$, 'the school writes');
select lives_ok($$select public.send_message('22222222-2222-4222-8222-222222222222', pg_temp.m(), 'Hi Sam!')$$, 'and sending the same one again is fine');
select is(jsonb_array_length(public.read_messages(pg_temp.m())), 1, 'because it is only there once');
select is(public.read_messages(pg_temp.m()) -> 0 ->> 'body', 'Hi Sam!', 'without the spaces around it');
select is((pg_temp.mine() ->> 'unseen')::boolean, false, 'your own message is not news');
select throws_ok($$select pg_temp.say('   ')$$, '23514', null, 'an empty one is not a message');
select throws_ok($$select pg_temp.say(repeat('a', 1001))$$, '23514', null, 'and there is a longest one');
select throws_ok($$select pg_temp.say('It is 123-45-6789 ok')$$, 'P0001', 'Never send a Social Security number.', 'a Social Security number never goes out');
select lives_ok($$select pg_temp.say('Call me at 512-555-0142')$$, 'a phone number is up to them');
select pg_temp.sign_in('sam');
select is((pg_temp.mine() ->> 'unseen')::boolean, true, 'the sub has something new');
select is(pg_temp.mine() -> 'last' ->> 'body', 'Call me at 512-555-0142', 'and sees the last of it in the list');
select is((public.read_messages(pg_temp.m()) -> 0 ->> 'mine')::boolean, false, 'it came from the other side');
select is(jsonb_array_length(public.read_messages(pg_temp.m(), (public.read_messages(pg_temp.m()) -> 1 ->> 'place')::bigint)), 1, 'older ones come page by page');
select public.see_match(pg_temp.m());
select is((pg_temp.mine() ->> 'unseen')::boolean, false, 'and it stops being new');

-- Interview
select throws_ok($$select public.offer_times(pg_temp.m(), 'interview', array[pg_temp.at(2)], 'https://zoom.us/j/1')$$, 'P0001', 'There is no such match.', 'a sub does not offer times');
select throws_ok($$select public.pick_time(pg_temp.m(), 'interview', pg_temp.at(2))$$, 'P0001', 'Something changed. That step is not open.', 'or pick one before there are any');
select pg_temp.sign_in('kim');
select throws_ok($$select public.save_check(pg_temp.m(), 'Clear Checks', current_date - 1)$$, 'P0001', 'Something changed. That step is not open.', 'no check before the interview');
select throws_ok($$select public.order_check(pg_temp.m())$$, 'P0001', 'Something changed. That step is not open.', 'and no order');
select throws_ok($$select public.finish_time(pg_temp.m(), 'interview')$$, 'P0001', 'Something changed. That step is not open.', 'an interview nobody set did not happen');
select throws_ok($$select public.finish_time(pg_temp.m(), 'interview', true)$$, 'P0001', 'Something changed. That step is not open.', 'and can not be skipped');
select throws_ok($$select public.offer_times(pg_temp.m(), 'interview', array[now() - interval '1 hour'], 'https://zoom.us/j/1')$$, 'P0001', 'One of those times has passed.', 'not in the past');
select throws_ok($$select public.offer_times(pg_temp.m(), 'interview', '{}', 'https://zoom.us/j/1')$$, 'P0001', null, 'not without a time');
select throws_ok($$select public.offer_times(pg_temp.m(), 'interview', array[pg_temp.at(1), pg_temp.at(2), pg_temp.at(3), pg_temp.at(4)], 'https://zoom.us/j/1')$$, '23514', null, 'not four');
select throws_ok($$select public.offer_times(pg_temp.m(), 'interview', array[pg_temp.at(1)])$$, '23514', null, 'not without a link');
select throws_ok(format($$select public.offer_times(pg_temp.m(), 'interview', array[pg_temp.at(1)], %L)$$, link), '23514', null, 'not with ' || link)
from unnest(array['http://zoom.us/j/1', 'https://zoom.us.evil.test/j/1', 'https://evil.test/zoom.us/j/1', 'https://zoom.us@evil.test/j/1', 'https://notzoom.us/j/1', 'https://zoom.us/']) as bad (link);
select lives_ok(format($$select public.offer_times(pg_temp.m(), 'interview', array[pg_temp.at(1)], %L)$$, link), 'fine with ' || link)
from unnest(array['https://us02web.zoom.us/j/123?pwd=a', 'https://meet.google.com/abc-defg-hij', 'https://teams.microsoft.com/l/meetup-join/1', 'https://facetime.apple.com/join#v=1&p=x']) as good (link);
select lives_ok($$select public.offer_times(pg_temp.m(), 'interview', array[pg_temp.at(3), pg_temp.at(2), pg_temp.at(2)], 'https://zoom.us/j/1')$$, 'the school offers times');
select is(jsonb_array_length(pg_temp.mine() -> 'interview' -> 'offered'), 2, 'each only once');
select throws_ok($$select public.pick_time(pg_temp.m(), 'interview', pg_temp.at(2))$$, 'P0001', 'There is no such match.', 'the school does not pick');
select pg_temp.sign_in('sam');
select is((pg_temp.mine() ->> 'unseen')::boolean, true, 'that is news for the sub');
select throws_ok($$select public.pick_time(pg_temp.m(), 'interview', pg_temp.at(5))$$, 'P0001', 'Something changed. That step is not open.', 'only a time that was offered');
select lives_ok($$select public.refuse_times(pg_temp.m(), 'interview')$$, 'none of them may work');
select pg_temp.sign_in('kim');
select isnt(pg_temp.mine() -> 'interview' ->> 'refused_at', null, 'which the school sees');
select lives_ok($$select public.offer_times(pg_temp.m(), 'interview', array[pg_temp.at(4)], 'https://zoom.us/j/1')$$, 'so it offers another');
select is(pg_temp.mine() -> 'interview' ->> 'refused_at', null, 'and that starts over');
select pg_temp.sign_in('sam');
select lives_ok($$select public.pick_time(pg_temp.m(), 'interview', pg_temp.at(4))$$, 'the sub picks');
select lives_ok($$select public.pick_time(pg_temp.m(), 'interview', pg_temp.at(4))$$, 'twice is fine');
select pg_temp.sign_in('kim');
select is((pg_temp.mine() -> 'interview' ->> 'picked')::timestamptz, pg_temp.at(4), 'it is set for both');
select lives_ok($$select public.finish_time(pg_temp.m(), 'interview')$$, 'they talked');
select throws_ok($$select public.offer_times(pg_temp.m(), 'interview', array[pg_temp.at(5)], 'https://zoom.us/j/1')$$, 'P0001', 'Something changed. That step is not open.', 'and that is done');

-- Check
select throws_ok($$select public.offer_times(pg_temp.m(), 'visit', array[pg_temp.at(5)])$$, 'P0001', 'Something changed. That step is not open.', 'no visit before the check');
select throws_ok($$select public.finish_time(pg_temp.m(), 'visit', true)$$, 'P0001', 'Something changed. That step is not open.', 'skipping it does not get around that');
select throws_ok($$select public.set_hire_step(pg_temp.m(), 'list', true)$$, 'P0001', 'Something changed. That step is not open.', 'and no hiring');
select throws_ok($$select public.join_bench(pg_temp.m())$$, 'P0001', 'Something changed. That step is not open.', 'and no bench');
select lives_ok($$select public.order_check(pg_temp.m())$$, 'the school orders the check');
select throws_ok($$select public.save_check(pg_temp.m(), 'Clear Checks', current_date + 3)$$, 'P0001', 'That date does not work.', 'it can not finish later');
select throws_ok($$select public.save_check(pg_temp.m(), 'Clear Checks', null)$$, 'P0001', 'That date does not work.', 'or without a date');
select throws_ok($$select public.save_check(pg_temp.m(), ' ', current_date - 1)$$, '23514', null, 'or without a company');
select pg_temp.sign_in('sam');
select isnt(pg_temp.mine() -> 'check' ->> 'ordered_at', null, 'the sub knows to look for an email');
select throws_ok($$select public.save_check(pg_temp.m(), 'Me', current_date - 1)$$, 'P0001', 'There is no such match.', 'and can not say it is done');
select pg_temp.sign_in('kim');
select lives_ok($$select public.save_check(pg_temp.m(), ' Clear Checks ', current_date - 1)$$, 'the school saves it');
select is(pg_temp.mine() -> 'check' ->> 'company', 'Clear Checks', 'with who ran it');

-- Visit
select throws_ok($$select public.set_hire_step(pg_temp.m(), 'list', true)$$, 'P0001', 'Something changed. That step is not open.', 'the papers wait for the visit');
select lives_ok($$select public.offer_times(pg_temp.m(), 'visit', array[pg_temp.at(6)], 'https://evil.test')$$, 'a visit needs no link');
select is(pg_temp.mine() -> 'visit' ->> 'link', null, 'and never keeps one');
select pg_temp.sign_in('sam');
select unalike(public.my_matches()::text, '%Secret Street%', 'no address yet');
select lives_ok($$select public.pick_time(pg_temp.m(), 'visit', pg_temp.at(6))$$, 'the sub picks a time to come');
select alike(public.my_matches()::text, '%Secret Street%', 'and sees where to go');
select unalike(public.my_matches()::text, '%Alvarez%', 'but still no last name');
select unalike(public.my_matches()::text, '%5550100101%', 'or phone number');
select is(pg_temp.mine() ->> 'hire', null, 'or what the school ticks off');
select pg_temp.sign_in('kim');
select lives_ok($$select public.finish_time(pg_temp.m(), 'visit', true)$$, 'the school can skip it after all');
select lives_ok($$select public.offer_times(pg_temp.m(), 'visit', array[pg_temp.at(7)])$$, 'and change its mind');
select throws_ok($$select public.set_hire_step(pg_temp.m(), 'list', true)$$, 'P0001', 'Something changed. That step is not open.', 'which opens it again');
select public.finish_time(pg_temp.m(), 'visit', true);

-- Hiring
select unalike(public.my_matches()::text, '%Lastname%', 'the last name is still closed');
select lives_ok($$select public.set_hire_step(pg_temp.m(), 'list', true)$$, 'tick one');
select lives_ok($$select public.set_hire_step(pg_temp.m(), 'papers', true)$$, 'tick two');
select throws_ok($$select public.join_bench(pg_temp.m())$$, 'P0001', 'Something changed. That step is not open.', 'two of three is not enough');
select lives_ok($$select public.set_hire_step(pg_temp.m(), 'pay', true)$$, 'tick three');
select lives_ok($$select public.set_hire_step(pg_temp.m(), 'pay', false)$$, 'a tick comes off again');
select throws_ok($$select public.join_bench(pg_temp.m())$$, 'P0001', 'Something changed. That step is not open.', 'and then it counts as open');
select public.set_hire_step(pg_temp.m(), 'pay', true);
select lives_ok($$select public.join_bench(pg_temp.m())$$, 'on the bench');
select lives_ok($$select public.join_bench(pg_temp.m())$$, 'twice is fine');
select alike(public.my_matches()::text, '%Sam Lastname%', 'the last name opens');
select lives_ok($$select pg_temp.say('Welcome!')$$, 'and they can still write');
select pg_temp.sign_in('sam');
select alike(public.my_matches()::text, '%5550100101%', 'the sub gets a number too');
reset role;
select throws_ok($$update public.matches set hire_pay_at = null$$, '23514', null, 'the table itself holds that rule');

-- Live
select cmp_ok(pg_temp.pings('kim'), '>', 0::bigint, 'the school hears that something changed');
select is(pg_temp.pings('kim'), pg_temp.pings('sam'), 'and so does the sub, as often');
select is(pg_temp.pings('ned'), 0::bigint, 'and nobody else');
select is_empty($$select 1 from realtime.messages where payload::text like '%Welcome%'$$, 'without what was said');

-- Emails about news
select results_eq($$select to_name, to_email, news, to_school from public.prepare_match_email((select id from who where name = 'kim'), pg_temp.m(), 'news')$$,
  $$values ('Sam', 'sam@pgtap.test', 'message', false)$$, 'the other side hears about it');
select is_empty($$select * from public.prepare_match_email((select id from who where name = 'kim'), pg_temp.m(), 'news')$$, 'once');
set local role authenticated;
select pg_temp.sign_in('kim');
select pg_temp.say('And one more');
reset role;
select is_empty($$select * from public.prepare_match_email((select id from who where name = 'kim'), pg_temp.m(), 'news')$$, 'also when there is more to read');
set local role authenticated;
select pg_temp.sign_in('sam');
select public.see_match(pg_temp.m());
reset role;
select is_empty($$select * from public.prepare_match_email((select id from who where name = 'kim'), pg_temp.m(), 'news')$$, 'and never after they looked');
select is_empty($$select * from public.prepare_match_email((select id from who where name = 'ned'), pg_temp.m(), 'news')$$, 'or for a stranger');
set local role authenticated;
select pg_temp.sign_in('kim');
select pg_temp.say('Are you there?');
reset role;
select is((select news from public.prepare_match_email((select id from who where name = 'kim'), pg_temp.m(), 'news')), 'message', 'looking starts it over');

-- Reports
delete from net.http_request_queue;
delete from vault.secrets where name in ('DISCORD_SIGNUPS_WEBHOOK_URL', 'admin_url');
select vault.create_secret('http://signups.test/hook', 'DISCORD_SIGNUPS_WEBHOOK_URL');
set local role authenticated;
select pg_temp.sign_in('sam');
select throws_ok($$select public.waiting_reports()$$, '42501', null, 'only the team reads reports');
select throws_ok($$select public.open_report(gen_random_uuid())$$, '42501', null, 'or a chat');
select throws_ok($$select public.report_match(pg_temp.m(), 'because')$$, '23514', null, 'a report has a reason');
select lives_ok($$select public.report_match(pg_temp.m(), 'unsafe', ' They asked for money. ', true)$$, 'a sub reports the chat and ends it');
select is(pg_temp.mine() ->> 'status', 'ended', 'which closes it');
select throws_ok($$select pg_temp.say('Hello?')$$, 'P0001', 'This one is closed.', 'nobody writes after that');
select ok(jsonb_array_length(public.read_messages(pg_temp.m())) > 0, 'what was said stays');
select lives_ok($$select public.report_match(pg_temp.m(), 'other')$$, 'and can be reported later too');
select pg_temp.sign_in('kim');
select unalike(public.my_matches()::text, '%report%', 'the school is not told about a report');
select pg_temp.sign_in('ana');
select is(jsonb_array_length(public.waiting_reports()), 2, 'the team sees both');
-- By its reason, because both came in at the same moment here.
create temp table seen as select (one ->> 'id')::uuid as id from jsonb_array_elements(public.waiting_reports()) as one where one ->> 'reason' = 'unsafe';
select is(public.open_report((select id from seen)) ->> 'note', 'They asked for money.', 'with what they wrote');
select alike(public.open_report((select id from seen))::text, '%Hi Sam!%', 'and the chat it is about');
select is(public.open_report(gen_random_uuid()), null, 'and nothing without a report');
select lives_ok($$select public.settle_report((select id from seen))$$, 'and settles it');
select is(jsonb_array_length(public.waiting_reports()), 1, 'which takes it off the list');
reset role;
create temp table posts as select url, convert_from(body, 'UTF8') as body from net.http_request_queue;
select is((select count(*) from posts where url = 'http://signups.test/hook'), 2::bigint, 'both are posted to the sign-ups channel');
select is((select count(*) from posts where body like '%Safety report about a chat. Read it now.%'), 1::bigint, 'and the unsafe one says so');
select is((select count(*) from posts where body like '%/reports/' || (select id from seen) || '%'), 1::bigint, 'with a link to it');
select is((select count(*) from posts where body ~* 'money|sam|kim|lastname|alvarez'), 0::bigint, 'and never who it was or what they wrote');

set local role anon;
select throws_ok($$select public.read_messages(pg_temp.m())$$, '42501', null, 'nobody gets in without signing in');
reset role;

select * from finish();
rollback;
