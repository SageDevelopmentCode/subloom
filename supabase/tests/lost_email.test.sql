-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Kim runs a school in Austin. Sam and Bo are subs. Ana is on the team. Dee has a sign-up that nobody sent.
create temp table who (name text primary key, id uuid default gen_random_uuid());
insert into who (name) values ('kim'), ('sam'), ('bo'), ('ana'), ('dee');
grant select on who to authenticated, anon, service_role;
delete from public.lost_emails;
delete from public.email_changes;
delete from private.email_notes;
delete from private.email_codes;
delete from private.phone_changes;
delete from private.known_people;
delete from private.activity;
insert into auth.users (id, email, aud, role, email_confirmed_at) select id, name || '@pgtap.test', 'authenticated', 'authenticated', now() from who;
insert into public.admins (user_id) select id from who where name = 'ana';
update public.profiles p set role = 'school', full_name = 'Kim Alvarez', phone = '+15550100101' from who w where w.id = p.id and w.name = 'kim';
update public.profiles p set role = 'sub', full_name = initcap(w.name) || ' Lastname', phone = case w.name when 'sam' then '+15550100201' when 'bo' then '+15550100202' end from who w where w.id = p.id and w.name in ('sam', 'bo', 'dee');
insert into public.schools (owner_id, name, street, city, state, zip, kid_count, age_min, age_max, teaching_styles, status, submitted_at)
select id, 'Kim School', '1 Secret Street', 'Austin', 'TX', '78702', '1-10', 4, 11, '{projects}', 'approved', now() from who where name = 'kim';
insert into public.subs (user_id, zip, state, experience, age_groups, training, free_mornings, free_afternoons, miles, hourly_rate, early_alerts, status, submitted_at)
select id, '78701', 'TX', '{teacher}', '{6-7}', '{cpr}', '{mon,tue,wed,thu,fri}', '{mon,tue,wed,thu,fri}', 20, 25, true, 'approved', now() from who where name in ('sam', 'bo');
insert into public.subs (user_id) select id from who where name = 'dee';
insert into public.matches (school_id, sub_id, days, reasons, message, hourly_rate, status, answered_at, benched_at, check_company, check_finished_on, check_ordered_at, check_saved_at, hire_list_at, hire_papers_at, hire_pay_at)
select h.id, s.id, '{mon}', '{same_day}', 'Hi there', 25, 'bench', now(), now(), 'Checkr', '2026-12-01', now(), now(), now(), now(), now() from public.schools h, public.subs s where h.name = 'Kim School' and s.user_id = (select id from who where name = 'sam');
-- The switch. Nothing leaves this transaction, so nothing is ever called.
delete from vault.secrets where name in ('lost_email_url', 'lost_email_secret');

-- The clock of the tests: Monday, March 1, 2027, and on from there.
create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as $$ select coalesce(nullif(current_setting('test.clock', true), '')::timestamptz, now()); $$;
create function pg_temp.at(moment text) returns void language sql as $$ select set_config('test.clock', (moment::timestamp at time zone 'America/Chicago')::text, true); $$;
create function pg_temp.t(moment text) returns timestamptz language sql as $$ select moment::timestamp at time zone 'America/Chicago'; $$;
create function pg_temp.sign_in(who_name text) returns void language plpgsql security definer as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', (select id from who where name = who_name), 'role', 'authenticated', 'aal', case when who_name = 'ana' then 'aal2' else 'aal1' end)::text, true);
end;
$$;
create function pg_temp.person(who_name text) returns uuid language sql security definer as $$ select id from who where name = who_name; $$;
create function pg_temp.key(n integer) returns text language sql as $$ select rpad('secret-' || n, 43, 'x'); $$;
create function pg_temp.req(n integer) returns uuid language sql as $$ select lpad(n::text, 32, '0')::uuid; $$;
create function pg_temp.photos(n integer) returns void language plpgsql as $$
begin
  insert into storage.objects (bucket_id, name) values ('lost-email', public.lost_email_photo(pg_temp.req(n), pg_temp.key(n), 'id_front')), ('lost-email', public.lost_email_photo(pg_temp.req(n), pg_temp.key(n), 'selfie'));
