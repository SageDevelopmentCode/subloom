-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Sam (a...) and Lee (b...) are approved subs. Ana (c...) is on the team. Kim (d...) runs an approved school.
insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'sam@pgtap.test', 'authenticated', 'authenticated'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'lee@pgtap.test', 'authenticated', 'authenticated'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'ana@pgtap.test', 'authenticated', 'authenticated'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'kim@pgtap.test', 'authenticated', 'authenticated');
insert into public.admins (user_id) values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
insert into public.schools (owner_id, name, state, status) values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'Kim School', 'TX', 'approved');
update public.profiles set role = 'school', full_name = 'Kim Alvarez' where id::text ~ '^d{8}';
update public.profiles set role = 'sub', full_name = 'Sam Lee', phone = '+15550100177' where id::text ~ '^a{8}';
update public.profiles set role = 'sub', full_name = 'Lee Park', phone = '+15550100178' where id::text ~ '^b{8}';
insert into public.subs (user_id, zip, experience, age_groups, training, free_mornings, miles, hourly_rate, early_alerts, status, submitted_at)
select id, '78701', '{teacher}', '{6-7}', '{cpr}', '{mon}', 10, 25, false, 'approved', now()
from auth.users where id::text ~ '^(a{8}|b{8})';

create function pg_temp.sign_in(who text, aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = who || '@pgtap.test'), 'role', 'authenticated', 'aal', aal)::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
create function pg_temp.put_file(file text) returns void language sql as $$
  insert into storage.objects (bucket_id, name) values ('sub-credentials', file);
$$;
-- Whatever is already here would be counted too. It all comes back with the rollback.
delete from public.sub_vouch_answers;
delete from public.sub_places;
delete from public.sub_credentials;
delete from net.http_request_queue;
delete from vault.secrets where name in ('DISCORD_SIGNUPS_WEBHOOK_URL', 'DISCORD_ERRORS_WEBHOOK_URL', 'admin_url');
select vault.create_secret('http://signups.test/hook', 'DISCORD_SIGNUPS_WEBHOOK_URL');
create view pg_temp.posts as
  select convert_from(body, 'UTF8')::jsonb -> 'embeds' -> 0 as embed from net.http_request_queue;
create temp table ids as select
  (select id from public.subs where user_id::text ~ '^a{8}') as sam,
  (select id from public.subs where user_id::text ~ '^b{8}') as lee;
grant select on ids to authenticated, anon, service_role;

-- Contact details
select results_eq(
  $$select private.has_contact(w) from unnest(array[
    'I love read-alouds.', 'Ages 3-5, 6-7, 8-10 and 11-14', 'I taught from 2019-2024', 'Call 512 555 0142 x', '(512) 555-0142',
    'sam@mail.test', 'find me @samlee', 'samlee.com', 'www.sam', 'https://x', 'Calm. Kind. Commuter.'
  ]) with ordinality as t(w, n) order by n$$,
  $$values (false), (false), (false), (true), (true), (true), (true), (true), (true), (true), (false)$$,
  'finds ways to get in touch and leaves normal words alone');

-- What an approved sub can change
select pg_temp.sign_in('sam');
select lives_ok($$update public.subs set free_mornings = '{tue}', free_afternoons = '{fri}', miles = 20, hourly_rate = 30, early_alerts = true$$, 'an approved sub can change their week and rate');
select lives_ok($$update public.subs set great_at = '{reading,art}', hello = 'I love read-alouds.'$$, 'and say what they are great at');
select is((select status from public.subs), 'approved', 'and stays approved');
select throws_ok($$update public.subs set zip = '78702'$$, 'P0001', 'Your answers are locked while we check them.', 'but not their ZIP code');
select throws_ok($$update public.subs set status = 'draft'$$, 'P0001', null, 'or their status');
select throws_ok($$update public.subs set id_by_video = true$$, 'P0001', null, 'or how their ID was checked');
select throws_ok($$update public.subs set hourly_rate = 31, zip = '78702'$$, 'P0001', null, 'not even next to something they can');
select throws_ok($$update public.profiles set full_name = 'Someone Else'$$, 'P0001', null, 'or their name');
select throws_ok($$update public.subs set free_mornings = '{}', free_afternoons = '{}'$$, 'P0001', 'Schools need this answer.', 'and can never be free at no time');
select throws_ok($$update public.subs set training = '{}'$$, 'P0001', 'Schools need this answer.', 'or leave an answer empty');
select throws_ok($$update public.subs set hello = 'Email sam@mail.test'$$, '23514', null, 'no contact details in the hello');
select throws_ok($$update public.subs set hello = repeat('a', 141)$$, '23514', null, 'and not too long');
select throws_ok($$update public.subs set great_at = '{juggling}'$$, '23514', null, 'only strengths we offer');

