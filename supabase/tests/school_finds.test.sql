-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Kim (a...) and Ned (b...) run approved schools in Austin, Ida's (c...) is a draft. Sam (d...) lives near
-- them, Lee (e...) is about 17 miles out, Ray (f...) is still being checked. Ana (0...) is on the team.
create temp table who (name text primary key, id uuid);
insert into who values
  ('kim', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), ('ned', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  ('ida', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'), ('sam', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
  ('lee', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'), ('ray', 'ffffffff-ffff-4fff-8fff-ffffffffffff'),
  ('ana', '00000000-0000-4000-8000-000000000000');
-- Whatever is already here would be found too. It all comes back with the rollback.
delete from public.subs;
delete from public.schools;
insert into auth.users (id, email, aud, role) select id, name || '@pgtap.test', 'authenticated', 'authenticated' from who;
insert into public.admins (user_id) select id from who where name = 'ana';
update public.profiles p set role = 'school', full_name = initcap(w.name) || ' Alvarez', phone = '+15550100101' from who w where w.id = p.id and w.name in ('kim', 'ned', 'ida');
update public.profiles p set role = 'sub', full_name = initcap(w.name) || ' Lastname', phone = '+15550100102' from who w where w.id = p.id and w.name in ('sam', 'lee', 'ray');
insert into public.schools (owner_id, name, street, city, state, zip, age_min, age_max, status)
select id, initcap(name) || ' School', '1 Secret Street', 'Austin', 'TX', '78702', 4, 11, case when name = 'ida' then 'draft' else 'approved' end
from who where name in ('kim', 'ned', 'ida');
insert into public.subs (user_id, zip, experience, age_groups, training, free_mornings, free_afternoons, miles, hourly_rate, early_alerts, status, submitted_at)
select id, case name when 'lee' then '78664' else '78701' end, '{teacher}', case name when 'lee' then '{15+}'::text[] else '{6-7}' end, '{cpr}',
  case name when 'lee' then '{thu}'::text[] else '{mon,thu}' end, case name when 'lee' then '{}'::text[] else '{mon}' end,
  20, case name when 'lee' then 22 else 25 end, false, case name when 'ray' then 'in_review' else 'approved' end, now()
from who where name in ('sam', 'lee', 'ray');
create function pg_temp.past(found jsonb) returns text language sql as $$
  select string_agg(place ->> 'place_name', ', ') from jsonb_array_elements(found -> 'places') place;
$$;
create temp table ids as select
  (select s.id from public.subs s join who on who.id = s.user_id where who.name = 'sam') as sam,
  (select s.id from public.subs s join who on who.id = s.user_id where who.name = 'lee') as lee,
  (select s.id from public.subs s join who on who.id = s.user_id where who.name = 'ray') as ray,
  (select s.id from public.schools s join who on who.id = s.owner_id where who.name = 'kim') as kim;
insert into public.sub_places (sub_id, kind, title, place_name, years, age_groups, created_at) select sam, 'classroom', '2nd grade teacher', 'Hidden Oak School', '8_plus', '{6-7}', now() - interval '1 day' from ids;
insert into public.sub_places (sub_id, kind, title, place_name, years, age_groups)
select sam, kind, 'Another job', place, '1_3', '{8-10}' from ids,
  (values ('childcare', 'The Privatefamily home'), ('homeschool', 'The Quietfamily home'), ('camp', 'Camp Sneaky 512 555 0142')) as more (kind, place);
insert into public.sub_credentials (sub_id, kind, number, status) select sam, 'cpr', 'SECRET-77', 'checked' from ids;
update public.sub_credentials set status = 'checked';
insert into public.sub_credentials (sub_id, kind, title) select sam, 'other', 'Doubtful thing' from ids;
update public.sub_credentials set status = 'not_confirmed', status_note = 'No.' where kind = 'other';
insert into public.sub_credentials (sub_id, kind, number) select sam, 'certificate', '1' from ids;

create function pg_temp.sign_in(who_name text) returns void language plpgsql security definer as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', (select id from who where name = who_name), 'role', 'authenticated', 'aal', 'aal1')::text, true);
end;
$$;
grant select on ids to authenticated, anon;
create function pg_temp.invite(sub uuid, days text[] default '{thu}', rate integer default 25, message text default 'Could you be our Thursday sub?') returns uuid
language sql as $$ select public.send_invite(sub, days, '{same_day}', message, rate); $$;
create function pg_temp.open_invite() returns uuid language sql as $$ select (m ->> 'id')::uuid from jsonb_array_elements(public.my_matches()) m where m ->> 'status' = 'invited'; $$;
create function pg_temp.names(found jsonb) returns text language sql as $$ select string_agg(s ->> 'name', ', ') from jsonb_array_elements(found) s; $$;

-- Distance
select is(private.zip_miles('78702', '78701'), 2, 'two ZIP codes next to each other are close');
select ok(private.zip_miles('78702', '78664') between 14 and 20, 'and Round Rock is further');
select is(private.zip_miles('78702', '78702'), 1, 'never less than a mile');
select ok(private.zip_miles('78702', '78760-1234') < 20, 'a mail box ZIP code gets the middle of its neighbors');
select is(private.zip_miles('78702', null), null, 'and nothing is made up for a missing one');
select is(private.public_name('  Sam  van Lastname '), 'Sam L.', 'only the last initial shows');
select is(private.public_name('Sam'), 'Sam', 'one name stays one name');

-- Who can search
set local role authenticated;
select pg_temp.sign_in('ida');
select throws_ok('select public.search_subs()', '42501', null, 'a draft school can not search');
select throws_ok($$select pg_temp.invite((select sam from ids))$$, '42501', null, 'or invite');
select throws_ok($$select public.save_sub((select sam from ids), true)$$, '42501', null, 'or save');
select pg_temp.sign_in('sam');
select throws_ok('select public.search_subs()', '42501', null, 'neither can a sub');
select pg_temp.sign_in('kim');
select is((select count(*)::int from public.subs), 0, 'an approved school still reads no sub directly');
select throws_ok('select * from public.matches', '42501', null, 'or any match');
select throws_ok($$select private.sub_view((select sam from ids), (select kim from ids), true)$$, '42501', null, 'or the whole of anyone');
select throws_ok($$select public.prepare_match_email(gen_random_uuid(), gen_random_uuid(), 'invite')$$, '42501', null, 'or an email address');

-- What search finds
select is(pg_temp.names(public.search_subs() -> 'subs'), 'Sam L., Lee L.', 'approved subs, nearest first');
select is((public.search_subs(take => 0) ->> 'total')::int, 2, 'counting works without reading anyone');
select is(jsonb_array_length(public.search_subs(take => 0) -> 'subs'), 0, 'and sends nobody');
select is(pg_temp.names(public.search_subs(take => 1, skip => 1) -> 'subs'), 'Lee L.', 'page by page');
select is(pg_temp.names(public.search_subs(days => '{mon}') -> 'subs'), 'Sam L.', 'by day');
select is(pg_temp.names(public.search_subs(days => '{tue}') -> 'subs'), null, 'nobody on Tuesday');
select is(pg_temp.names(public.search_subs(within => 10) -> 'subs'), 'Sam L.', 'by distance');
select is(pg_temp.names(public.search_subs(age_from => 4, age_to => 11) -> 'subs'), 'Sam L.', 'by age of the kids');
select is(pg_temp.names(public.search_subs(age_from => 16, age_to => 18) -> 'subs'), 'Lee L.', 'and 15 and up has no end');
select is(pg_temp.names(public.search_subs(top_rate => 22) -> 'subs'), 'Lee L.', 'by rate');
select is(pg_temp.names(public.search_subs(must => '{cpr}') -> 'subs'), 'Sam L.', 'by what is checked');
select is(pg_temp.names(public.search_subs(must => '{certificate}') -> 'subs'), null, 'and waiting is not checked');
select unalike(public.search_subs()::text, '%Lastname%', 'no last name');
select unalike(public.search_subs()::text, '%5550100102%', 'no phone');
select unalike(public.search_subs()::text, '%7870%', 'no ZIP code');
select unalike(public.search_subs()::text, '%Hidden Oak%', 'no name of a past place');
select unalike(public.search_subs()::text, '%SECRET-77%', 'no credential number');
select unalike(public.search_subs()::text, '%Doubtful%', 'nothing the team could not confirm');
reset role;
update public.subs set miles = 10 where id = (select lee from ids);
set local role authenticated;
select is(pg_temp.names(public.search_subs(within => 20) -> 'subs'), 'Sam L.', 'nobody is asked to go further than they said');
reset role;
update public.subs set miles = 20 where id = (select lee from ids);
set local role authenticated;

-- One at a time
select is(public.see_sub((select sam from ids)) ->> 'name', 'Sam L.', 'a school can look at one sub again');
select unalike(public.see_sub((select sam from ids))::text, '%Lastname%', 'with nothing more than search shows');
select is(public.see_sub((select sam from ids)) -> 'places' -> 0 ->> 'kind', 'classroom', 'the kind of place shows');
select is(public.see_sub((select sam from ids)) -> 'places' -> 0 -> 'age_groups', '["6-7"]', 'and the ages');
select is(pg_temp.past(public.see_sub((select sam from ids))), null, 'but no name of a past place');
select is(public.see_sub((select ray from ids)), null, 'but not at someone still being checked');
select pg_temp.sign_in('sam');
select is(public.see_sub((select lee from ids)), null, 'and a sub can not look at another');
select pg_temp.sign_in('kim');

-- Saving
select lives_ok($$select public.save_sub((select sam from ids), true)$$, 'a school can save a sub');
select lives_ok($$select public.save_sub((select sam from ids), true)$$, 'twice is fine');
select is(pg_temp.names(public.my_saved_subs()), 'Sam L.', 'and finds them again');
select throws_ok($$select public.save_sub((select ray from ids), true)$$, 'P0001', 'This sub is not here anymore.', 'but not someone still being checked');
select pg_temp.sign_in('ned');
select is(public.my_saved_subs(), '[]', 'another school has its own list');
select pg_temp.sign_in('kim');
select lives_ok($$select public.save_sub((select sam from ids), false)$$, 'and can take it back');
select is(public.my_saved_subs(), '[]', 'which empties the list');

-- Inviting
select throws_ok($$select pg_temp.invite((select ray from ids))$$, 'P0001', 'This sub is not here anymore.', 'nobody can invite someone who is not approved');
select throws_ok($$select pg_temp.invite((select sam from ids), rate => 20)$$, 'P0001', 'This sub changed something.', 'or at another rate');
select throws_ok($$select pg_temp.invite((select sam from ids), '{tue}')$$, 'P0001', 'This sub changed something.', 'or on a day they are not free');
select throws_ok($$select pg_temp.invite((select sam from ids), '{}')$$, '23514', null, 'or on no day');
select throws_ok($$select pg_temp.invite((select sam from ids), message => 'Call 512 555 0142')$$, '23514', null, 'or with a phone number in the message');
select lives_ok($$select pg_temp.invite((select sam from ids))$$, 'an invite goes out');
select throws_ok($$select pg_temp.invite((select sam from ids))$$, 'P0001', 'You already invited this sub.', 'once');
select is(public.my_matches() -> 0 ->> 'status', 'invited', 'the school sees it');
select is((public.my_matches() -> 0 ->> 'unseen')::boolean, false, 'with nothing new');
select is(public.search_subs() -> 'subs' -> 0 -> 'match' ->> 'status', 'invited', 'and search says so too');
select is(pg_temp.past(public.my_matches() -> 0 -> 'sub'), null, 'an invite alone opens no past place');
create temp table made as select (public.my_matches() -> 0 ->> 'id')::uuid as id;

select pg_temp.sign_in('ned');
select is(public.my_matches(), '[]', 'another school sees nothing');
select throws_ok($$select public.end_match((select id from made))$$, 'P0001', 'There is no such invite.', 'and can not close it');
select pg_temp.sign_in('lee');
select throws_ok($$select public.answer_invite((select id from made), true)$$, 'P0001', 'There is no such invite.', 'another sub can not answer it');
select pg_temp.sign_in('sam');
select is(public.my_matches() -> 0 -> 'school' ->> 'name', 'Kim School', 'the sub sees who asks');
select is((public.my_matches() -> 0 ->> 'unseen')::boolean, true, 'as something new');
select unalike(public.my_matches()::text, '%Secret Street%', 'without the address');
select unalike(public.my_matches()::text, '%Alvarez%', 'or a last name');
select unalike(public.my_matches()::text, '%5550100101%', 'or a phone number');
select public.see_match((select id from made));
select is((public.my_matches() -> 0 ->> 'unseen')::boolean, false, 'and it stops being new once they look');
select throws_ok($$select public.end_match((select id from made))$$, 'P0001', null, 'a sub answers an invite and does not end it');

-- The emails
reset role;
select results_eq($$select to_name, to_email, sub_name from public.prepare_match_email((select id from who where name = 'kim'), (select id from made), 'invite')$$,
  $$values ('Sam', 'sam@pgtap.test', 'Sam L.')$$, 'the invite email goes to the sub');
select is_empty($$select * from public.prepare_match_email((select id from who where name = 'ned'), (select id from made), 'invite')$$, 'only for the school that sent it');
select is_empty($$select * from public.prepare_match_email((select id from who where name = 'sam'), (select id from made), 'answer')$$, 'there is no answer to send yet');
select public.match_emailed((select id from made), 'invite');
select is_empty($$select * from public.prepare_match_email((select id from who where name = 'kim'), (select id from made), 'invite')$$, 'and it goes once');

-- Answering. Every now() in here is the same moment, so the school's last look moves back a little.
update public.matches set school_seen_at = now() - interval '1 minute';
set local role authenticated;
select pg_temp.sign_in('sam');
select lives_ok($$select public.answer_invite((select id from made), true)$$, 'the sub says yes');
select lives_ok($$select public.answer_invite((select id from made), true)$$, 'twice is fine');
select throws_ok($$select public.answer_invite((select id from made), false)$$, 'P0001', 'This invite is closed.', 'but a yes does not turn into a no');
select pg_temp.sign_in('kim');
select is(public.my_matches() -> 0 ->> 'status', 'talking', 'the school sees the yes');
select is((public.my_matches() -> 0 ->> 'unseen')::boolean, true, 'as something new');
select unalike(public.my_matches()::text, '%Lastname%', 'and still no last name');
select is(pg_temp.past(public.my_matches() -> 0 -> 'sub'), 'Hidden Oak School', 'but where they worked, without a family or a phone number');
select is(pg_temp.past(public.see_sub((select sam from ids))), 'Hidden Oak School', 'on their profile too');
select pg_temp.sign_in('ned');
select is(pg_temp.past(public.see_sub((select sam from ids))), null, 'a yes to one school opens nothing for another');
reset role;
update public.matches set places_open = false;
set local role authenticated;
select pg_temp.sign_in('kim');
select is(pg_temp.past(public.my_matches() -> 0 -> 'sub'), null, 'a yes from before they were told opens nothing');
reset role;
update public.matches set places_open = true;
set local role authenticated;
reset role;
select results_eq($$select to_email, said_yes from public.prepare_match_email((select id from who where name = 'sam'), (select id from made), 'answer')$$,
  $$values ('kim@pgtap.test', true)$$, 'the answer email goes to the school');

-- On the bench
update public.matches set status = 'bench', benched_at = now(), check_company = 'Clear Checks', check_finished_on = '2026-12-01', check_saved_at = now(),
  hire_list_at = now(), hire_papers_at = now(), hire_pay_at = now() where id = (select id from made);
set local role authenticated;
select alike(public.my_matches()::text, '%Sam Lastname%', 'the bench opens the last name');
select alike(public.my_matches()::text, '%5550100102%', 'and the phone');
select is(pg_temp.past(public.my_matches() -> 0 -> 'sub'), 'Hidden Oak School', 'and still no family among the past places');
select is(pg_temp.names(public.search_subs() -> 'subs'), 'Lee L.', 'and search leaves them out');
select pg_temp.sign_in('sam');
select alike(public.my_matches()::text, '%Secret Street%', 'the sub sees where to go');

-- Ending, and asking again
select lives_ok($$select public.end_match((select id from made))$$, 'a sub can leave');
select pg_temp.sign_in('kim');
select is(public.my_matches() -> 0 ->> 'ended_by', 'sub', 'the school sees that');
select unalike(public.my_matches()::text, '%Lastname%', 'and the last name closes again');
select is(pg_temp.past(public.see_sub((select sam from ids))), null, 'with the past places');
select unalike(public.my_matches()::text, '%Hidden Oak%', 'everywhere');
select throws_ok($$select pg_temp.invite((select sam from ids))$$, 'P0001', 'You asked this sub not long ago.', 'and can not ask again right away');
select is(pg_temp.names(public.search_subs() -> 'subs'), 'Lee L.', 'so search does not offer them');
reset role;
update public.matches set invited_at = now() - interval '31 days';
set local role authenticated;
select lives_ok($$select pg_temp.invite((select sam from ids))$$, 'after 30 days they can');
select lives_ok($$select public.end_match(pg_temp.open_invite())$$, 'a school can take an invite back');
select lives_ok($$select pg_temp.invite((select sam from ids), '{mon,thu}')$$, 'and send it once more');
select lives_ok($$select public.end_match(pg_temp.open_invite())$$, 'but taking that back');
select throws_ok($$select pg_temp.invite((select sam from ids))$$, 'P0001', 'You asked this sub not long ago.', 'is the last time');

-- Running out
select lives_ok($$select pg_temp.invite((select lee from ids), rate => 22)$$, 'Lee is invited');
reset role;
update public.matches set expires_at = now() - interval '1 minute' where sub_id = (select lee from ids);
update made set id = (select id from public.matches where sub_id = (select lee from ids));
grant select on made to authenticated;
set local role authenticated;
select pg_temp.sign_in('lee');
select is(public.my_matches() -> 0 ->> 'status', 'expired', 'after five days it is over');
select throws_ok($$select public.answer_invite((select id from made), true)$$, 'P0001', 'This invite is closed.', 'and can not be accepted');
select pg_temp.sign_in('kim');
select throws_ok($$select pg_temp.invite((select lee from ids), rate => 22)$$, 'P0001', 'You asked this sub not long ago.', 'no answer counts as a no for 30 days');

-- Twenty at a time
reset role;
delete from public.matches;
insert into auth.users (id, email, aud, role) select gen_random_uuid(), 'many' || n || '@pgtap.test', 'authenticated', 'authenticated' from generate_series(1, 20) n;
insert into public.subs (user_id, zip, experience, age_groups, training, free_mornings, miles, hourly_rate, early_alerts, status)
select id, '78701', '{teacher}', '{6-7}', '{cpr}', '{thu}', 20, 25, false, 'approved' from auth.users where email like 'many%@pgtap.test';
insert into public.matches (school_id, sub_id, days, reasons, message, hourly_rate) select ids.kim, s.id, '{thu}', '{planned}', 'Hi', 25
from ids, public.subs s join auth.users u on u.id = s.user_id where u.email like 'many%@pgtap.test';
set local role authenticated;
select throws_ok($$select pg_temp.invite((select sam from ids))$$, 'P0001', 'Twenty open invites is the most.', 'twenty open invites is the most');

-- Taken off by the team
reset role;
delete from public.matches;
set local role authenticated;
select pg_temp.invite((select sam from ids));
select pg_temp.invite((select lee from ids), rate => 22);
reset role;
update public.subs set status = 'declined', status_note = 'No.' where id = (select sam from ids);
select is((select ended_by from public.matches where sub_id = (select sam from ids)), 'team', 'taking a sub off closes what they had going');
update public.schools set status = 'declined', status_note = 'No.' where id = (select kim from ids);
select is((select ended_by from public.matches where sub_id = (select lee from ids)), 'team', 'and so does taking a school off');
set local role authenticated;
select pg_temp.sign_in('sam');
select is(public.my_matches(), '[]', 'and the app is closed for them');
reset role;

set local role anon;
select throws_ok('select public.my_matches()', '42501', null, 'nobody gets in without signing in');
select throws_ok('select public.search_subs()', '42501', null, 'not even to search');
reset role;

select * from finish();
rollback;