end;
$$;
-- All of it in one go, up to our team.
create function pg_temp.ask(n integer, new_email text, old_email text, old_phone text default null) returns void language plpgsql as $$
begin
  perform public.prove_lost_email(pg_temp.req(n), pg_temp.key(n), public.start_lost_email(pg_temp.req(n), pg_temp.key(n), new_email, 'net-' || n, null));
  perform pg_temp.photos(n);
  perform public.send_lost_email(pg_temp.req(n), pg_temp.key(n), old_email, old_phone);
end;
$$;
create function pg_temp.state(n integer) returns text language sql as $$ select public.look_lost_email(pg_temp.req(n), pg_temp.key(n)) ->> 'state'; $$;
create function pg_temp.yes(n integer, who_name text, how text default 'phone') returns text language sql as $$ select private.decide_lost_email(pg_temp.req(n), pg_temp.person(who_name), 'yes', how, '{name,selfie,talked}'); $$;
-- What the function does: send the notes, then change what is due.
create function pg_temp.work() returns void language plpgsql as $$
declare
  one record;
begin
  for one in select * from public.take_email_notes() loop
    if one.kind = 'warning' then perform public.save_warning_key(one.change_id, 'warning-' || one.change_id); end if;
    perform public.email_note_sent(one.id);
  end loop;
  for one in select * from public.take_email_changes() loop
    if one.drop_person is not null then delete from auth.users where id = one.drop_person; end if;
    update auth.users set email = one.address where id = one.person;
    perform public.email_was_changed(one.id);
  end loop;
end;
$$;
create function pg_temp.warning(who_name text) returns text language sql as $$ select 'warning-' || c.id from public.email_changes c where c.person = pg_temp.person(who_name) order by c.made_at desc limit 1; $$;
create function pg_temp.session(who_name text) returns void language sql as $$ insert into auth.sessions (id, user_id, created_at, updated_at) values (gen_random_uuid(), pg_temp.person(who_name), now(), now()); $$;

select pg_temp.at('2027-03-01 09:00');

-- Closed until it is switched on ----------------------------------------------------------------------

select is(public.can_get_back(), false, 'without its address in Vault it is not offered');
select throws_ok($$select public.start_lost_email(pg_temp.req(90), pg_temp.key(90), 'a@new.test', 'n', null)$$, 'P0001', 'This is not open yet.', 'and does not start');
select vault.create_secret('http://127.0.0.1:9/nothing', 'lost_email_url');
select is(public.can_get_back(), true, 'with it, it is');

-- Who may do what -------------------------------------------------------------------------------------

set local role anon;
select throws_ok($$select public.start_lost_email(pg_temp.req(1), 'x', 'a@new.test', 'n', null)$$, '42501', null, 'a phone can not skip the function to start');
select throws_ok($$select public.look_lost_email(pg_temp.req(1), 'x')$$, '42501', null, 'or to look');
select throws_ok($$select public.take_email_changes()$$, '42501', null, 'or to change an email');
select throws_ok($$select * from public.lost_emails$$, '42501', null, 'signed out, nobody reads the requests');
select throws_ok($$select public.waiting_lost_emails()$$, '42501', null, 'or the list of our team');
reset role;
select pg_temp.sign_in('sam');
set local role authenticated;
select throws_ok($$select public.open_lost_email(pg_temp.req(1))$$, '42501', null, 'a sub can not open a request');
select throws_ok($$select public.find_accounts('kim')$$, '42501', null, 'or look for accounts');
select throws_ok($$select public.decide_lost_email(pg_temp.req(1), null, 'yes', 'phone', '{name,selfie,talked}')$$, '42501', null, 'or say yes');
select throws_ok($$select public.settle_not_me(pg_temp.req(1), 'keep')$$, '42501', null, 'or end a freeze');
select throws_ok($$select public.finish_swap(pg_temp.person('kim'), '123456', null)$$, '42501', null, 'or change the email of someone else');
select is((select count(*)::integer from public.lost_emails), 0, 'and sees no request');
select throws_ok($$select * from public.email_changes$$, '42501', null, 'or change');
reset role;

