-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Kim runs a school. Ann is on the bench, Bo is new. Ana is on the team.
create temp table who (name text primary key, id uuid default gen_random_uuid());
insert into who (name) values ('kim'), ('rio'), ('ann'), ('bo'), ('ana');
grant select on who to authenticated;
delete from public.subs;
delete from public.schools;
delete from public.alerts;
delete from vault.secrets where name in ('DISCORD_ACTIVITY_BOT_WEBHOOK_URL', 'DISCORD_SIGNUPS_WEBHOOK_URL', 'DISCORD_ERRORS_WEBHOOK_URL', 'admin_url', 'send_alerts_url');
insert into auth.users (id, email, aud, role, email_confirmed_at) select id, name || '@pgtap.test', 'authenticated', 'authenticated', now() from who;
insert into public.admins (user_id) select id from who where name = 'ana';
update public.profiles p set role = case when w.name in ('kim', 'rio') then 'school' else 'sub' end, full_name = initcap(w.name) || ' Lastname', phone = '+15550100101' from who w where w.id = p.id and w.name <> 'ana';
delete from private.activity;

-- What a person sees of the list, oldest first.
create function pg_temp.lines() returns text[] language sql security definer as $$
  select array(select concat_ws(' ', l.name, '(' || l.side || ')', case when l.what = 'got' then '<' || concat_ws(' ', l.state, l.how) || '>' end, replace(l.words, '{other}', l.other_name)) from private.activity_lines l order by l.id);
$$;
create function pg_temp.clear() returns void language sql security definer as $$ delete from private.activity; $$;
create function pg_temp.did() returns text[] language sql security definer as $$ select array(select t from unnest(pg_temp.lines()) with ordinality as x (t, n) where t not like '%<%' order by n); $$;

create function pg_temp.bench() returns uuid language sql security definer as $$ select m.id from public.matches m join public.schools h on h.id = m.school_id join public.subs s on s.id = m.sub_id where h.name = 'Kim School' and s.user_id = (select id from who where name = 'ann'); $$;
create function pg_temp.asked() returns uuid language sql security definer as $$ select id from public.asks where status = 'waiting'; $$;
create function pg_temp.teachers() returns uuid[] language sql security definer as $$ select array(select t.id from public.teachers t join public.schools h on h.id = t.school_id where h.name = 'Kim School'); $$;
create function pg_temp.d() returns uuid language sql security definer as $$ select id from public.shifts where day = '2027-03-02'; $$;
create function pg_temp.e() returns uuid language sql security definer as $$ select id from public.shifts where day = '2027-03-04'; $$;
create function pg_temp.pay_id() returns uuid language sql security definer as $$ select id from public.day_pay where shift_id = pg_temp.d(); $$;
create function pg_temp.owed() returns integer language sql security definer as $$ select cents from public.day_pay where shift_id = pg_temp.d(); $$;
create function pg_temp.problem() returns uuid language sql security definer as $$ select id from public.pay_problems where ended_at is null; $$;

-- Joining ------------------------------------------------------------------------------------------

