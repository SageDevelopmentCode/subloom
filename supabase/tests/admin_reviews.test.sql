-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

-- Kim (a...) and Lee (b...) own schools. Ana (c...) is on the team.
insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'kim@pgtap.test', 'authenticated', 'authenticated'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'lee@pgtap.test', 'authenticated', 'authenticated'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'ana@pgtap.test', 'authenticated', 'authenticated');
insert into public.admins (user_id) values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc');

create function pg_temp.sign_in(who uuid, aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated', 'aal', aal)::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

update public.profiles set full_name = 'Kim Alvarez', phone = '+15550100142' where id::text ~ '^a{8}';
insert into public.schools (id, owner_id, name, state, status, submitted_at) values
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Kim School', 'TX', 'in_review', '2026-01-02 10:00:00.123456+00'),
  ('22222222-2222-4222-8222-222222222222', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Lee School', 'TX', 'draft', null);
insert into public.school_documents (school_id, kind, path) values
  ('11111111-1111-4111-8111-111111111111', 'proof', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/proof.pdf'),
  ('11111111-1111-4111-8111-111111111111', 'selfie', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/selfie.jpg'),
  ('22222222-2222-4222-8222-222222222222', 'selfie', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/selfie.jpg');
insert into storage.objects (bucket_id, name) select 'school-documents', path from public.school_documents where path ~ '^(a{8}|b{8})';

create function pg_temp.decide(decision text, message text default null, seen timestamptz default '2026-01-02 10:00:00.123456+00')
returns uuid language sql as $$
  select public.review_school('11111111-1111-4111-8111-111111111111', seen, decision, message, '{blurry}', '{name}', 'note');
$$;

-- Signed out
set local role anon;
select throws_ok('select * from public.admins', '42501', null, 'signed out: cannot list admins');
select throws_ok('select * from public.school_reviews', '42501', null, 'signed out: cannot read reviews');
select throws_ok($$select pg_temp.decide('approved')$$, '42501', null, 'signed out: cannot review');
select throws_ok($$select public.school_owner_email('11111111-1111-4111-8111-111111111111')$$, '42501', null, 'signed out: cannot look up an email');
reset role;

-- An owner, even with an authenticator of their own
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'aal2');
select is_empty('select * from public.admins', 'an owner cannot list admins');
select throws_ok($$insert into public.admins (user_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')$$, '42501', null, 'an owner cannot make themselves an admin');
select is((select count(*)::int from public.schools), 1, 'an owner still reads only their own school');
select is((select count(*)::int from public.profiles), 1, 'an owner still reads only their own profile');
select throws_ok($$select pg_temp.decide('approved')$$, '42501', null, 'an owner cannot approve themselves');
select throws_ok($$select private.review_school('11111111-1111-4111-8111-111111111111', now(), 'approved', null, '{}', '{}', null)$$, '42501', null, 'not even by calling the inner function');
select throws_ok($$select public.school_owner_email('22222222-2222-4222-8222-222222222222')$$, '42501', null, 'an owner cannot look up an email');
reset role;

-- The admin, with only the email code
select pg_temp.sign_in('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
select is((select count(*)::int from public.admins), 1, 'an admin can see that they are one');
select is_empty('select * from public.schools', 'without the authenticator: no schools');
select is_empty('select * from public.school_documents', 'without the authenticator: no papers');
select is_empty($$select * from storage.objects where bucket_id = 'school-documents'$$, 'without the authenticator: no files');
select is((select count(*)::int from public.profiles), 1, 'without the authenticator: only their own profile');
select throws_ok($$select pg_temp.decide('approved')$$, '42501', null, 'without the authenticator: no reviewing');
reset role;

-- The admin, with both
select pg_temp.sign_in('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aal2');
select is((select count(*)::int from public.schools where id::text ~ '^(1{8}|2{8})'), 2, 'an admin sees every school');
select is((select full_name from public.profiles where id::text ~ '^a{8}'), 'Kim Alvarez', 'an admin sees who owns it');
select is(public.school_owner_email('11111111-1111-4111-8111-111111111111'), 'kim@pgtap.test', 'an admin can look up the email');
select is((select count(*)::int from public.school_documents where school_id::text ~ '^1{8}'), 2, 'an admin sees papers that were sent');
select is((select count(*)::int from storage.objects where name ~ '^a{8}'), 2, 'an admin can open files that were sent');
select is_empty($$select * from public.school_documents where school_id::text ~ '^2{8}'$$, 'papers of a draft stay hidden');
select is_empty($$select * from storage.objects where name ~ '^b{8}'$$, 'files of a draft stay hidden');
select is_empty($$update public.schools set status = 'approved' returning id$$, 'an admin cannot change a school directly');
select throws_ok($$insert into public.school_reviews (school_id, decision) values ('11111111-1111-4111-8111-111111111111', 'approved')$$, '42501', null, 'an admin cannot write a review directly');

-- Deciding
select throws_ok($$select pg_temp.decide('approved', null, now())$$, 'P0001', 'This school changed since you opened it.', 'cannot decide on answers that were sent again');
select throws_ok($$select public.review_school('22222222-2222-4222-8222-222222222222', null, 'approved')$$, 'P0001', null, 'cannot decide on a draft');
select throws_ok($$select pg_temp.decide('needs_more', '  ')$$, '23514', null, 'asking for more needs a message');
select throws_ok($$select pg_temp.decide('draft', 'x')$$, '23514', null, 'only the three answers exist');

select lives_ok($$select pg_temp.decide('declined', ' The address differs ')$$, 'an admin can decline');
select results_eq(
  $$select status, status_note, reviewed_at is not null from public.schools where id::text ~ '^1{8}'$$,
  $$values ('declined', 'The address differs', true)$$, 'the owner gets the message, and it is dated');
select is((select count(*)::int from public.school_documents where school_id::text ~ '^1{8}' and delete_after is not null), 2, 'files get a delete date');
select throws_ok($$select pg_temp.decide('approved')$$, 'P0001', null, 'a declined school cannot jump to approved');
select lives_ok($$select pg_temp.decide('needs_more', 'Send a lease')$$, 'but can be let back in');
reset role;
select is((select count(*)::int from public.school_documents where school_id::text ~ '^1{8}' and delete_after is not null), 0, 'and its files are kept again');

select pg_temp.sign_in('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aal2');
select results_eq(
  $$with sent as (update public.school_reviews set emailed_at = now() where school_id::text ~ '^1{8}' returning 1) select count(*)::int from sent$$,
  $$values (2)$$, 'both answers are on record, and can be marked as emailed');
reset role;

select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select is_empty('select * from public.school_reviews', 'an owner cannot read the team''s reviews');
reset role;

select * from finish();
rollback;