-- Codes --------------------------------------------------------------------------------------------------

create temp table kept (name text primary key, value text);
insert into kept values ('code', public.start_lost_email(pg_temp.req(1), pg_temp.key(1), '  Sam.New@New.test ', 'net-1', null));
select matches((select value from kept where name = 'code'), '^\d{6}$', 'a code has six digits');
select is((select count(*)::integer from private.email_codes where code_key like '%' || (select value from kept where name = 'code') || '%'), 0, 'and is only kept scrambled');
select throws_ok($$select public.start_lost_email(pg_temp.req(1), pg_temp.key(1), 'sam.new@new.test', 'net-1', null)$$, 'P0001', 'A code was sent a moment ago.', 'not two in a row');
select throws_ok($$select public.start_lost_email(pg_temp.req(1), pg_temp.key(2), 'thief@new.test', 'net-1', null)$$, 'P0001', 'There is no such request.', 'another phone can not take over a request');
select throws_ok($$select public.look_lost_email(pg_temp.req(1), pg_temp.key(2))$$, 'P0001', 'There is no such request.', 'or look at it');
select throws_ok($$select public.lost_email_photo(pg_temp.req(1), pg_temp.key(1), 'selfie')$$, 'P0001', 'There is no such request.', 'no photo before the new email is proven');

create function pg_temp.wrong() returns text language sql as $$ select lpad(((value::integer + 1) % 1000000)::text, 6, '0') from kept where name = 'code'; $$;
select is(public.prove_lost_email(pg_temp.req(1), pg_temp.key(1), pg_temp.wrong()) ->> 'said', 'wrong', format('guess %s is wrong', n)) from generate_series(1, 5) as n;
select is(public.prove_lost_email(pg_temp.req(1), pg_temp.key(1), (select value from kept where name = 'code')) ->> 'said', 'old', 'after five guesses even the right code is dead');

select pg_temp.at('2027-03-01 09:02');
update kept set value = public.start_lost_email(pg_temp.req(1), pg_temp.key(1), 'sam.new@new.test', 'net-1', null) where name = 'code';
select pg_temp.at('2027-03-01 09:13');
select is(public.prove_lost_email(pg_temp.req(1), pg_temp.key(1), (select value from kept where name = 'code')) ->> 'said', 'old', 'a code works for ten minutes');
update kept set value = public.start_lost_email(pg_temp.req(1), pg_temp.key(1), 'sam.new@new.test', 'net-1', null) where name = 'code';
select is(public.prove_lost_email(pg_temp.req(1), pg_temp.key(1), (select value from kept where name = 'code')) ->> 'next', 'photos', 'the right code goes on to the photos');
select is(public.prove_lost_email(pg_temp.req(1), pg_temp.key(1), (select value from kept where name = 'code')) ->> 'said', 'old', 'and works once');
select is((select count(*)::integer from auth.users where email = 'sam.new@new.test'), 0, 'proving a new email makes no account');

-- Limits.
do $$ begin
  for n in 1..15 loop perform public.start_lost_email(pg_temp.req(100 + n), pg_temp.key(100 + n), 'p' || n || '@new.test', 'one-network', null); end loop;
end; $$;
select throws_ok($$select public.start_lost_email(pg_temp.req(120), pg_temp.key(120), 'p20@new.test', 'one-network', null)$$, 'P0001', 'Too many codes.', 'one network gets 15 codes an hour');
do $$ begin
  for n in 1..6 loop perform public.start_lost_email(pg_temp.req(130 + n), pg_temp.key(130 + n), 'victim@new.test', 'v-' || n, null); update private.email_codes set made_at = made_at - interval '1 minute'; end loop;