insert into public.schools (owner_id, name, street, city, state, zip, kid_count, age_min, age_max, teaching_styles)
select id, initcap(name) || ' School', '1 Secret Street', 'Austin', 'TX', case when name = 'rio' then '79901' else '78702' end, '1-10', 4, 11, '{projects}' from who where name in ('kim', 'rio') order by name;
insert into public.subs (user_id, zip, state, experience, age_groups, training, free_mornings, free_afternoons, miles, hourly_rate, early_alerts)
select id, '78701', 'TX', '{teacher}', '{6-7}', '{cpr}', '{mon,tue,wed,thu,fri}', '{mon,tue,wed,thu,fri}', 20, 25, true from who where name in ('ann', 'bo') order by name;
select is(pg_temp.lines(), array['Kim School (school) started a sign-up', 'Rio School (school) started a sign-up', 'Ann Lastname (sub) started a sign-up', 'Bo Lastname (sub) started a sign-up'], 'who started');
select pg_temp.clear();
update public.schools set status = 'in_review', submitted_at = now() where name = 'Kim School';
update public.schools set status = 'needs_more', reviewed_at = now() where name = 'Kim School';
update public.schools set status = 'in_review' where name = 'Kim School';
update public.schools set status = 'approved' where name in ('Kim School', 'Rio School');
update public.schools set street = '2 Secret Street' where name = 'Kim School';
update public.subs set status = 'waitlist' where user_id = (select id from who where name = 'ann');
update public.subs set status = 'declined' where user_id = (select id from who where name = 'ann');
update public.subs set status = 'approved', submitted_at = now();
select is((pg_temp.lines())[1:3], array['Kim School (school) sent their sign-up', 'Kim School (school) was asked for one more thing', 'Kim School (school) sent their sign-up again'], 'sent, and sent again');
select is(array(select unnest((pg_temp.lines())[4:]) order by 1), array['Ann Lastname (sub) joined the waitlist', 'Ann Lastname (sub) was approved', 'Ann Lastname (sub) was declined', 'Bo Lastname (sub) was approved', 'Kim School (school) was approved', 'Rio School (school) was approved'], 'and the decisions. Another change says nothing');
select pg_temp.clear();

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


select pg_temp.clear();
insert into public.school_reviews (school_id, decision, message, private_note) values (pg_temp.school('kim'), 'needs_more', 'Secret message', 'Secret note');
insert into public.sub_reviews (sub_id, decision) values (pg_temp.sub('ann'), 'approved');
select is(pg_temp.lines(), '{}', 'a decision says nothing until its email went out');
update public.school_reviews set emailed_at = now();
update public.sub_reviews set emailed_at = now();
select is(pg_temp.lines(), array['Kim School (school) <sent email> Our decision about their sign-up', 'Ann Lastname (sub) <sent email> Our decision about their sign-up'], 'then it does');
select pg_temp.clear();

insert into public.sub_credentials (sub_id, kind, number, status) values (pg_temp.sub('ann'), 'certificate', 'SECRET-1', 'waiting');
update public.sub_credentials set status = 'not_confirmed', status_note = 'Secret reason';
update public.sub_credentials set status = 'checked', status_note = null;
insert into public.sub_places (id, sub_id, kind, title, place_name, years, age_groups) values ('00000000-0000-4000-8000-0000000000aa', pg_temp.sub('ann'), 'classroom', 'Teacher', 'Secret Place', '1_3', '{6-7}');
insert into public.sub_vouches (id, place_id, name, email) values ('00000000-0000-4000-8000-0000000000ab', '00000000-0000-4000-8000-0000000000aa', 'Pat Secretname', 'pat@secret.test');
update public.sub_vouches set sent_at = now();
update public.sub_vouches set reminded_at = now();
insert into public.sub_vouch_answers (sub_id, person_name, person_email, title, place_name, outcome, note) values (pg_temp.sub('ann'), 'Pat Secretname', 'pat@secret.test', 'Boss', 'Secret Place', 'doubts', 'Secret words');
insert into public.known_invites (school_id, name, email, knows, expires_at) values (pg_temp.school('kim'), 'Max Secretname', 'max@secret.test', 'parent', now() + interval '14 days');
update public.known_invites set emailed_at = now();
select is(pg_temp.lines(), array[
  'Ann Lastname (sub) added a credential', 'Ann Lastname (sub) has a credential we could not confirm', 'Ann Lastname (sub) had a credential checked',
  'Pat <sent email> Can you vouch for Ann Lastname?', 'Pat <sent email> Reminder: can you vouch for Ann Lastname?', 'Ann Lastname (sub) got an answer from a past job',
  'Max <sent email> Kim School asks you to join'
], 'credentials, past jobs and people a school knows. Never what they said');

-- Matching -----------------------------------------------------------------------------------------

