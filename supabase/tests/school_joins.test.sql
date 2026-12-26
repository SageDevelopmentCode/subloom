-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

-- Two owners: Kim (a...) and Lee (b...). Everything rolls back at the end.
-- Their addresses are only used here, so accounts made while trying the app never clash.
insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'kim@pgtap.test', 'authenticated', 'authenticated'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'lee@pgtap.test', 'authenticated', 'authenticated');

create function pg_temp.sign_in(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
-- The storage service does this after a file lands.
create function pg_temp.put_file(file text) returns void language sql as $$
  insert into storage.objects (bucket_id, name) values ('school-documents', file);
$$;

select is((select count(*)::int from public.profiles where id::text ~ '^(a{8}|b{8})'), 2, 'every new account gets a profile');

-- Signed out
set local role anon;
select throws_ok('select * from public.profiles', '42501', null, 'signed out: cannot read profiles');
select throws_ok('select * from public.schools', '42501', null, 'signed out: cannot read schools');
select throws_ok('select * from public.school_documents', '42501', null, 'signed out: cannot read papers');
select throws_ok('select * from public.documents_to_purge()', '42501', null, 'signed out: cannot list files to delete');
reset role;

-- Lee starts a school with a paper
select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
insert into public.schools (name) values ('Lee School');
select pg_temp.put_file('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/id_front-1.jpg');
insert into public.school_documents (school_id, kind, path)
  select id, 'id_front', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/id_front-1.jpg' from public.schools;
insert into public.school_helpers (school_id, name, email) select id, 'Sam', 'sam@example.com' from public.schools;
reset role;
create temp table lee as select id from public.schools where owner_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
grant select on lee to authenticated;

-- Kim can't see or touch any of it
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select is((select count(*)::int from public.profiles), 1, 'reads only their own profile');
select is_empty('select * from public.schools', 'cannot read another school');
select is_empty('select * from public.school_documents', 'cannot read another school''s papers');
select is_empty('select * from public.school_helpers', 'cannot read another school''s helpers');
select is_empty($$select * from storage.objects where bucket_id = 'school-documents'$$, 'cannot read another school''s files');
select is_empty($$update public.schools set name = 'Mine now' returning id$$, 'cannot change another school');
select is_empty('delete from public.school_documents returning id', 'cannot delete another school''s papers');
select throws_ok(
  $$insert into public.school_helpers (school_id, name, email) select id, 'Kim', 'kim@example.com' from lee$$,
  '42501', null, 'cannot add a helper to another school');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('school-documents', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/x.jpg')$$,
  '42501', null, 'cannot upload into another folder');
select throws_ok($$insert into public.schools (owner_id) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')$$,
  '42501', null, 'cannot open a school for someone else');
select throws_ok($$insert into public.schools (status) values ('approved')$$, '42501', null, 'cannot start out approved');

-- Kim fills it in
insert into public.schools (name) values ('Kim School');
select throws_ok(
  $$insert into public.school_documents (school_id, kind, path)
    select id, 'proof', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/id_front-1.jpg' from public.schools$$,
  '42501', null, 'cannot point a paper at another person''s file');
select throws_ok($$update public.schools set status = 'approved'$$, 'P0001', 'Only the team can do that.', 'cannot approve themselves');
select throws_ok($$update public.schools set status_note = 'ok'$$, '42501', null, 'cannot write the team''s note');
select throws_ok($$update public.schools set status = 'in_review'$$, 'P0001', 'Step 1 is not finished.', 'cannot send before step 1');

update public.profiles set full_name = 'Kim Alvarez', phone = '+15550100142', terms_accepted_at = now(), role = 'school';
update public.schools set street = '12 Oak St', city = 'Austin', state = 'TX', kid_count = '11-20', age_min = 4, age_max = 11, teaching_styles = '{projects}';
select throws_ok($$update public.schools set zip = '7870'$$, '23514', null, 'a ZIP code has 5 digits');
select throws_ok($$update public.schools set status = 'in_review'$$, 'P0001', 'Step 2 is not finished.', 'an address needs its ZIP code');
update public.schools set zip = '78701', street2 = 'Suite 4';
select results_eq('select street, street2, city, state, zip from public.schools', $$values ('12 Oak St', 'Suite 4', 'Austin', 'TX', '78701')$$, 'an owner can fill in every part of the address');
update public.schools set proof_type = 'registration';
insert into public.school_documents (school_id, kind, path)
  select id, 'proof', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/proof-1.pdf' from public.schools;
select throws_ok($$update public.schools set status = 'in_review'$$, 'P0001', 'Step 3 is not finished.', 'a paper without its file does not count');
select pg_temp.put_file('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/proof-1.pdf');
update public.schools set owner_role = 'owner', id_photo_consent_at = now();
select pg_temp.put_file('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/' || k || '-1.jpg') from unnest(array['id_front', 'selfie']) k;
insert into public.school_documents (school_id, kind, path)
  select id, k, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/' || k || '-1.jpg' from public.schools, unnest(array['id_front', 'selfie']) k;
select throws_ok($$update public.schools set status = 'in_review'$$, 'P0001', 'Step 4 is not finished.', 'a licence needs its back');
update public.schools set id_has_back = false;
select throws_ok($$update public.schools set status = 'in_review'$$, 'P0001', 'Step 5 is not finished.', 'a passport does not');

-- Outside Texas
update public.schools set state = 'OK';
update public.schools set status = 'in_review';
select is((select status from public.schools), 'waitlist', 'another state joins the waitlist');
update public.schools set status = 'draft';
select is((select status from public.schools), 'draft', 'and can leave it to change an answer');

-- Texas
update public.schools set state = 'TX', accreditation = 'no', hiring_terms_accepted_at = now();
update public.schools set status = 'in_review';
select results_eq('select status, submitted_at is not null from public.schools', $$values ('in_review', true)$$, 'a finished school is sent');

-- Locked while the team looks
select throws_ok($$update public.schools set name = 'Other'$$, 'P0001', null, 'cannot change a sent school');
select throws_ok($$update public.schools set status = 'approved'$$, 'P0001', null, 'cannot approve a sent school');
select throws_ok($$update public.profiles set full_name = 'Someone Else'$$, 'P0001', null, 'cannot change the name on a sent school');
select is_empty('delete from public.school_documents returning id', 'cannot remove a sent paper');
update public.schools set status = 'draft', name = 'Sneaky';
select is((select name from public.schools), 'Kim School', 'taking it back changes nothing else');
update public.schools set status = 'in_review';
reset role;

-- The team decides
update public.schools set status = 'approved' where name = 'Kim School';
select ok((select reviewed_at is not null from public.schools where name = 'Kim School'), 'the decision is dated');
select results_eq(
  $$select kind, (delete_after - now())::text from public.school_documents d join public.schools s on s.id = d.school_id
    where s.name = 'Kim School' order by kind$$,
  $$values ('id_front', '7 days'), ('proof', '30 days'), ('selfie', '7 days')$$, 'files get a delete date');
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select throws_ok($$update public.schools set status = 'draft'$$, 'P0001', null, 'an approved school cannot be reopened by its owner');
reset role;

-- Deleting on time
select is_empty($$select 1 from public.documents_to_purge() where path ~ '^a{8}'$$, 'nothing is due yet');
update public.school_documents set delete_after = now() - interval '1 minute' where path ~ '^a{8}.*(id_front|selfie)';
select is((select count(*)::int from public.documents_to_purge() where path ~ '^a{8}' and not forget), 2, 'due photos are listed');

select * from finish();
rollback;