end; $$;
select throws_ok($$select public.start_lost_email(pg_temp.req(140), pg_temp.key(140), 'victim@new.test', 'v-9', null)$$, 'P0001', 'Too many codes.', 'one inbox gets 6 a day, from anywhere');
insert into private.email_codes (about, address_key, code_key, made_at) select gen_random_uuid(), 'x', 'x', private.clock() from generate_series(1, 200);
select throws_ok($$select public.start_lost_email(pg_temp.req(141), pg_temp.key(141), 'late@new.test', 'v-10', null)$$, 'P0001', 'Too many codes for everyone together.', 'and there is an end to it for everyone together');
delete from private.email_codes;
delete from public.lost_emails where id <> pg_temp.req(1);

-- Sending -------------------------------------------------------------------------------------------------

select throws_ok($$select public.send_lost_email(pg_temp.req(1), pg_temp.key(1), 'sam@pgtap.test', null)$$, 'P0001', 'Something is missing.', 'not without the photos');
select pg_temp.photos(1);
select throws_ok($$select public.send_lost_email(pg_temp.req(1), pg_temp.key(1), 'sam.new@new.test', null)$$, 'P0001', 'Both emails are the same.', 'the old email is another one');
select lives_ok($$select public.send_lost_email(pg_temp.req(1), pg_temp.key(1), 'SAM@pgtap.test', null)$$, 'then it goes to our team');
select lives_ok($$select public.send_lost_email(pg_temp.req(1), pg_temp.key(1), 'other@pgtap.test', null)$$, 'sending it again after a lost answer is fine');
select is((select old_email from public.lost_emails where id = pg_temp.req(1)), 'sam@pgtap.test', 'and changes nothing');
select is(public.look_lost_email(pg_temp.req(1), pg_temp.key(1)) ->> 'state', 'waiting', 'it waits');
select is((public.look_lost_email(pg_temp.req(1), pg_temp.key(1)) ->> 'decide_by')::timestamptz, pg_temp.t('2027-03-02 09:13'), 'for one day at most');
select throws_ok($$select public.lost_email_photo(pg_temp.req(1), pg_temp.key(1), 'selfie')$$, 'P0001', 'There is no such request.', 'the photos can not be swapped after that');

-- Nobody has this email. All that comes back is the same.
select pg_temp.ask(2, 'stranger@new.test', 'nobody-at-all@pgtap.test');
select is(public.look_lost_email(pg_temp.req(2), pg_temp.key(2)) - 'new_email', public.look_lost_email(pg_temp.req(1), pg_temp.key(1)) - 'new_email', 'an email without an account looks the same to whoever asks');
select is((select count(*)::integer from private.email_notes where kind = 'warning'), 0, 'and nobody is warned yet, so this can not be used to send emails');

-- A second phone with the same new email follows the request that is there.
select pg_temp.at('2027-03-01 09:20');
select is(public.prove_lost_email(pg_temp.req(3), pg_temp.key(3), public.start_lost_email(pg_temp.req(3), pg_temp.key(3), 'sam.new@new.test', 'net-3', null)), jsonb_build_object('said', 'right', 'next', 'open', 'request', pg_temp.req(1)), 'one open request for each new email');
select is(public.look_lost_email(pg_temp.req(1), pg_temp.key(3)) ->> 'state', 'waiting', 'the new phone follows it');
select throws_ok($$select public.look_lost_email(pg_temp.req(1), pg_temp.key(1))$$, 'P0001', 'There is no such request.', 'and the old one does not any more');
update public.lost_emails set secret_hash = private.hash_key(pg_temp.key(1)) where id = pg_temp.req(1);