select pg_temp.clear();
delete from public.matches where sub_id = pg_temp.sub('bo');
set local role authenticated;
select pg_temp.sign_in('kim');
create temp table made as select public.send_invite(pg_temp.sub('bo'), '{mon}', '{same_day}', 'Secret hello', 25) as id;
reset role;
grant select on made to authenticated;
select public.match_emailed((select id from made), 'invite');
set local role authenticated;
select pg_temp.sign_in('bo');
select public.answer_invite((select id from made), true);
reset role;
select public.match_emailed((select id from made), 'answer');
set local role authenticated;
select public.send_message(gen_random_uuid(), (select id from made), 'Secret words, call +15550109999');
select public.send_message(gen_random_uuid(), (select id from made), 'More secret words');
select pg_temp.sign_in('kim');
select public.send_message(gen_random_uuid(), (select id from made), 'Secret answer');
select pg_temp.sign_in('bo');
select public.report_match((select id from made), 'unsafe', 'Secret report', true);
select is(pg_temp.lines(), array[
  'Kim School (school) invited Bo Lastname to the bench', 'Bo Lastname (sub) <sent email> You are invited to a bench', 'Bo Lastname (sub) said yes to Kim School', 'Kim School (school) <sent email> An answer to your invite',
  'Bo Lastname (sub) wrote to Kim School', 'Kim School (school) wrote to Bo Lastname', 'A safety report came in', 'Bo Lastname (sub) stopped talking with Kim School'
], 'from an invite to a report. Two messages are one line, and a report has no names');

select pg_temp.clear();
select public.pause_me(true);
select public.pause_me(false);
select pg_temp.sign_in('kim');
select public.pause_sub(pg_temp.bench(), true);
select public.pause_sub(pg_temp.bench(), false);
reset role;
insert into public.bench_requests (school_id, sub_id, days, hourly_rate, expires_at) values (pg_temp.school('rio'), pg_temp.sub('bo'), '{mon}', 25, now() + interval '7 days');
update public.bench_requests set emailed_at = now();
update public.bench_requests set status = 'declined', answered_at = now();
update public.bench_requests set answer_emailed_at = now();
select is(pg_temp.lines(), array[
  'Bo Lastname (sub) is taking a break', 'Bo Lastname (sub) is back from a break', 'Kim School (school) paused Ann Lastname', 'Kim School (school) can ask Ann Lastname again',
  'Bo Lastname (sub) asked to join Rio School', 'Rio School (school) <sent email> A sub wants to join your bench', 'Rio School (school) said no to Bo Lastname', 'Bo Lastname (sub) <sent email> An answer to your request'
], 'breaks, pauses and asking to join');

-- A day --------------------------------------------------------------------------------------------

select pg_temp.clear();
select pg_temp.at('2027-03-01 09:00');
delete from public.alerts;
set local role authenticated;
select pg_temp.sign_in('kim');
select public.ask_bench('00000000-0000-4000-8000-000000000001', pg_temp.teachers(), array['2027-03-02'::date], 'day');
select is(pg_temp.lines(), array['Kim School (school) needs a sub for Tue, Mar 2', 'Ann Lastname (sub) <waiting> Can you cover tomorrow?'], 'a day opens, and the alert waits');
select pg_temp.sign_in('ann');
select public.answer_ask(pg_temp.asked(), true);
select is(pg_temp.did(), array['Kim School (school) needs a sub for Tue, Mar 2', 'Ann Lastname (sub) said yes to Kim School for Tue, Mar 2'], 'a yes is one line');
reset role;
select is((select l.other_name from private.activity_lines l where l.words = 'Can you cover tomorrow?'), 'Kim School', 'an alert knows who it is about');
select is((select l.other_name from private.activity_lines l where l.kind = 'covered'), 'Ann Lastname', 'both ways');

