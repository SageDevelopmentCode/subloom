-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Kim (a...) runs a school with Sam (d...) and Lee (e...) on its bench. Ned (b...) runs another school.
-- Pam (f...) knows Kim, and is not approved yet. Ana (0...) is on the team.
create temp table who (name text primary key, id uuid);
insert into who values
  ('kim', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), ('ned', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  ('sam', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'), ('lee', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'),
  ('pam', 'ffffffff-ffff-4fff-8fff-ffffffffffff'), ('ana', '00000000-0000-4000-8000-000000000000');
delete from public.subs;
delete from public.schools;
insert into auth.users (id, email, aud, role) select id, name || '@pgtap.test', 'authenticated', 'authenticated' from who;
insert into public.admins (user_id) select id from who where name = 'ana';
update public.profiles p set role = 'school', full_name = initcap(w.name) || ' Alvarez', phone = '+15550100101' from who w where w.id = p.id and w.name in ('kim', 'ned');
update public.profiles p set role = 'sub', full_name = initcap(w.name) || ' Lastname', phone = '+15550100102' from who w where w.id = p.id and w.name in ('sam', 'lee', 'pam');
insert into public.schools (owner_id, name, street, city, state, zip, kid_count, age_min, age_max, teaching_styles, status)
select id, initcap(name) || ' School', '1 Secret Street', 'Austin', 'TX', '78702', '1-10', 4, 11, '{projects}', 'approved' from who where name in ('kim', 'ned');
insert into public.subs (user_id, zip, experience, age_groups, training, free_mornings, free_afternoons, miles, hourly_rate, early_alerts, status, submitted_at)
select id, '78701', '{teacher}', '{6-7}', '{cpr}', '{thu,mon}', '{mon}', 20, 25, false, case when name = 'pam' then 'in_review' else 'approved' end, now()
from who where name in ('sam', 'lee', 'pam');

create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Chicago')::date; $$;
insert into public.matches (id, school_id, sub_id, days, reasons, message, hourly_rate, status, answered_at, benched_at, school_seen_at, sub_seen_at,
  check_ordered_at, check_company, check_finished_on, check_saved_at, hire_list_at, hire_papers_at, hire_pay_at)
select case w.name when 'sam' then '11111111-1111-4111-8111-111111111111' else '22222222-2222-4222-8222-222222222222' end::uuid,
  h.id, s.id, '{mon}', '{same_day}', 'Hello', 25, 'bench', now() - interval '9 days', now() - interval '8 days', now(), now(),
  now(), 'Clear Checks', pg_temp.today() - 340, now(), now(), now(), now()
from public.schools h, public.subs s join who w on w.id = s.user_id
where h.owner_id = (select id from who where name = 'kim') and w.name in ('sam', 'lee');

create function pg_temp.sign_in(who_name text) returns void language plpgsql security definer as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', (select id from who where name = who_name), 'role', 'authenticated', 'aal', case when who_name = 'ana' then 'aal2' else 'aal1' end)::text, true);
end;
$$;
create function pg_temp.sam() returns uuid language sql immutable as $$ select '11111111-1111-4111-8111-111111111111'::uuid; $$;
create function pg_temp.lee() returns uuid language sql immutable as $$ select '22222222-2222-4222-8222-222222222222'::uuid; $$;
create function pg_temp.of(match uuid) returns jsonb language sql as $$ select one from jsonb_array_elements(public.my_matches()) as one where (one ->> 'id')::uuid = match; $$;
create function pg_temp.person(who_name text) returns uuid language sql security definer as $$ select id from who where name = who_name; $$;
create function pg_temp.pam() returns uuid language sql security definer as $$ select id from public.subs where user_id = pg_temp.person('pam'); $$;
create function pg_temp.ask(person text, address text, who_name text default 'Pam Lastname') returns setof record language sql security definer as $$
  select * from public.prepare_known_invite(pg_temp.person(person), null, who_name, address, 'worked_here');
$$;

-- Who may do any of this
set local role authenticated;
select throws_ok('select * from public.bench_orders', '42501', null, 'nobody reads the order directly');
select throws_ok('select * from public.known_invites', '42501', null, 'or the invites');
select throws_ok($$select private.claim_known_invites(gen_random_uuid())$$, '42501', null, 'and the helpers are out of reach');
select throws_ok($$select private.report_view(gen_random_uuid())$$, '42501', null, 'most of all this one');
select throws_ok($$select * from public.prepare_known_invite(auth.uid(), null, 'A B', 'a@b.co', 'other')$$, '42501', null, 'an invite only goes out through the function');
select throws_ok($$select * from public.prepare_account_deletion(auth.uid())$$, '42501', null, 'and so does deleting an account');
select pg_temp.sign_in('ned');
select throws_ok($$select public.pause_sub(pg_temp.sam(), true)$$, 'P0001', 'There is no such match.', 'another school can not pause');
select throws_ok($$select public.save_note(pg_temp.sam(), 'Hi')$$, 'P0001', 'There is no such match.', 'or write a note');
select throws_ok($$select public.save_check(pg_temp.sam(), 'Mine', pg_temp.today())$$, 'P0001', 'There is no such match.', 'or renew a check');
select pg_temp.sign_in('sam');
select throws_ok($$select public.pause_sub(pg_temp.sam(), false)$$, 'P0001', 'There is no such match.', 'and neither can the sub');
select throws_ok($$select public.set_call_order('{}')$$, '42501', null, 'a sub has no bench to sort');
select throws_ok($$select public.save_school_details('1-10', 4, 5, '{nature}')$$, '42501', null, 'or a school to change');

-- Pause and note
select pg_temp.sign_in('kim');
select lives_ok($$select public.pause_sub(pg_temp.sam(), true)$$, 'the school pauses');
select lives_ok($$select public.save_note(pg_temp.sam(), '  Knows the Maple Room  ')$$, 'and writes a note');
select isnt(pg_temp.of(pg_temp.sam()) -> 'bench' ->> 'paused_at', null, 'which it sees');
select is(pg_temp.of(pg_temp.sam()) -> 'bench' ->> 'note', 'Knows the Maple Room', 'without the spaces');
select throws_ok($$select public.save_note(pg_temp.sam(), repeat('a', 301))$$, '23514', null, 'a note has a longest size');
select pg_temp.sign_in('sam');
select is(pg_temp.of(pg_temp.sam()) ->> 'bench', null, 'the sub gets none of it');
select unalike(public.my_matches()::text, '%Maple Room%', 'not the note');
select unalike(public.my_matches()::text, '%paused%', 'and not the pause');
select is((pg_temp.of(pg_temp.sam()) ->> 'unseen')::boolean, false, 'and no dot that would give it away');
select pg_temp.sign_in('kim');
select lives_ok($$select public.pause_sub(pg_temp.sam(), false)$$, 'and back');
select is(pg_temp.of(pg_temp.sam()) -> 'bench' ->> 'paused_at', null, 'it is over');
select lives_ok($$select public.save_note(pg_temp.sam(), ' ')$$, 'an empty note');
select is(pg_temp.of(pg_temp.sam()) -> 'bench' ->> 'note', null, 'is no note');

-- Call order
select lives_ok(format($$select public.set_call_order(%L)$$, jsonb_build_object('mon', jsonb_build_array(pg_temp.lee(), pg_temp.sam(), pg_temp.lee(), gen_random_uuid()), 'thu', '[]'::jsonb)), 'the school sorts Monday');
select is(pg_temp.of(pg_temp.lee()) -> 'bench' -> 'order', '{"mon": 1}'::jsonb, 'Lee is first');
select is(pg_temp.of(pg_temp.sam()) -> 'bench' -> 'order', '{"mon": 2}'::jsonb, 'Sam is second, and strangers are left out');
select throws_ok($$select public.set_call_order('{"sun": []}')$$, '23514', null, 'there is no Sunday');
select pg_temp.sign_in('ned');
select lives_ok(format($$select public.set_call_order(%L)$$, jsonb_build_object('mon', jsonb_build_array(pg_temp.sam()))), 'another school sorts its own');
reset role;
select is((select match_ids from public.bench_orders o join public.schools h on h.id = o.school_id where h.name = 'Ned School'), '{}'::uuid[], 'and never someone else''s sub');

-- Renewing a check
set local role authenticated;
select pg_temp.sign_in('kim');
select throws_ok($$select public.save_check(pg_temp.sam(), 'Clear Checks', pg_temp.today() + 1)$$, 'P0001', 'That date does not work.', 'not in the future');
select lives_ok($$select public.save_check(pg_temp.sam(), 'New Checks', pg_temp.today())$$, 'a check is renewed on the bench');
select is(pg_temp.of(pg_temp.sam()) -> 'check' ->> 'finished_on', pg_temp.today()::text, 'with its new date');
select is(pg_temp.of(pg_temp.sam()) ->> 'status', 'bench', 'and they stay where they are');
select pg_temp.sign_in('sam');
select is((pg_temp.of(pg_temp.sam()) ->> 'unseen')::boolean, true, 'the sub hears about it');
reset role;
select is((select sub_news from public.matches where id = pg_temp.sam()), 'check_renewed', 'as a renewal');
select ok(private.check_is_good(pg_temp.today() - 364), 'a check counts for a year');
select ok(not private.check_is_good((pg_temp.today() - interval '1 year')::date), 'and no longer');

-- School details
set local role authenticated;
select pg_temp.sign_in('kim');
select lives_ok($$select public.save_school_details('21-40', 3, 9, '{nature,faith}')$$, 'the school changes what it is like');
select throws_ok($$select public.save_school_details('21-40', 9, 3, '{nature}')$$, '23514', null, 'ages in order');
select throws_ok($$select public.save_school_details('21-40', 3, 9, '{}')$$, 'P0001', null, 'and nothing left empty');
select throws_ok($$update public.schools set name = 'Other' where owner_id = auth.uid()$$, 'P0001', 'Your answers are locked while we check them.', 'the name stays as it was checked');

-- Someone the school knows, before they are approved
reset role;
select throws_ok($$select * from pg_temp.ask('kim', 'KIM@pgtap.test') as t (a uuid, b text, c text, d text, e text, f text, g boolean)$$, 'P0001', 'That is your own email.', 'not yourself');
select throws_ok($$select * from pg_temp.ask('kim', 'sam@pgtap.test') as t (a uuid, b text, c text, d text, e text, f text, g boolean)$$, 'P0001', 'You already have this one.', 'not someone on the bench');
select throws_ok($$select * from pg_temp.ask('sam', 'x@pgtap.test') as t (a uuid, b text, c text, d text, e text, f text, g boolean)$$, 'P0001', 'Only an approved school can do that.', 'not from a sub');
select results_eq($$select b, c, d, f, g from pg_temp.ask('kim', ' Pam@pgtap.test ') as t (a uuid, b text, c text, d text, e text, f text, g boolean)$$,
  $$values ('Pam', 'pam@pgtap.test', 'Kim School', 'Kim', false)$$, 'the email is ready');
select results_eq($$select to_email from public.prepare_known_invite(pg_temp.person('kim'), null, 'Pam Lastname', 'pam@pgtap.test', 'parent', 'Old Checks', pg_temp.today() - 10)$$,
  $$values ('pam@pgtap.test')$$, 'trying again before it went out is fine');
select is((select count(*) from public.known_invites), 1::bigint, 'and stays one invite');
create temp table asked as select id from public.known_invites;
grant select on asked to authenticated;
select public.known_invite_sent((select id from asked));
select throws_ok($$select * from pg_temp.ask('kim', 'pam@pgtap.test') as t (a uuid, b text, c text, d text, e text, f text, g boolean)$$, 'P0001', 'You already invited them.', 'after that it is already sent');
select throws_ok($$select * from public.prepare_known_invite(pg_temp.person('kim'), (select id from asked))$$, 'P0001', 'It is too early for a reminder.', 'no reminder on the first day');
select throws_ok($$select * from public.prepare_known_invite(pg_temp.person('ned'), (select id from asked))$$, 'P0001', 'This invite is over.', 'or from another school');
update public.known_invites set emailed_at = now() - interval '4 days';
select is((select remind from public.prepare_known_invite(pg_temp.person('kim'), (select id from asked))), true, 'one after three days');
select public.known_invite_sent((select id from asked));
select throws_ok($$select * from public.prepare_known_invite(pg_temp.person('kim'), (select id from asked))$$, 'P0001', 'It is too early for a reminder.', 'and only one');
set local role authenticated;
select pg_temp.sign_in('kim');
select is(jsonb_array_length(public.my_known_invites()), 1, 'the school sees who it asked');
select pg_temp.sign_in('ned');
select is(public.my_known_invites(), '[]', 'and nobody else does');
select throws_ok($$select public.take_back_known_invite((select id from asked))$$, 'P0001', 'There is no such invite.', 'or takes it back');
select pg_temp.sign_in('ana');
select is(public.sub_inviters(pg_temp.pam()) -> 0 ->> 'name', 'Kim School', 'the team sees who asked them');

-- Approved
reset role;
select is((select count(*) from public.matches where known), 0::bigint, 'nothing happens before the team said yes');
update public.subs set status = 'approved' where user_id = pg_temp.person('pam');
create temp table made as select id from public.matches where known;
grant select on made to authenticated;
select is((select count(*) from made), 1::bigint, 'then the invite is there');
select is((select days from public.matches where known), '{mon,thu}'::text[], 'for the days they are free, once each');
set local role authenticated;
select pg_temp.sign_in('kim');
select is(pg_temp.of((select id from made)), null, 'the school is not told that they are here');
select is(jsonb_array_length(public.my_known_invites()), 1, 'it still says invited');
select unalike(public.see_sub(pg_temp.pam())::text, '%"status": "invited"%', 'and search does not give it away');
select pg_temp.sign_in('pam');
select is(pg_temp.of((select id from made)) ->> 'status', 'invited', 'the sub sees the invite');
select is((pg_temp.of((select id from made)) ->> 'known')::boolean, true, 'from someone they know');
select lives_ok($$select public.answer_invite((select id from made), true)$$, 'and says yes');
select pg_temp.sign_in('kim');
select is(pg_temp.of((select id from made)) ->> 'status', 'talking', 'now the school sees them');
select is(pg_temp.of((select id from made)) -> 'check' ->> 'company', 'Old Checks', 'with the check it already had');
select is(public.my_known_invites(), '[]', 'and no longer as an invite');
select throws_ok($$select public.take_back_known_invite((select id from asked))$$, 'P0001', 'They already answered.', 'it is too late to take it back');
select throws_ok($$select public.join_bench((select id from made))$$, 'P0001', 'Something changed. That step is not open.', 'the papers still count');
select public.set_hire_step((select id from made), step, true) from unnest(array['list', 'papers', 'pay']) as step;
select lives_ok($$select public.join_bench((select id from made))$$, 'and then they are on the bench, without an interview or a visit');

-- Someone who is here already, and has no check
reset role;
update public.matches set status = 'ended', ended_by = 'school', ended_at = now() where id = (select id from made);
delete from public.known_invites;
select lives_ok($$select * from pg_temp.ask('ned', 'pam@pgtap.test') as t (a uuid, b text, c text, d text, e text, f text, g boolean)$$, 'another school knows Pam too');
truncate made;
insert into made select id from public.matches where known and status = 'invited';
select is((select count(*) from made), 1::bigint, 'who is approved, so it is there at once');
set local role authenticated;
select pg_temp.sign_in('pam');
select public.answer_invite((select id from made), true);
select pg_temp.sign_in('ned');
select throws_ok($$select public.set_hire_step((select id from made), 'list', true)$$, 'P0001', 'Something changed. That step is not open.', 'nobody gets past the check');
select throws_ok($$select public.join_bench((select id from made))$$, 'P0001', 'Something changed. That step is not open.', 'or onto the bench');
select lives_ok($$select public.save_check((select id from made), 'Clear Checks', pg_temp.today())$$, 'which is open right away');

-- Found in search while the email is still open
reset role;
update public.matches set status = 'ended', ended_by = 'team', ended_at = now(), invited_at = now() - interval '40 days' where sub_id = pg_temp.pam();
delete from public.known_invites;
select lives_ok($$select * from pg_temp.ask('kim', 'pam@pgtap.test') as t (a uuid, b text, c text, d text, e text, f text, g boolean)$$, 'Kim adds Pam by email');
set local role authenticated;
select pg_temp.sign_in('kim');
select lives_ok($$select public.send_invite(pg_temp.pam(), '{mon}', '{planned}', 'Hi Pam!', 25)$$, 'and then finds a Pam in search');
select pg_temp.sign_in('pam');
select is((select count(*) from jsonb_array_elements(public.my_matches()) as one where one ->> 'status' = 'invited'), 1::bigint, 'who gets one invite, not two');

-- Taking it back
reset role;
select lives_ok($$select * from pg_temp.ask('kim', 'new@pgtap.test', 'New Person') as t (a uuid, b text, c text, d text, e text, f text, g boolean)$$, 'someone new');
truncate asked;
insert into asked select id from public.known_invites where email = 'new@pgtap.test';
set local role authenticated;
select pg_temp.sign_in('kim');
select lives_ok($$select public.take_back_known_invite((select id from asked))$$, 'the school takes it back');
select lives_ok($$select public.take_back_known_invite((select id from asked))$$, 'twice is fine');
reset role;
select lives_ok($$select * from pg_temp.ask('kim', 'new@pgtap.test', 'New Person') as t (a uuid, b text, c text, d text, e text, f text, g boolean)$$, 'and may ask once more');
update public.known_invites set ended_at = now() where email = 'new@pgtap.test';
select throws_ok($$select * from pg_temp.ask('kim', 'new@pgtap.test', 'New Person') as t (a uuid, b text, c text, d text, e text, f text, g boolean)$$, 'P0001', 'You asked them not long ago.', 'and not again after that');

-- Leaving the bench
update public.matches set paused_at = now(), school_note = 'Private' where id = pg_temp.lee();
set local role authenticated;
select pg_temp.sign_in('kim');
select lives_ok($$select public.end_match(pg_temp.lee())$$, 'the school takes Lee off');
select throws_ok($$select public.pause_sub(pg_temp.lee(), true)$$, 'P0001', 'This one is closed.', 'and nothing changes after that');
select is(pg_temp.of(pg_temp.sam()) -> 'bench' -> 'order', '{"mon": 2}'::jsonb, 'the rest keep their places');
reset role;
select results_eq($$select paused_at, school_note from public.matches where id = pg_temp.lee()$$, $$values (null::timestamptz, null::text)$$, 'what the school kept about them is gone');

-- The team
set local role authenticated;
select throws_ok($$select public.school_bench(gen_random_uuid())$$, '42501', null, 'only the team counts a bench');
select throws_ok($$select public.sub_inviters(gen_random_uuid())$$, '42501', null, 'or sees who asked a sub');
select pg_temp.sign_in('ana');
select is((public.school_bench((select id from public.schools where name = 'Kim School')) ->> 'subs')::integer, 1, 'the team sees one on the bench');

-- Deleting an account
reset role;
insert into public.match_reports (match_id, side, reason, note) values (pg_temp.sam(), 'school', 'unsafe', 'Keep this');
insert into storage.objects (bucket_id, name) values ('sub-documents', pg_temp.person('sam') || '/selfie.jpg'), ('sub-documents', pg_temp.person('lee') || '/selfie.jpg');
select results_eq($$select bucket, path from public.prepare_account_deletion(pg_temp.person('sam'))$$,
  $$values ('sub-documents', pg_temp.person('sam') || '/selfie.jpg')$$, 'only their own files go');
select lives_ok($$select * from public.prepare_account_deletion(pg_temp.person('sam'))$$, 'twice is fine');
select lives_ok($$delete from auth.users where id = pg_temp.person('sam')$$, 'and then the account');
select is((select count(*) from public.matches where id = pg_temp.sam()), 0::bigint, 'with everything in it');
select is((select report ->> 'note' from private.kept_reports), 'Keep this', 'but never a report the team has not read');

select * from finish();
rollback;