-- A new email that is in use.
select is(public.prove_lost_email(pg_temp.req(4), pg_temp.key(4), public.start_lost_email(pg_temp.req(4), pg_temp.key(4), 'bo@pgtap.test', 'net-4', null)) ->> 'next', 'has_account', 'the email of a real account is not taken');
select throws_ok($$select public.lost_email_photo(pg_temp.req(4), pg_temp.key(4), 'selfie')$$, 'P0001', 'There is no such request.', 'and does not go on');
select is(public.prove_lost_email(pg_temp.req(5), pg_temp.key(5), public.start_lost_email(pg_temp.req(5), pg_temp.key(5), 'dee@pgtap.test', 'net-5', null)), '{"said": "right", "next": "photos", "unfinished": true}'::jsonb, 'an unfinished sign-up is no problem, and they hear about it');

-- Our team ---------------------------------------------------------------------------------------------

select pg_temp.sign_in('ana');
set local role authenticated;
select is(jsonb_array_length(public.waiting_lost_emails()), 2, 'two people wait');
select is(public.open_lost_email(pg_temp.req(1)) -> 'account' ->> 'name', 'Sam Lastname', 'the old email finds the account');
select is(public.open_lost_email(pg_temp.req(1)) -> 'account' -> 'bench', '["Kim School"]'::jsonb, 'with something to ask about');
select is(public.open_lost_email(pg_temp.req(2)) -> 'account', 'null'::jsonb, 'an unknown one finds nobody');
select is(public.find_accounts('alvarez') -> 0 ->> 'name', 'Kim Alvarez', 'a name finds someone');
select is(public.find_accounts('(555) 010-0202') -> 0 ->> 'name', 'Bo Lastname', 'and so does a phone number');
select is((select count(*)::integer from public.lost_email_photos where lost_id = pg_temp.req(1)), 2, 'our team sees the photos');
select is((select count(*)::integer from storage.objects where bucket_id = 'lost-email' and name like pg_temp.req(1) || '/%'), 2, 'and can open the files');
reset role;
select pg_temp.sign_in('sam');
set local role authenticated;
select is((select count(*)::integer from storage.objects where bucket_id = 'lost-email'), 0, 'nobody else can');
reset role;
select pg_temp.sign_in('ana');

select throws_ok($$select private.decide_lost_email(pg_temp.req(1), pg_temp.person('sam'), 'yes', 'phone', '{name,selfie}')$$, 'P0001', 'Something is missing.', 'no yes without talking to them');
select throws_ok($$select private.decide_lost_email(pg_temp.req(1), pg_temp.person('sam'), 'yes', null, '{name,selfie,talked}')$$, 'P0001', 'Something is missing.', 'or without saying how');
select throws_ok($$select private.decide_lost_email(pg_temp.req(1), pg_temp.person('kim'), 'yes', 'phone', '{name,selfie,talked}')$$, 'P0001', 'This is about another account now.', 'the yes is for the account on the page');
select throws_ok($$select private.decide_lost_email(pg_temp.req(2), null, 'yes', 'phone', '{name,selfie,talked}')$$, 'P0001', 'Something is missing.', 'or for no account');
select throws_ok($$select private.pick_account(pg_temp.req(2), pg_temp.person('ana'))$$, 'P0001', 'The team changes its own emails by hand.', 'never someone on our own team');
select pg_temp.ask(6, 'fake-ana@new.test', 'ana@pgtap.test');
select throws_ok($$select pg_temp.yes(6, 'ana')$$, 'P0001', 'The team changes its own emails by hand.', 'also not when the email finds them');

select is(private.decide_lost_email(pg_temp.req(2), null, 'no', null, '{}'), 'no', 'a no for a stranger');
select is(private.decide_lost_email(pg_temp.req(6), pg_temp.person('ana'), 'no', null, '{}'), 'no', 'and one where there is an account');
select is(public.look_lost_email(pg_temp.req(2), pg_temp.key(2)) - '{new_email,sent_at,decide_by}'::text[], public.look_lost_email(pg_temp.req(6), pg_temp.key(6)) - '{new_email,sent_at,decide_by}'::text[], 'both look the same');

-- Yes, right away ----------------------------------------------------------------------------------------