-- How they went
select pg_temp.clear();
insert into public.alerts (user_id, kind, title, body, href, urgent, expires_at) values
  (pg_temp.person('ann'), 'ask', 'By push', 'Secret, $175', '/days', true, private.clock() + interval '1 hour'),
  (pg_temp.person('ann'), 'ask', 'By email', 'Secret', '/days', true, private.clock() + interval '1 hour'),
  (pg_temp.person('ann'), 'ask', 'Too late', 'Secret', '/days', true, private.clock() - interval '1 minute'),
  (pg_temp.person('ann'), 'ask', 'Gave up', 'Secret', '/days', true, private.clock() + interval '1 hour'),
  (pg_temp.person('ann'), 'ask', 'On its way', 'Secret', '/days', true, private.clock() - interval '1 second'),
  (pg_temp.person('ann'), 'ask', 'Still waits', 'Secret', '/days', true, private.clock() + interval '1 hour');
update public.alerts set tries = 5, taken_at = private.clock() - interval '10 minutes' where title = 'Gave up';
update public.alerts set tries = 1, taken_at = private.clock() where title = 'On its way';
select public.alerts_sent(array(select id from public.alerts where title = 'By push'), '[{"id": "ticket-1", "token": "ExponentPushToken[a]"}]');
select public.alerts_sent(array(select id from public.alerts where title = 'By email'), '[]');
select ok((select sent_at is not null from public.alerts where title = 'By push'), 'alerts are still marked as sent');
select is((select token from private.push_tickets where id = 'ticket-1'), 'ExponentPushToken[a]', 'and the tickets are still kept');
select private.post_activity();
select is(pg_temp.lines(), array[
  'Ann Lastname (sub) <sent push> By push', 'Ann Lastname (sub) <sent email> By email', 'Ann Lastname (sub) <failed> Too late',
  'Ann Lastname (sub) <failed> Gave up', 'Ann Lastname (sub) <waiting> On its way', 'Ann Lastname (sub) <waiting> Still waits'
], 'push, email, never went out, and still waiting. This works without a webhook');
delete from public.alerts;

-- Working it
select pg_temp.clear();
set local role authenticated;
select pg_temp.sign_in('ann');
select public.say_sure(pg_temp.d());
select pg_temp.at('2027-03-02 07:40');
select public.say_on_way(pg_temp.d(), 'almost');
select public.say_on_way(pg_temp.d(), 'late_10');
select pg_temp.at('2027-03-02 08:05');
select public.clock_in(pg_temp.d(), pg_temp.t('2027-03-02 08:05'));
select pg_temp.at('2027-03-02 15:00');
select public.clock_out(pg_temp.d(), pg_temp.t('2027-03-02 15:00'), null, 'happened', 'Secret: Leo fell');
select pg_temp.sign_in('kim');
select public.set_hours(pg_temp.d(), true, pg_temp.t('2027-03-02 08:30'), pg_temp.t('2027-03-02 15:00'), 'Secret words');
select pg_temp.sign_in('ann');
select public.answer_hours(pg_temp.d(), false, 'Secret words');
select pg_temp.sign_in('kim');
select public.settle_hours(pg_temp.d(), true);
select public.rate_sub(pg_temp.d(), 1, false);
select pg_temp.sign_in('ann');
select public.rate_school(pg_temp.d(), '{"plan":"yes","friendly":"somewhat","safe":"yes","described":"no"}', true);
select is(pg_temp.did(), array[
  'Ann Lastname (sub) is sure about Tue, Mar 2 at Kim School', 'Ann Lastname (sub) is almost at Kim School', 'Ann Lastname (sub) is running late for Kim School',
  'Ann Lastname (sub) clocked in at Kim School', 'Ann Lastname (sub) clocked out at Kim School', 'Ann Lastname (sub) left Kim School a note about something that happened',
  'Kim School (school) changed the hours of Ann Lastname for Tue, Mar 2', 'Ann Lastname (sub) sees the hours at Kim School differently for Tue, Mar 2', 'Kim School (school) and Ann Lastname have their hours for Tue, Mar 2',
  'Kim School (school) reviewed Ann Lastname', 'Ann Lastname (sub) reviewed Kim School'
], 'a whole day. Never the note, the words or the stars');