-- Jobs
select lives_ok($$insert into public.sub_places (sub_id, kind, title, place_name, years, age_groups) select sam, 'classroom', '2nd grade teacher', 'Oak School', '8_plus', '{6-7}' from ids$$, 'a sub can add a job');
select throws_ok($$insert into public.sub_places (sub_id, kind, title, place_name, years, age_groups) select lee, 'camp', 'Leader', 'Camp', '1_3', '{6-7}' from ids$$, '42501', null, 'but not for someone else');
select throws_ok($$insert into public.sub_places (sub_id, kind, title, place_name, years, age_groups) select sam, 'camp', 'Leader', 'Camp', '1_3', '{}' from ids$$, '23514', null, 'a job needs ages');
select throws_ok($$insert into public.sub_places (sub_id, kind, title, place_name, years, age_groups) select sam, 'camp', 'www.sam', 'Camp', '1_3', '{6-7}' from ids$$, '23514', null, 'and no contact details in the title');
insert into public.sub_places (sub_id, kind, title, place_name, years, age_groups) select sam, 'camp', 'Leader ' || n, 'Camp', '1_3', '{6-7}' from ids, generate_series(2, 10) n;
select throws_ok($$insert into public.sub_places (sub_id, kind, title, place_name, years, age_groups) select sam, 'camp', 'One more', 'Camp', '1_3', '{6-7}' from ids$$, 'P0001', 'Ten jobs is the most.', 'ten is the most');
delete from public.sub_places where title like 'Leader %';