select pg_temp.session('sam');
insert into public.devices (token, user_id, platform) values ('ExponentPushToken[old-phone]', pg_temp.person('sam'), 'ios');
insert into public.known_invites (school_id, name, email, knows) select id, 'Sam Lastname', 'sam@pgtap.test', 'worked_here' from public.schools where name = 'Kim School';
insert into private.known_people (person, name, email_key, why, at) values (pg_temp.person('sam'), 'sam lastname', private.scramble('sam@pgtap.test'), 'paused', private.clock());
delete from private.email_notes;
select is(pg_temp.yes(1, 'sam'), 'yes', 'after a call to the number we had, right away');
select throws_ok($$select pg_temp.yes(1, 'sam')$$, 'P0001', 'Someone answered this already.', 'one answer');
select is((select array_agg(kind) from private.email_notes), '{warning}', 'the old email is warned');
select is((select address from private.email_notes), 'sam@pgtap.test', 'at the old address');
select is((select count(*)::integer from public.take_email_changes()), 0, 'nothing changes before the warning went out');
select is(pg_temp.state(1), 'soon', 'they see that it is on its way');
select pg_temp.work();
select is((select email::text from auth.users where id = pg_temp.person('sam')), 'sam.new@new.test', 'then the email changes');
select is(pg_temp.state(1), 'done', 'and they can sign in');
select is((select count(*)::integer from auth.sessions where user_id = pg_temp.person('sam')), 0, 'every phone is signed out');
select is((select count(*)::integer from public.devices where user_id = pg_temp.person('sam')), 0, 'and gets no alerts');
select is((select count(*)::integer from public.matches m join public.subs s on s.id = m.sub_id where s.user_id = pg_temp.person('sam') and m.status = 'bench'), 1, 'the bench is still there');
select is((select count(*)::integer from public.known_invites where email = 'sam@pgtap.test' and ended_at is null and claimed_at is null), 0, 'an open invite came along');
select is((select count(*)::integer from private.known_people where person = pg_temp.person('sam')), 2, 'someone we paused is known by both emails');
select is((select array_agg(kind) from private.email_notes), '{done}', 'and the new email hears that it works');
select ok((select bool_and(delete_after = private.clock() + interval '7 days') from public.lost_email_photos where lost_id = pg_temp.req(1)), 'the photos go within 7 days');
select is((select count(*)::integer from private.activity where words ~ '@|new\.test' or words ~ '\d{7}'), 0, 'the Activity list has no email or number');
select is((select count(*)::integer from private.activity where words = 'got back in with a new email' and person = pg_temp.person('sam')), 1, 'but says who got back in');

-- "This was not me", after the change -----------------------------------------------------------------------

select pg_temp.session('sam');
select throws_ok($$select public.prepare_account_deletion(pg_temp.person('sam'))$$, 'P0001', 'The email of this account just changed.', 'a thief can not delete the account in the first week');
set local role anon;
select is(public.not_me_page('a wrong key') ->> 'state', 'gone', 'a made-up link opens nothing');
select is(public.not_me('a wrong key'), 'gone', 'and does nothing');
reset role;
select is(public.not_me_page(pg_temp.warning('sam')) ->> 'state', 'after', 'the link says it has changed');
select is((select count(*)::integer from auth.sessions where user_id = pg_temp.person('sam')), 1, 'opening it does nothing yet');
select is(public.not_me(pg_temp.warning('sam')), 'frozen', 'the button freezes it');
select is((select count(*)::integer from auth.sessions where user_id = pg_temp.person('sam')), 0, 'whoever was in is out');
select ok((select banned_until > now() + interval '1 year' from auth.users where id = pg_temp.person('sam')), 'and can not sign in again');
select is(pg_temp.state(1), 'no', 'their phone only sees a no');
select pg_temp.sign_in('sam');
select is(private.open_sub(), null, 'a phone that still has an hour gets nothing');
select is(private.pay_sub(), null, 'also not the pay');
set local role authenticated;
select throws_ok($$update public.profiles set phone = '+15550199999' where id = pg_temp.person('sam')$$, 'P0001', 'This account is closed for now.', 'and can not change the number we call');
reset role;
select pg_temp.sign_in('ana');
select is((select count(*)::integer from jsonb_array_elements(private.waiting_lost_emails()) as w where w ->> 'kind' = 'not_me'), 1, 'our team has to act');
select lives_ok($$select private.settle_not_me((select id from public.email_changes where person = pg_temp.person('sam')), 'back')$$, 'it puts the old email back');
select pg_temp.work();
select is((select email::text from auth.users where id = pg_temp.person('sam')), 'sam@pgtap.test', 'the old email works again');
select is((select banned_until from auth.users where id = pg_temp.person('sam')), null, 'and the account is open');
select is(private.is_frozen(pg_temp.person('sam')), false, 'for the database too');
select is(public.not_me_page(pg_temp.warning('sam')) ->> 'state', 'back', 'the link says so');