-- Pay
select pg_temp.clear();
select pg_temp.sign_in('kim');
select public.mark_paid('00000000-0000-4000-8000-000000000011', array[pg_temp.pay_id()], 'cash', '2027-03-02', pg_temp.owed());
select public.undo_paid('00000000-0000-4000-8000-000000000011');
select public.mark_paid('00000000-0000-4000-8000-000000000012', array[pg_temp.pay_id()], 'cash', '2027-03-02', pg_temp.owed());
select pg_temp.sign_in('ann');
select public.tell_pay_problem(pg_temp.pay_id(), 'not_paid', 'Secret words');
select public.pay_is_fixed(pg_temp.problem());
select is(pg_temp.did(), array[
  'Kim School (school) marked Tue, Mar 2 as paid for Ann Lastname', 'Kim School (school) took back that Tue, Mar 2 was paid for Ann Lastname', 'Kim School (school) marked Tue, Mar 2 as paid for Ann Lastname',
  'Ann Lastname (sub) has a question about pay from Kim School for Tue, Mar 2', 'Ann Lastname (sub) got paid by Kim School for Tue, Mar 2', 'Ann Lastname (sub) has a settled pay question with Kim School for Tue, Mar 2'
], 'pay, never an amount');

-- Days that go wrong
select pg_temp.clear();
select pg_temp.sign_in('kim');
select public.ask_bench('00000000-0000-4000-8000-000000000003', pg_temp.teachers(), array['2027-03-04'::date], 'day');
select pg_temp.sign_in('ann');
select public.answer_ask(pg_temp.asked(), true);
select public.back_out(pg_temp.e(), 'sick');
reset role;
select private.tend_cover(c.id) from public.covers c;
set local role authenticated;
select pg_temp.sign_in('kim');
select public.cancel_day(pg_temp.e());
select is(pg_temp.did(), array[
  'Kim School (school) needs a sub for Thu, Mar 4', 'Ann Lastname (sub) said yes to Kim School for Thu, Mar 4', 'Ann Lastname (sub) can not come to Kim School on Thu, Mar 4',
  'Kim School (school) has no one for Thu, Mar 4', 'Kim School (school) needs no sub any more for Thu, Mar 4'
], 'a sub drops out and nobody is left. Never why');

-- Nothing private, and nothing gets in the way -------------------------------------------------------

reset role;
select is((select count(*)::int from private.activity where concat_ws(' ', words, guest) ~* 'secret|@|\$|\+1|sick'), 0, 'nothing private in these lines');
alter table private.activity add constraint broken check (kind <> 'pause') not valid;
set local role authenticated;
select pg_temp.sign_in('ann');
select lives_ok($$select public.pause_me(true)$$, 'a line that can not be saved never stops a person');
select ok((select paused_at is not null from public.subs), 'and what they did is saved');
reset role;
alter table private.activity add constraint broken_too check (what <> 'got') not valid;
select lives_ok($$select private.alert(pg_temp.person('ann'), 'ask', 'Hello', 'There', '/days', false, private.clock() + interval '1 day')$$, 'or an alert');
select is((select count(*)::int from public.alerts where title = 'Hello'), 1, 'which still goes out');
alter table private.activity drop constraint broken, drop constraint broken_too;

-- Who can read it --------------------------------------------------------------------------------------

select pg_temp.clear();
delete from public.alerts;
insert into private.activity (at, what, kind, side, person, other, words, state, how) values
  (private.clock() - interval '3 hours', 'did', 'yes', 'sub', pg_temp.person('ann'), pg_temp.person('kim'), 'said yes to {other}', null, null),
  (private.clock() - interval '2 hours', 'got', 'ask', 'sub', pg_temp.person('ann'), pg_temp.person('kim'), 'Can you cover?', 'failed', null),
  (private.clock() - interval '1 hour', 'got', 'nobody', 'school', pg_temp.person('rio'), null, 'No one', 'sent', 'push'),
  (private.clock(), 'did', 'problem', null, null, null, 'A chat was reported', null, null);
