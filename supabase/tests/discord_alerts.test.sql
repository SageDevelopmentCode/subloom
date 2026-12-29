-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(45);

-- Kim (a...) owns a school. Lee (b...) has only an account.
insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'kim@pgtap.test', 'authenticated', 'authenticated'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'lee@pgtap.test', 'authenticated', 'authenticated');
update public.profiles set full_name = 'Kim Alvarez', phone = '+15550100142', terms_accepted_at = now() where id::text ~ '^a{8}';
insert into public.schools (
  id, owner_id, name, street, city, state, zip, kid_count, age_min, age_max, teaching_styles,
  proof_by_video, owner_role, id_by_video, accreditation, hiring_terms_accepted_at
) values (
  '11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '@everyone [win](http://bad.test)',
  '1 Main St', 'Austin', 'TX', '78701', '1-10', 5, 10, '{nature}', true, 'owner', true, 'no', now()
);

create function pg_temp.sign_in(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
create function pg_temp.sign_out() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'anon', true);
end;
$$;

-- Start clean. All of this is undone at the end.
delete from net.http_request_queue;
delete from private.app_errors;
delete from vault.secrets where name in ('DISCORD_SIGNUPS_WEBHOOK_URL', 'DISCORD_ERRORS_WEBHOOK_URL', 'admin_url', 'send_alerts_url');

-- What is waiting to go to Discord, oldest first.
create view pg_temp.posts as
  select id, url, convert_from(body, 'UTF8')::jsonb as body, convert_from(body, 'UTF8')::jsonb -> 'embeds' -> 0 as embed
  from net.http_request_queue;
create function pg_temp.field(embed jsonb, wanted text) returns text language sql as $$
  select one ->> 'value' from jsonb_array_elements(embed -> 'fields') one where one ->> 'name' = wanted;
$$;

-- No webhook URL yet
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
update public.schools set status = 'in_review';
select is((select status from public.schools), 'in_review', 'a school is sent without a webhook URL');
select lives_ok($$select public.report_error('mobile', 'saving', 'Broke')$$, 'an error is reported without a webhook URL');
update public.schools set status = 'draft';
reset role;
select is_empty('select * from pg_temp.posts', 'and nothing is posted');
select is((select count(*)::int from private.app_errors), 1, 'but the error is in the log');
delete from private.app_errors;

select vault.create_secret('http://signups.test/hook', 'DISCORD_SIGNUPS_WEBHOOK_URL');
select vault.create_secret('http://errors.test/hook', 'DISCORD_ERRORS_WEBHOOK_URL');

-- A new school
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
update public.schools set name = name;
update public.schools set status = 'in_review';
reset role;
select is((select count(*)::int from pg_temp.posts), 1, 'sending a school posts once, and saving a draft posts nothing');
select is((select url from pg_temp.posts), 'http://signups.test/hook', 'to the sign-ups channel');
select is((select embed ->> 'title' from pg_temp.posts), 'New school to review', 'as a new school');
select is((select embed ->> 'description' from pg_temp.posts), 'http://localhost:3000/schools/11111111-1111-4111-8111-111111111111', 'with a link to review it');
select is((select pg_temp.field(embed, 'Owner') from pg_temp.posts), 'Kim Alvarez', 'with the owner');
select is((select pg_temp.field(embed, 'Email') from pg_temp.posts), 'kim@pgtap.test', 'with their email');
select is((select pg_temp.field(embed, 'Phone') from pg_temp.posts), '+15550100142', 'with their phone');
select is((select pg_temp.field(embed, 'Where') from pg_temp.posts), 'Austin, TX', 'with the city and state');
select is((select pg_temp.field(embed, 'Video call') from pg_temp.posts), 'Yes, for the school and their ID', 'with the video call they asked for');
select is((select pg_temp.field(embed, 'School') from pg_temp.posts), '@everyone \[win\]\(http://bad.test\)', 'a name cannot hide a link');
select is((select body -> 'allowed_mentions' from pg_temp.posts), '{"parse": []}'::jsonb, 'and cannot ping anyone');
delete from net.http_request_queue;

-- Taken back, answered, sent again
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
update public.schools set status = 'draft';
reset role;
select is_empty('select * from pg_temp.posts', 'taking a school back posts nothing');
insert into public.school_reviews (school_id, decision, message) values ('11111111-1111-4111-8111-111111111111', 'needs_more', 'More please');
update public.schools set status = 'needs_more';
select is_empty('select * from pg_temp.posts', 'the team''s own answer posts nothing');
select vault.create_secret('https://team.test/', 'admin_url');
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
update public.schools set status = 'in_review';
reset role;
select is((select embed ->> 'title' from pg_temp.posts), 'School sent again', 'a school that was answered before says so');
select is((select embed ->> 'description' from pg_temp.posts), 'https://team.test/schools/11111111-1111-4111-8111-111111111111', 'the link follows admin_url');
delete from net.http_request_queue;

-- Another state
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
update public.schools set status = 'draft';
update public.schools set state = 'OK';
update public.schools set status = 'in_review';
reset role;
select is((select embed ->> 'title' from pg_temp.posts), 'New school on the waitlist', 'another state is announced as waitlist');
select ok((select embed ->> 'description' from pg_temp.posts) like 'Nothing to review%', 'with nothing to review');
delete from net.http_request_queue;

-- An error for someone signed in
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select public.report_error('mobile', 'saving an answer', 'Broke ``` at row 12 with Bearer abc.def and eyJhbGciOi.eyJzdWIi.c2ln', 'XX000', '1.0.0', 'ios 26', 'someone@else.test', true);
reset role;
select is((select url from pg_temp.posts), 'http://errors.test/hook', 'an error goes to the errors channel');
select is((select embed ->> 'title' from pg_temp.posts), '[Test build] Error while saving an answer', 'and says what they were doing');
select is((select pg_temp.field(embed, 'Email') from pg_temp.posts), 'kim@pgtap.test', 'and who it was, from their session');
select is((select pg_temp.field(embed, 'Phone') from pg_temp.posts), '+15550100142', 'and how to call them');
select ok((select body::text from pg_temp.posts) !~ 'someone@else', 'a typed email is ignored when signed in');
select ok((select body::text from pg_temp.posts) !~ 'abc\.def|eyJ', 'sign-in tokens never reach Discord');
select ok((select message from private.app_errors) !~ 'abc\.def|eyJ', 'or the log');
select is((select count(*)::int from regexp_matches((select embed ->> 'description' from pg_temp.posts), '```', 'g')), 2, 'a message cannot break out of its box');

-- The same one again
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select public.report_error('mobile', 'saving an answer', 'Broke ``` at row 99 with Bearer abc.def and eyJhbGciOi.eyJzdWIi.c2ln', 'XX000');
select public.report_error('mobile', 'saving an answer', 'Broke ``` at row 7 with Bearer abc.def and eyJhbGciOi.eyJzdWIi.c2ln', 'XX000');
reset role;
select is((select count(*)::int from pg_temp.posts), 1, 'a repeat is not posted right away');
select is((select seen_count from private.app_errors), 3, 'but it is counted');
update private.app_errors set posted_at = now() - interval '16 minutes';
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select public.report_error('mobile', 'saving an answer', 'Broke ``` at row 8 with Bearer abc.def and eyJhbGciOi.eyJzdWIi.c2ln', 'XX000');
reset role;
select ok((select embed ->> 'description' from pg_temp.posts order by id desc limit 1) like '%Happened 3 times%', 'the next alert says how many were missed');

-- The same error for someone else
select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select public.report_error('mobile', 'saving an answer', 'Broke ``` at row 8 with Bearer abc.def and eyJhbGciOi.eyJzdWIi.c2ln', 'XX000');
select throws_ok('select * from private.app_errors', '42501', null, 'signed in: cannot read the log');
select throws_ok('select * from vault.decrypted_secrets', '42501', null, 'signed in: cannot read the webhook URLs');
select throws_ok($$select private.post_to_discord('DISCORD_ERRORS_WEBHOOK_URL', '{}')$$, '42501', null, 'signed in: cannot post anything they like');
reset role;
select is((select pg_temp.field(embed, 'Email') from pg_temp.posts order by id desc limit 1), 'lee@pgtap.test', 'another person gets their own alert');

-- Signed out
select pg_temp.sign_out();
select public.report_error('mobile', 'sending a sign-in code', 'No email', typed_email => 'New@Person.test');
select throws_ok('select * from private.app_errors', '42501', null, 'signed out: cannot read the log');
select throws_ok('select * from vault.decrypted_secrets', '42501', null, 'signed out: cannot read the webhook URLs');
select throws_ok($$select private.post_to_discord('DISCORD_ERRORS_WEBHOOK_URL', '{}')$$, '42501', null, 'signed out: cannot post anything they like');
select throws_ok($$select private.first_missing_step(null)$$, '42501', null, 'signed out: cannot call other private functions');
reset role;
select is((select pg_temp.field(embed, 'Email (typed, not confirmed)') from pg_temp.posts order by id desc limit 1), 'new@person.test', 'signed out: shows the email they typed');
select ok((select log::text from private.app_errors log where place = 'sending a sign-in code') !~ 'person\.test', 'and does not keep it');

-- A flood
delete from net.http_request_queue;
delete from private.app_errors;
select pg_temp.sign_out();
select count(public.report_error('mobile', 'flood ' || chr(64 + n / 26 + 1) || chr(65 + n % 26), 'Broke')) from generate_series(1, 250) n;
reset role;
select is((select count(*)::int from pg_temp.posts), 20, 'a flood posts 20 at most');
select is((select count(*)::int from private.app_errors), 200, 'and keeps 200 at most');

-- Discord can never stop a sign-up
create or replace function private.post_to_discord(secret_name text, payload jsonb) returns void language plpgsql as $$
begin raise exception 'broken'; end; $$;
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
update public.schools set status = 'draft';
update public.schools set status = 'in_review';
select is((select status from public.schools), 'waitlist', 'a school is sent even when posting fails');
reset role;

select * from finish();
rollback;