-- Yes, after 24 hours -----------------------------------------------------------------------------------------

select pg_temp.sign_in('ana');
update public.profiles set phone = '+15550100999' where id = pg_temp.person('bo');
select pg_temp.ask(7, 'bo.new@new.test', null, '(555) 010-0999');
select is(private.open_lost_email(pg_temp.req(7)) -> 'account' ->> 'name', 'Bo Lastname', 'a phone number finds the account');
select is(private.open_lost_email(pg_temp.req(7)) -> 'account' -> 'phone_before' ->> 'phone', '+15550100202', 'our team sees the number from before');
select is(pg_temp.yes(7, 'bo'), 'soon', 'a number that changed is no reason to hurry');
select pg_temp.work();
select is((select email::text from auth.users where id = pg_temp.person('bo')), 'bo@pgtap.test', 'nothing changed yet');
select is(public.not_me(pg_temp.warning('bo')), 'stopped', 'the old email stops it in time');
select pg_temp.at('2027-03-03 12:00');
select pg_temp.work();
select is((select email::text from auth.users where id = pg_temp.person('bo')), 'bo@pgtap.test', 'and it stays stopped');
select is((select banned_until from auth.users where id = pg_temp.person('bo')), null, 'the real person can still sign in');
select lives_ok($$select private.settle_not_me((select id from public.email_changes where person = pg_temp.person('bo')), 'back')$$, 'our team closes it');

select pg_temp.ask(8, 'kim.new@new.test', 'kim@pgtap.test');
select is(pg_temp.yes(8, 'kim', 'video'), 'soon', 'a video call waits 24 hours');
select pg_temp.work();
select pg_temp.at('2027-03-04 11:59');
select pg_temp.work();
select is(pg_temp.state(8), 'soon', 'not a minute early');
select pg_temp.at('2027-03-04 12:01');
select pg_temp.work();
select is((select email::text from auth.users where id = pg_temp.person('kim')), 'kim.new@new.test', 'then it changes by itself');
select pg_temp.at('2027-03-12 12:00');
select is(public.not_me(pg_temp.warning('kim')), 'gone', 'after 7 days the link is over');

-- Nobody answers the phone, and a third time.
select pg_temp.ask(9, 'sam.new@new.test', 'sam@pgtap.test');
select is(private.decide_lost_email(pg_temp.req(9), pg_temp.person('sam'), 'unreached', null, '{}'), 'unreached', 'we could not reach them');
select is(pg_temp.state(9), 'unreached', 'they see it');
select is((select decide_by from public.lost_emails where id = pg_temp.req(9)), private.clock() + interval '1 day', 'and have a new time');
-- The new email became a real account while it waited.
insert into auth.users (id, email, aud, role) values (gen_random_uuid(), 'sam.new@new.test', 'authenticated', 'authenticated');
insert into public.subs (user_id, status, zip, state, submitted_at) select id, 'waitlist', '10001', 'NY', now() from auth.users where email = 'sam.new@new.test';
select throws_ok($$select pg_temp.yes(9, 'sam')$$, 'P0001', 'The new email is in use.', 'an email that is in use by now is refused');
delete from auth.users where email = 'sam.new@new.test';