set local role anon;
select throws_ok('select public.list_activity()', '42501', null, 'signed out: no');
set local role authenticated;
select pg_temp.sign_in('kim');
select throws_ok('select public.list_activity()', '42501', 'Only the team can do that.', 'a school: no');
select throws_ok('select * from private.activity', '42501', null, 'not the table either');
select throws_ok('select * from private.activity_lines', '42501', null, 'or the names');
select throws_ok('select private.post_activity()', '42501', null, 'or the posting');
select pg_temp.sign_in('ana');
create function pg_temp.shown(list jsonb) returns text[] language sql as $$ select array(select one ->> 'words' from jsonb_array_elements(list -> 'lines') as one); $$;
select is(pg_temp.shown(public.list_activity()), array['A chat was reported', 'No one', 'Can you cover?', 'said yes to {other}'], 'the team: all of it, newest first');
select is(public.list_activity() ->> 'total', '4', 'with how many');
select is(pg_temp.shown(public.list_activity('got')), array['No one', 'Can you cover?'], 'what they got');
select is(pg_temp.shown(public.list_activity('did')), array['A chat was reported', 'said yes to {other}'], 'what they did');
select is(pg_temp.shown(public.list_activity('failed')), array['Can you cover?'], 'what never went out');
select is(pg_temp.shown(public.list_activity('all', 'school')), array['No one'], 'only schools');
select is(pg_temp.shown(public.list_activity('all', null, 'rio sch')), array['No one'], 'by name');
select is(pg_temp.shown(public.list_activity('all', null, 'kim')), array['Can you cover?', 'said yes to {other}'], 'also the other one');
select is(pg_temp.shown(public.list_activity('all', null, '%')), '{}', 'what is typed is not a pattern');
select is(pg_temp.shown(public.list_activity('all', null, null, pg_temp.school('kim'))), array['Can you cover?', 'said yes to {other}'], 'about one school');
select is(public.list_activity('all', null, null, pg_temp.sub('ann')) ->> 'about', 'Ann Lastname', 'and says who that is');
select is(pg_temp.shown(public.list_activity('all', null, null, gen_random_uuid())), '{}', 'no such school');
select is(pg_temp.shown(public.list_activity('all', null, null, null, 2)), '{}', 'nothing on the second page');
select is(public.list_activity('failed') -> 'lines' -> 0 -> 'other' ->> 'name', 'Kim School', 'with a name to open');
select is((public.list_activity('failed') -> 'lines' -> 0 -> 'other' ->> 'page_id')::uuid, pg_temp.school('kim'), 'and its page');
reset role;

-- Telling Discord --------------------------------------------------------------------------------------

select pg_temp.clear();
delete from net.http_request_queue;
create function pg_temp.posts() returns setof jsonb language sql security definer as $$ select convert_from(body, 'UTF8')::jsonb from net.http_request_queue where url = 'http://activity.test/hook' order by id; $$;
create function pg_temp.answer(code integer) returns void language plpgsql security definer as $$
begin
  insert into net._http_response (id, status_code) select distinct request, code from private.activity where request is not null and done_at is null;
  delete from net.http_request_queue;
end; $$;
insert into private.activity (at, what, kind, side, person, words, noted_at) values (private.clock(), 'did', 'joining', 'sub', pg_temp.person('ann'), 'from before', now() - interval '1 day');
select private.note('sub', pg_temp.person('ann'), null, 'joining', 'no webhook yet');
select private.post_activity();
select is((select count(*)::int from net.http_request_queue), 0, 'without a webhook nothing is posted');
select vault.create_secret('http://activity.test/hook', 'DISCORD_ACTIVITY_BOT_WEBHOOK_URL');
select vault.create_secret('http://errors.test/hook', 'DISCORD_ERRORS_WEBHOOK_URL');
select vault.create_secret('https://team.test/', 'admin_url');
delete from private.activity where words = 'no webhook yet';
select private.post_activity();
select is((select count(*)::int from pg_temp.posts()), 0, 'nothing from before the webhook');