-- Credentials
select lives_ok($$insert into public.sub_credentials (sub_id, kind, title) select sam, 'degree', 'Education' from ids$$, 'a credential can be added with nothing to look up');
select is((select status from public.sub_credentials), 'added', 'and is only added');
reset role;
select is_empty('select * from pg_temp.posts', 'which nobody has to check');
select pg_temp.sign_in('sam');
select throws_ok($$insert into public.sub_credentials (sub_id, kind) select sam, 'other' from ids$$, '23514', null, 'something else needs a name');
select throws_ok($$insert into public.sub_credentials (sub_id, kind, status) select sam, 'cpr', 'checked' from ids$$, '42501', null, 'a sub cannot check their own');
select throws_ok($$insert into public.sub_credentials (sub_id, kind, path) select sam, 'cpr', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/none.jpg' from ids$$, 'P0001', 'That photo did not arrive.', 'the photo has to be there');
select throws_ok($$select pg_temp.put_file('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/x.jpg')$$, '42501', null, 'in their own folder');
select pg_temp.put_file('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cpr.jpg');
insert into public.sub_credentials (sub_id, kind, number, good_until, path) select sam, 'cpr', 'A-1', '2099-11-30', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cpr.jpg' from ids;
select is((select status from public.sub_credentials where kind = 'cpr'), 'waiting', 'with a photo it waits for the team');
select throws_ok($$update public.sub_credentials set status = 'checked'$$, '42501', null, 'and cannot be changed');
select throws_ok($$select public.review_credential(id, 'checked') from public.sub_credentials$$, '42501', null, 'or answered by the sub');
reset role;
select is((select embed ->> 'title' from pg_temp.posts), 'New credential to check', 'the team hears about it');
select ok((select embed::text !~ 'A-1' from pg_temp.posts), 'without the number');
delete from net.http_request_queue;

-- Who can look
select pg_temp.sign_in('lee');
select is_empty('select * from public.sub_places', 'another sub sees no jobs');
select is_empty('select * from public.sub_credentials', 'or credentials');
select is_empty($$select * from storage.objects where bucket_id = 'sub-credentials'$$, 'or photos of them');
select is_empty('delete from public.sub_credentials returning id', 'and removes none');
reset role;
select pg_temp.sign_in('kim', 'aal2');
select is_empty('select * from public.sub_places', 'a school sees no jobs');
select is_empty('select * from public.sub_credentials', 'or credentials');
select is_empty('select * from public.sub_vouches', 'or vouches');
select is_empty('select hello from public.subs', 'or anything else');
reset role;
select pg_temp.sign_in('ana');
select is_empty('select * from public.sub_credentials', 'without the authenticator: no credentials');
select throws_ok($$select public.review_credential(gen_random_uuid(), 'checked')$$, '42501', null, 'without the authenticator: no checking');
reset role;
set local role anon;
select throws_ok('select * from public.sub_places', '42501', null, 'signed out: no jobs');
select throws_ok('select * from public.sub_vouches', '42501', null, 'signed out: no vouches');
select throws_ok('select * from public.sub_vouch_answers', '42501', null, 'signed out: no answers');
select throws_ok('select * from private.vouch_links', '42501', null, 'signed out: no links');
select throws_ok($$select public.prepare_vouch(gen_random_uuid(), gen_random_uuid(), 'x')$$, '42501', null, 'signed out: cannot send an email');
reset role;

-- Checking
select pg_temp.sign_in('ana', 'aal2');
select is((select count(*)::int from public.sub_credentials where sub_id = (select sam from ids)), 2, 'an admin sees credentials');
select is((select count(*)::int from storage.objects where bucket_id = 'sub-credentials' and name ~ '^a{8}'), 1, 'and their photos');
select throws_ok($$select public.review_credential(id, 'checked') from public.sub_credentials where kind = 'degree'$$, 'P0001', null, 'there is nothing to check without a photo or number');
select throws_ok($$select public.review_credential(id, 'not_confirmed') from public.sub_credentials where kind = 'cpr'$$, '23514', null, 'a no needs a reason');
select throws_ok($$select public.review_credential(id, 'maybe') from public.sub_credentials where kind = 'cpr'$$, '22023', null, 'only two answers');
select lives_ok($$select public.review_credential(id, 'checked') from public.sub_credentials where kind = 'cpr'$$, 'an admin can check one');
reset role;
select results_eq(
  $$select status, (delete_after - now())::text, reviewed_at is not null from public.sub_credentials where kind = 'cpr'$$,
  $$values ('checked', '30 days', true)$$, 'and its photo goes in 30 days');
select pg_temp.sign_in('sam');
select is((select status from public.sub_credentials where kind = 'cpr'), 'checked', 'the sub sees the answer');

-- Asking someone to vouch
select throws_ok($$select public.prepare_vouch('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', id, 'x', 'Dana', 'dana@pgtap.test') from public.sub_places$$, '42501', null, 'the app cannot make its own links');
select throws_ok($$insert into public.sub_vouches (place_id, name, vouched_at) select id, 'Dana', now() from public.sub_places$$, '42501', null, 'a sub cannot vouch for themselves');
reset role;
create temp table job as select id from public.sub_places where title = '2nd grade teacher';
grant select on job to authenticated, anon, service_role;
create function pg_temp.hash(token text) returns text language sql as $$ select encode(sha256(convert_to(token, 'UTF8')), 'hex') $$;
create function pg_temp.ask(token text, email text default 'dana@pgtap.test', remind boolean default false, who text default 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')
returns text language sql as $$
  select to_email from public.prepare_vouch(who::uuid, (select id from job), pg_temp.hash(token), 'Dana', email, remind);
$$;
set local role service_role;
select throws_ok($$select pg_temp.ask('t0', who => 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')$$, 'P0001', 'There is no such job.', 'only for their own job');
select throws_ok($$select pg_temp.ask('t0', 'SAM@pgtap.test')$$, 'P0001', 'A reference has to be someone else.', 'and never themselves');
select throws_ok($$select pg_temp.ask('t0', 'not an email')$$, '23514', null, 'it has to be an email');
select is(pg_temp.ask('t1', ' Dana@pgtap.test '), 'dana@pgtap.test', 'asks someone');
select is(pg_temp.ask('t2'), 'dana@pgtap.test', 'and can try again while the email has not gone out');
select public.vouch_sent(id) from public.sub_vouches;
select throws_ok($$select pg_temp.ask('t3', 'other@pgtap.test')$$, 'P0001', 'Someone was already asked.', 'but not once it has');
select throws_ok($$select pg_temp.ask('t3', remind => true)$$, 'P0001', 'It is too early for a reminder.', 'a reminder waits');
update public.sub_vouches set sent_at = now() - interval '4 days';
select is(pg_temp.ask('t3', remind => true), 'dana@pgtap.test', 'three days');
select public.vouch_sent(id) from public.sub_vouches;
select throws_ok($$select pg_temp.ask('t4', remind => true)$$, 'P0001', null, 'and there is only one');
reset role;
select is((select count(*)::int from private.vouch_links where token_hash in ('t1', 't2', 't3')), 0, 'links are never kept as they are');

-- The page
set local role anon;
select is(public.vouch_page('nope') ->> 'state', 'gone', 'a made-up link opens nothing');
select is(public.vouch_page('t2'), '{"state": "open", "sub": "Sam Lee", "name": "Dana", "title": "2nd grade teacher", "place": "Oak School"}', 'the first link shows who it is about');
select is(public.vouch_page('t2') ->> 'state', 'open', 'looking does not use it up');
select is(public.vouch_page('t3') ->> 'state', 'open', 'the reminder works too');
select throws_ok($$select public.answer_vouch('t2', answers => '{"on_time": "yes"}')$$, 'P0001', 'An answer is missing.', 'every question counts');
select throws_ok($$select public.answer_vouch('t2', answers => '{"on_time": "great", "prepared": "yes", "good_with_kids": "yes", "calm": "yes", "trusted": "yes"}')$$, '23514', null, 'only the answers we offer');
select is(public.answer_vouch('t2', answers => '{"on_time": "somewhat", "prepared": "yes", "good_with_kids": "yes", "calm": "yes", "trusted": "yes"}', note => 'Lovely'), 'thanks', 'Dana can answer');
select is(public.answer_vouch('t3', concern => true), 'answered', 'only once, whichever link they use');
select is(public.vouch_page('t3') ->> 'state', 'answered', 'and the page says so');
reset role;
select is_empty('select * from pg_temp.posts', 'good news needs no post');
select pg_temp.sign_in('sam');
select ok((select vouched_at is not null from public.sub_vouches), 'the sub sees that Dana vouched');
select is_empty('select * from public.sub_vouch_answers', 'but not what they said');
update public.sub_places set age_groups = '{6-7,8-10}' where title = '2nd grade teacher';
select is((select count(*)::int from public.sub_vouches), 1, 'changing the ages keeps it');
update public.sub_places set years = '1_3' where title = '2nd grade teacher';
select is_empty('select * from public.sub_vouches', 'changing the job itself does not');
reset role;

-- A doubt and a concern
set local role service_role;
select pg_temp.ask('t5', 'pat@pgtap.test');
select public.vouch_sent(id) from public.sub_vouches;
reset role;
set local role anon;
select is(public.answer_vouch('t5', concern => true, note => 'Please call', phone => '512 555 0142'), 'thanks', 'a concern needs no other answers');
reset role;
select is((select embed ->> 'title' from pg_temp.posts), 'Safety concern about a sub. Call them back.', 'the team hears right away');
select ok((select embed::text !~ 'Please call|512|pat@|Dana' from pg_temp.posts), 'without what was said, or by whom');
delete from net.http_request_queue;
select pg_temp.sign_in('sam');
select results_eq('select sent_at is not null, vouched_at is null from public.sub_vouches', $$values (true, true)$$, 'the sub only sees that they were asked');
reset role;
update public.sub_vouches set sent_at = now() - interval '4 days';
set local role service_role;
select is(pg_temp.ask('t6', remind => true), null, 'a reminder to someone who answered sends nothing');
reset role;
select ok((select reminded_at is not null from public.sub_vouches), 'and looks the same to the sub');
select pg_temp.sign_in('sam');
delete from public.sub_places;
reset role;
select pg_temp.sign_in('ana', 'aal2');
select results_eq(
  $$select person_email, note, handled_at is null from public.sub_vouch_answers where outcome = 'concern' and sub_id = (select sam from ids)$$,
  $$values ('pat@pgtap.test', 'Please call', true)$$, 'deleting the job does not delete the concern');
select lives_ok($$select public.settle_vouch(id) from public.sub_vouch_answers where outcome = 'concern'$$, 'an admin can mark it as handled');
select is((select count(*)::int from public.sub_vouch_answers where handled_at is null and outcome = 'concern' and sub_id = (select sam from ids)), 0, 'and it is');
reset role;

-- Limits and time
truncate job;
insert into public.sub_places (sub_id, kind, title, place_name, years, age_groups) select sam, 'camp', 'Leader', 'Camp', '1_3', '{6-7}' from ids;
insert into job select id from public.sub_places where title = 'Leader';
set local role service_role;
select pg_temp.ask('t7', 'jo@pgtap.test');
select pg_temp.ask('t8', 'jo@pgtap.test');
select pg_temp.ask('t9', 'jo@pgtap.test');
select pg_temp.ask('t10', 'jo@pgtap.test');
select throws_ok($$select pg_temp.ask('t11', 'jo@pgtap.test')$$, 'P0001', 'That is a lot of emails.', 'one person is not emailed for ever');
select pg_temp.ask('t12', 'al@pgtap.test');
select pg_temp.ask('t13', 'bo@pgtap.test');
select throws_ok($$select pg_temp.ask('t14', 'cy@pgtap.test')$$, 'P0001', 'That is a lot of emails.', 'and a sub can send ten a day');
reset role;
update private.vouch_links set expires_at = now() - interval '1 minute' where token_hash = pg_temp.hash('t13');
set local role anon;
select is(public.vouch_page('t13') ->> 'state', 'gone', 'a link stops working');
select is(public.answer_vouch('t13', knows => false), 'gone', 'for answering too');
select is(public.answer_vouch('t12', knows => false), 'thanks', 'someone can say they do not know the sub');
reset role;
select is((select embed ->> 'title' from pg_temp.posts), 'Someone could not vouch for a sub', 'which the team hears');

-- Taken off
select pg_temp.sign_in('sam');
select pg_temp.put_file('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/aid.jpg');
insert into public.sub_credentials (sub_id, kind, path) select sam, 'first_aid', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/aid.jpg' from ids;
reset role;
select pg_temp.sign_in('ana', 'aal2');
select public.review_sub(sam, (select submitted_at from public.subs where id = sam), 'declined', 'Taken off') from ids;
reset role;
select is((select array_agg(distinct (delete_after - now())::text) from public.sub_credentials where path is not null), array['7 days'], 'their photos go sooner');
select pg_temp.sign_in('sam');
select throws_ok($$update public.subs set hourly_rate = 40$$, 'P0001', null, 'someone taken off cannot change their rate');
select is_empty($$update public.sub_places set title = 'X' returning id$$, 'or their jobs');
select throws_ok($$insert into public.sub_credentials (sub_id, kind) select sam, 'cpr' from ids$$, '42501', null, 'or add a credential');
select throws_ok($$select pg_temp.put_file('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/y.jpg')$$, '42501', null, 'or a photo');
reset role;
update public.subs set status = 'approved' where id = (select sam from ids);
select results_eq(
  $$select kind, delete_after is null from public.sub_credentials where path is not null order by kind$$,
  $$values ('cpr', false), ('first_aid', true)$$, 'back again, the one still waiting is kept');

-- Deleting on time
update public.sub_credentials set delete_after = now() - interval '1 minute' where kind = 'cpr';
select results_eq(
  $$select bucket, forget from public.documents_to_purge() where path ~ '^a{8}'$$,
  $$values ('sub-credentials', false)$$, 'only the photo that is due is listed');
select pg_temp.put_file('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/lost.jpg');
update storage.objects set created_at = now() - interval '2 days' where name ~ 'b{12}/lost';
select is((select count(*)::int from public.documents_to_purge() where path ~ 'b{12}/lost'), 1, 'and a photo nothing points to');
delete from public.sub_credentials where kind = 'first_aid';

select lives_ok($$select public.report_error('web', 'sending an answer', 'broken')$$, 'the vouching page can report errors');

-- A broken alert never stops anyone
create or replace function private.post_to_discord(secret_name text, payload jsonb) returns void language plpgsql as $$ begin raise exception 'down'; end; $$;
select pg_temp.sign_in('lee');
select lives_ok($$insert into public.sub_credentials (sub_id, kind, number) select lee, 'certificate', '123' from ids$$, 'a credential is saved even when the alert fails');
reset role;

select * from finish();
rollback;