-- In Settings -----------------------------------------------------------------------------------------------

create temp table mine as select gen_random_uuid() as id;
insert into auth.sessions (id, user_id, created_at, updated_at) select id, pg_temp.person('bo'), now(), now() from mine;
select pg_temp.session('bo');
select throws_ok($$select public.swap_to(pg_temp.person('bo'), 'bo2@new.test', 'n')$$, 'P0001', 'The first code is too old.', 'the current email comes first');
insert into kept values ('swap', public.start_swap(pg_temp.person('bo'), 'n') ->> 'code');
select is(public.prove_swap(pg_temp.person('bo'), (select value from kept where name = 'swap')), 'right', 'the current email opens');
select throws_ok($$select public.swap_to(pg_temp.person('bo'), 'bo@pgtap.test', 'n')$$, 'P0001', 'Both emails are the same.', 'to another one');
update kept set value = public.swap_to(pg_temp.person('bo'), 'bo2@new.test', 'n') where name = 'swap';
select is(public.finish_swap(pg_temp.person('bo'), (select value from kept where name = 'swap'), (select id from mine)) ->> 'next', 'changing', 'and so does the new one');
select pg_temp.work();
select is((select email::text from auth.users where id = pg_temp.person('bo')), 'bo2@new.test', 'it changes right away');
select is((select array_agg(id) from auth.sessions where user_id = pg_temp.person('bo')), (select array_agg(id) from mine), 'only this phone stays signed in');
select is(public.not_me_page(pg_temp.warning('bo')) ->> 'state', 'after', 'the old email can say no here too');
select throws_ok($$select public.start_swap(pg_temp.person('ana'), 'n')$$, 'P0001', 'The team changes its own emails by hand.', 'not for our team');
select is(public.not_me(pg_temp.warning('bo')), 'frozen', 'someone else did it');
select lives_ok($$select private.settle_not_me((select id from public.email_changes where person = pg_temp.person('bo') order by made_at desc limit 1), 'keep')$$, 'or it was a mistake');
select is(private.is_frozen(pg_temp.person('bo')), false, 'then all is open again');
select is((select email::text from auth.users where id = pg_temp.person('bo')), 'bo2@new.test', 'with the new email');
select is(private.lost_match(jsonb_populate_record(null::public.lost_emails, '{"old_email": "bo@pgtap.test"}')), pg_temp.person('bo'), 'an email that was changed a moment ago still finds the account');
select is(private.account_facts(pg_temp.person('bo')) -> 'email_before' ->> 'email', 'bo@pgtap.test', 'and our team sees it');

select lives_ok($$select public.start_lost_email(pg_temp.req(90), pg_temp.key(90), 'typo@new.tesst', 'net-typo', null)$$, 'someone makes a typo');
select lives_ok($$select public.start_lost_email(pg_temp.req(90), pg_temp.key(90), 'typo@new.test', 'net-typo', null)$$, 'and gets a code for the right email at once');
select throws_ok($$select public.start_lost_email(pg_temp.req(91), pg_temp.key(91), 'typo@new.test', 'net-other', null)$$, 'P0001', 'A code was sent a moment ago.', 'another request can not flood the same email');
delete from public.lost_emails where id in (pg_temp.req(90), pg_temp.req(91));

-- Cleaning up ------------------------------------------------------------------------------------------------

-- The daily job goes by the real clock.
update public.lost_email_photos set delete_after = now() - interval '1 minute' where lost_id = pg_temp.req(1);
select ok(exists (select 1 from public.documents_to_purge() where bucket = 'lost-email'), 'old photos are on the list to delete');
select pg_temp.at('2027-04-20 12:00');
select private.forget_lost_emails();
select is((select count(*)::integer from public.lost_emails where decided_at is not null), 0, 'answered requests go after 30 days');
select is((select count(*)::integer from public.lost_emails where sent_at is null), 0, 'unfinished ones too');
select is((select count(*)::integer from public.email_changes), 0, 'and so do the old emails');

select * from finish();
rollback;