update public.profiles set full_name = 'Ann *Star* @everyone' where id = pg_temp.person('ann');
select private.note('sub', pg_temp.person('ann'), pg_temp.person('kim'), 'yes', 'said yes to {other}');
insert into private.activity (at, what, kind, side, person, other, words, state, how) values
  (private.clock(), 'got', 'ask', 'sub', pg_temp.person('ann'), pg_temp.person('kim'), 'Can you cover?', 'sent', 'push'),
  (private.clock(), 'got', 'nobody', 'school', pg_temp.person('kim'), null, 'No one can', 'failed', null),
  (private.clock(), 'got', 'invite', null, null, pg_temp.person('kim'), '{other} asks you', 'sent', 'email');
update private.activity set guest = 'Max' where words = '{other} asks you';
select private.note(null, null, null, 'gone', 'A sub deleted their account');
insert into public.alerts (user_id, kind, title, body, href, urgent, expires_at) values (pg_temp.person('ann'), 'ask', 'Still waits', 'Secret', '/days', true, private.clock() + interval '1 hour');
select private.post_activity();
select is((select count(*)::int from pg_temp.posts()), 1, 'a minute is one post');
select is((select p #>> '{embeds,0,description}' from pg_temp.posts() p),
  E'✅ **Ann \\*Star\\* @everyone** (sub) said yes to **Kim School**\n🔔 **Ann \\*Star\\* @everyone** (sub) got a push: Can you cover? · Kim School\n⚠️ **Kim School** (school) did not get: No one can\n✉️ **Max** got an email: Kim School asks you\n👋 A sub deleted their account\n\nhttps://team.test/activity',
  'one line each, with names that can not format it');
select matches((select p #>> '{embeds,0,title}' from pg_temp.posts() p), '^\d+:\d\d [AP]M · 5 things$', 'says when and how many');
select is((select p -> 'allowed_mentions' from pg_temp.posts() p), '{"parse": []}'::jsonb, 'and pings nobody');
select private.post_activity();
select is((select count(*)::int from pg_temp.posts()), 1, 'it waits for the answer of Discord');
select pg_temp.answer(204);
select private.post_activity();
select is((select count(*)::int from net.http_request_queue), 0, 'once Discord said yes, a quiet minute posts nothing');

-- When Discord says no
delete from public.alerts;
select pg_temp.clear();
select private.note('sub', pg_temp.person('bo'), null, 'pause', 'first');
select private.post_activity();
select pg_temp.answer(429);
select private.note('sub', pg_temp.person('bo'), null, 'pause', 'second');
select private.post_activity();
select is((select split_part(p #>> '{embeds,0,description}', E'\n\n', 1) from pg_temp.posts() p), E'⏸️ **Bo Lastname** (sub) first\n⏸️ **Bo Lastname** (sub) second', 'too many: the same line again, before the new one');
-- No answer at all
delete from net.http_request_queue;
update private.activity set requested_at = now() - interval '3 minutes';
select private.post_activity();
select is((select count(*)::int from pg_temp.posts()), 1, 'no answer for two minutes: again');
select pg_temp.answer(500); select private.post_activity();
select pg_temp.answer(500); select private.post_activity();
select pg_temp.answer(500); select private.post_activity();
select is((select array_agg(words || ' ' || tries || ' ' || (done_at is not null) order by id) from private.activity), array['first 5 true', 'second 5 false'], 'five tries each');
select is((select count(*)::int from net.http_request_queue where url = 'http://errors.test/hook' and convert_from(body, 'UTF8') like '%posting activity to Discord%'), 1, 'then the errors channel hears it');
select pg_temp.answer(204); select private.post_activity();

-- A very busy minute
select pg_temp.clear();
delete from net.http_request_queue;
select private.note('sub', pg_temp.person('bo'), null, 'pause', 'number ' || lpad(n::text, 3, '0')) from generate_series(1, 150) as n;
select private.post_activity();
select is((select count(*)::int from pg_temp.posts()), 1, 'still one post');
select ok((select char_length(p #>> '{embeds,0,description}') from pg_temp.posts() p) < 4096, 'short enough for Discord');
create temp table left_over as select min(id) as first, count(*)::int as many from private.activity where request is null;
select ok((select many between 50 and 110 from left_over), 'the rest waits');
select ok((select bool_and(request is null) from private.activity where id >= (select first from left_over)), 'in order');
select pg_temp.answer(204); select private.post_activity();
select ok((select p #>> '{embeds,0,description}' like '%' || (select words from private.activity where id = (select first from left_over)) || '%' from pg_temp.posts() p), 'for a minute later');
select pg_temp.answer(204); select private.post_activity();
delete from private.activity; delete from net.http_request_queue;
update public.profiles set full_name = repeat('*', 80) where id = pg_temp.person('bo');
select private.note('sub', pg_temp.person('bo'), pg_temp.person('ann'), 'pause', repeat('_', 160)) from generate_series(1, 25);
select private.post_activity();
select ok((select max(char_length(p #>> '{embeds,0,description}')) from pg_temp.posts() p) < 4096, 'also with very long names');

-- Leaving -----------------------------------------------------------------------------------------------

select pg_temp.clear();
select private.note('school', pg_temp.person('kim'), pg_temp.person('ann'), 'invite', 'invited {other}');
select private.note('school', pg_temp.person('kim'), null, 'day', 'kept');
-- Everything here is one transaction, and Postgres checks rows made in it more strictly.
delete from public.covers;
select public.prepare_account_deletion(pg_temp.person('ann'));
delete from auth.users where id = pg_temp.person('ann');
select is(array(select t from unnest(pg_temp.lines()) as t where t like '%Ann%'), '{}', 'nothing is left with the name');
select ok(pg_temp.lines() @> array['Kim School (school) kept', 'A sub deleted their account'], 'the rest stays, and one line says that someone left');
delete from auth.users where id = pg_temp.person('kim');
select is((select array_agg(words order by id) from private.activity where person is null and side is null), array['A sub deleted their account', 'A school deleted its account'], 'the same for a school');

-- Pay that is kept when a school is gone
update public.profiles set full_name = 'Bo Lastname' where id = pg_temp.person('bo');
select pg_temp.clear();
insert into public.day_pay (shift_id, sub_id, school_name, sub_name, zone, why, day, came_in, went_out, hourly_rate, cents, owed_at)
values (null, pg_temp.sub('bo'), 'Gone School', 'Bo Lastname', 'America/Chicago', 'worked', '2027-03-02', pg_temp.t('2027-03-02 08:00'), pg_temp.t('2027-03-02 15:00'), 25, 17500, pg_temp.t('2027-03-02 16:00'));
insert into public.day_payments (pay_id, batch, cents, said_cents, paid_on, marked_at, status, close_at) select id, gen_random_uuid(), 17500, 17500, '2027-03-02', now(), 'got', now() from public.day_pay where school_name = 'Gone School';
select is(pg_temp.lines(), array['Bo Lastname (sub) got paid for Tue, Mar 2'], 'a school that left is not named');

select pg_temp.clear();
insert into private.activity (at, what, kind, words) values (now() - interval '91 days', 'did', 'gone', 'old'), (now() - interval '89 days', 'did', 'gone', 'new');
do $$ begin execute (select command from cron.job where jobname = 'forget-old-activity'); end $$;
select is(pg_temp.lines(), array['new'], 'gone after 90 days');
select is((select schedule from cron.job where jobname = 'post-activity'), '* * * * *', 'and Discord hears it each minute');

select * from finish();
rollback;
