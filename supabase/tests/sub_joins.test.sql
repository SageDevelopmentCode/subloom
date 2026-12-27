-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Sam (a...) and Lee (b...) want to sub. Ana (c...) is on the team. Kim (d...) runs an approved school.
insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'sam@pgtap.test', 'authenticated', 'authenticated'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'lee@pgtap.test', 'authenticated', 'authenticated'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'ana@pgtap.test', 'authenticated', 'authenticated'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'kim@pgtap.test', 'authenticated', 'authenticated');
insert into public.admins (user_id) values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
insert into public.schools (owner_id, name, state, status) values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'Kim School', 'TX', 'approved');
update public.profiles set role = 'school', full_name = 'Kim Alvarez' where id::text ~ '^d{8}';

create function pg_temp.sign_in(who uuid, aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated', 'aal', aal)::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
create function pg_temp.put_file(file text) returns void language sql as $$
  insert into storage.objects (bucket_id, name) values ('sub-documents', file);
$$;

delete from net.http_request_queue;
delete from vault.secrets where name in ('DISCORD_SIGNUPS_WEBHOOK_URL', 'DISCORD_ERRORS_WEBHOOK_URL', 'admin_url');
select vault.create_secret('http://signups.test/hook', 'DISCORD_SIGNUPS_WEBHOOK_URL');
create view pg_temp.posts as
  select url, convert_from(body, 'UTF8')::jsonb -> 'embeds' -> 0 as embed from net.http_request_queue;
create function pg_temp.field(embed jsonb, wanted text) returns text language sql as $$
  select one ->> 'value' from jsonb_array_elements(embed -> 'fields') one where one ->> 'name' = wanted;
$$;

-- ZIP codes
select results_eq(
  $$select private.zip_state(z) from unnest(array['78701', '79901', '88510', '73301', '73102', '10001', '02139', '05501', '90210', '00901', '00000', '99950']) with ordinality as t(z, n) order by n$$,
  $$values ('TX'), ('TX'), ('TX'), ('TX'), ('OK'), ('NY'), ('MA'), ('MA'), ('CA'), ('PR'), (null), ('AK')$$,
  'a ZIP code gives its state, and null when there is none');

-- Signed out
set local role anon;
select throws_ok('select * from public.subs', '42501', null, 'signed out: cannot read subs');
select throws_ok('select * from public.sub_references', '42501', null, 'signed out: cannot read references');
select throws_ok('select * from public.sub_documents', '42501', null, 'signed out: cannot read photos');
select throws_ok('select * from public.documents_to_purge()', '42501', null, 'signed out: cannot list files to delete');
select throws_ok($$select public.sub_email(gen_random_uuid())$$, '42501', null, 'signed out: cannot look up an email');
reset role;

-- Lee starts
select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
insert into public.subs (zip) values ('78702');
insert into public.sub_references (sub_id, position, name, email, relationship) select id, 1, 'Dana', 'dana@pgtap.test', 'boss' from public.subs;
select pg_temp.put_file('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/selfie-1.jpg');
insert into public.sub_documents (sub_id, kind, path) select id, 'selfie', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/selfie-1.jpg' from public.subs;
reset role;
create temp table lee as select id from public.subs where user_id::text ~ '^b{8}';
grant select on lee to authenticated;

-- Another sub, and an approved school, see and touch none of it
select pg_temp.sign_in('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'aal2');
select is_empty('select * from public.subs', 'a school cannot read subs');
select is_empty('select * from public.sub_references', 'a school cannot read references');
select is_empty('select * from public.sub_documents', 'a school cannot read ID photos');
select is_empty($$select * from storage.objects where bucket_id = 'sub-documents'$$, 'a school cannot open ID photos');
select is((select count(*)::int from public.profiles), 1, 'a school cannot read a sub''s name or phone');
select throws_ok($$update public.profiles set role = 'sub'$$, 'P0001', null, 'an approved school cannot turn into a sub');
reset role;
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select is_empty('select * from public.subs', 'a sub cannot read another sub');
select is_empty('select * from public.sub_references', 'or their references');
select is_empty('select * from public.sub_documents', 'or their photos');
select is_empty($$update public.subs set zip = '78701' returning id$$, 'or change them');
select is_empty('delete from public.sub_documents returning id', 'or delete their photos');
select throws_ok(
  $$insert into public.sub_references (sub_id, position, name, email, relationship) select id, 2, 'X', 'x@pgtap.test', 'boss' from lee$$,
  '42501', null, 'or add a reference for them');
select throws_ok($$select pg_temp.put_file('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/x.jpg')$$, '42501', null, 'or upload into their folder');
select throws_ok($$insert into public.subs (user_id) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')$$, '42501', null, 'or sign up for them');
select throws_ok($$insert into public.subs (status) values ('approved')$$, '42501', null, 'cannot start out approved');
select throws_ok($$insert into public.subs (state) values ('TX')$$, '42501', null, 'cannot pick a state');

-- Sam fills it in
insert into public.subs (zip) values ('78701');
select is((select state from public.subs), 'TX', 'the state comes from the ZIP code');
select throws_ok($$update public.subs set status = 'approved'$$, 'P0001', 'Only the team can do that.', 'cannot approve themselves');
select throws_ok($$update public.subs set status_note = 'ok'$$, '42501', null, 'cannot write the team''s note');
select throws_ok($$update public.subs set status = 'in_review'$$, 'P0001', 'Step 1 is not finished.', 'step 1 comes first');
update public.profiles set full_name = 'Sam Lee', phone = '+15550100177', role = 'sub';
update public.subs set terms_accepted_at = now();
select throws_ok($$update public.subs set status = 'in_review'$$, 'P0001', 'Step 1 is not finished.', 'they have to be an adult');
update public.subs set adult_confirmed_at = now();
select throws_ok($$update public.subs set status = 'in_review'$$, 'P0001', 'Step 2 is not finished.', 'then step 2');
select throws_ok($$update public.subs set training = '{none,cpr}'$$, '23514', null, 'no training and CPR cannot both be true');
update public.subs set experience = '{teacher}', age_groups = '{6-7,8-10}', training = '{none}';
select throws_ok($$update public.subs set status = 'in_review'$$, 'P0001', 'Step 3 is not finished.', 'then step 3');
select throws_ok($$update public.subs set hourly_rate = 9$$, '23514', null, 'a rate has a lowest');
select throws_ok($$update public.subs set free_mornings = '{sat}'$$, '23514', null, 'only school days');
update public.subs set miles = 10, hourly_rate = 25, early_alerts = false;
select throws_ok($$update public.subs set status = 'in_review'$$, 'P0001', 'Step 3 is not finished.', 'they have to be free some time');
update public.subs set free_afternoons = '{mon}';
select throws_ok($$update public.subs set status = 'in_review'$$, 'P0001', 'Step 4 is not finished.', 'then step 4');
update public.subs set zip = '73102';
update public.subs set status = 'in_review';
select is((select status from public.subs), 'waitlist', 'outside Texas nobody has to send an ID or references');
update public.subs set status = 'draft';
update public.subs set zip = '00000';
select throws_ok($$update public.subs set status = 'in_review'$$, 'P0001', 'Step 1 is not finished.', 'a ZIP code nobody has does not count');
update public.subs set zip = '78701';
reset role;
delete from net.http_request_queue;
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

-- References
select throws_ok(
  $$insert into public.sub_references (sub_id, position, name, email, relationship) select id, 1, 'Me', 'sam@pgtap.test', 'boss' from public.subs$$,
  'P0001', 'A reference has to be someone else.', 'cannot vouch for themselves');
insert into public.sub_references (sub_id, position, name, email, relationship) select id, 1, 'Dana', 'dana@pgtap.test', 'boss' from public.subs;
select throws_ok($$update public.subs set status = 'in_review'$$, 'P0001', 'Step 4 is not finished.', 'one reference is not enough');
select throws_ok(
  $$insert into public.sub_references (sub_id, position, name, email, relationship) select id, 2, 'Dana B', 'dana@pgtap.test', 'boss' from public.subs$$,
  '23505', null, 'the same person cannot count twice');
insert into public.sub_references (sub_id, position, name, email, relationship) select id, 2, 'Pat', 'pat@pgtap.test', 'parent' from public.subs;
select lives_ok(
  $$insert into public.sub_references (sub_id, position, name, email, relationship) select id, 2, 'Pat Q', 'pat@pgtap.test', 'parent' from public.subs
    on conflict (sub_id, position) do update set sub_id = excluded.sub_id, position = excluded.position, name = excluded.name, email = excluded.email, relationship = excluded.relationship$$,
  'a reference can be saved over');
select throws_ok($$update public.sub_references set heard_at = now()$$, '42501', null, 'cannot say a reference answered');

-- Photos
update public.subs set id_photo_consent_at = now();
select throws_ok(
  $$insert into public.sub_documents (sub_id, kind, path) select id, 'selfie', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/selfie-1.jpg' from public.subs$$,
  '42501', null, 'cannot use another person''s photo');
insert into public.sub_documents (sub_id, kind, path)
  select id, k, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/' || k || '-1.jpg' from public.subs, unnest(array['id_front', 'selfie']) k;
select throws_ok($$update public.subs set status = 'in_review'$$, 'P0001', 'Step 5 is not finished.', 'a photo without its file does not count');
select pg_temp.put_file('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/' || k || '-1.jpg') from unnest(array['id_front', 'selfie']) k;
select throws_ok($$update public.subs set status = 'in_review'$$, 'P0001', 'Step 5 is not finished.', 'a license needs its back');
update public.subs set id_has_back = false;

-- Outside Texas
update public.subs set zip = '73102';
update public.subs set status = 'in_review';
select results_eq('select status, state from public.subs', $$values ('waitlist', 'OK')$$, 'another state joins the waitlist');
reset role;
select is((select embed ->> 'title' from pg_temp.posts), 'New sub on the waitlist', 'and the team hears about it');
delete from net.http_request_queue;
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
update public.subs set status = 'draft';
update public.subs set zip = '78701';

-- Texas
update public.subs set status = 'in_review';
select results_eq('select status, submitted_at is not null from public.subs', $$values ('in_review', true)$$, 'a finished sub is sent');
select throws_ok($$update public.subs set hourly_rate = 30$$, 'P0001', null, 'cannot change a sent sub');
select throws_ok($$update public.profiles set full_name = 'Someone Else'$$, 'P0001', null, 'cannot change the name on a sent sub');
select throws_ok($$update public.profiles set role = 'school'$$, 'P0001', null, 'cannot change sides once sent');
select is_empty('delete from public.sub_documents returning id', 'cannot remove a sent photo');
select is_empty($$update public.sub_references set name = 'Other' returning id$$, 'cannot change a sent reference');
reset role;
create temp table sam as select id, submitted_at from public.subs where user_id::text ~ '^a{8}';
grant select on sam to authenticated;
select is((select count(*)::int from pg_temp.posts), 1, 'sending posts once');
select is((select url from pg_temp.posts), 'http://signups.test/hook', 'to the sign-ups channel');
select is((select embed ->> 'title' from pg_temp.posts), 'New sub to review', 'as a new sub');
select is((select embed ->> 'description' from pg_temp.posts), 'http://localhost:3000/subs/' || (select id from sam), 'with a link to review it');
select is((select pg_temp.field(embed, 'Sub') from pg_temp.posts), 'Sam Lee', 'with their name');
select is((select pg_temp.field(embed, 'Email') from pg_temp.posts), 'sam@pgtap.test', 'their email');
select is((select pg_temp.field(embed, 'Phone') from pg_temp.posts), '+15550100177', 'and their phone');
delete from net.http_request_queue;

-- Nobody but an admin with their authenticator can answer
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'aal2');
select throws_ok($$select public.review_sub(id, submitted_at, 'approved') from sam$$, '42501', null, 'a sub cannot approve themselves');
select throws_ok($$select public.sub_email(id) from lee$$, '42501', null, 'a sub cannot look up an email');
select throws_ok($$select public.record_reference(id, email, 'good') from public.sub_references$$, '42501', null, 'a sub cannot answer for a reference');
reset role;
select pg_temp.sign_in('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
select is_empty('select * from public.subs', 'without the authenticator: no subs');
select is_empty('select * from public.sub_references', 'without the authenticator: no references');
select throws_ok($$select public.review_sub(id, submitted_at, 'approved') from sam$$, '42501', null, 'without the authenticator: no reviewing');
reset role;

-- The admin
select pg_temp.sign_in('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aal2');
select is((select count(*)::int from public.subs where user_id::text ~ '^(a{8}|b{8})'), 2, 'an admin sees every sub');
select is((select count(*)::int from public.sub_documents where sub_id = (select id from sam)), 2, 'and photos that were sent');
select is((select count(*)::int from storage.objects where name ~ '^a{8}'), 2, 'and can open them');
select is_empty($$select * from public.sub_documents where sub_id = (select id from lee)$$, 'photos of a draft stay hidden');
select is_empty($$select * from storage.objects where name ~ '^b{8}'$$, 'and so do their files');
select is(public.sub_email((select id from sam)), 'sam@pgtap.test', 'an admin can look up the email');
select is_empty($$update public.subs set status = 'approved' returning id$$, 'an admin cannot change a sub directly');
select throws_ok($$select public.review_sub(id, submitted_at - interval '1 minute', 'approved') from sam$$, 'P0001', 'This sub changed since you opened it.', 'cannot decide on answers that were sent again');
select throws_ok($$select public.review_sub(id, null, 'approved') from lee$$, 'P0001', null, 'cannot decide on a draft');

-- What references said
select throws_ok(
  $$select public.record_reference(id, 'other@pgtap.test', 'good') from public.sub_references where email = 'dana@pgtap.test' and sub_id = (select id from sam)$$,
  'P0001', 'This reference changed since you opened it.', 'cannot record an answer for someone else');
select lives_ok($$select public.record_reference(id, email, 'good', 'Lovely with kids') from public.sub_references where email = 'dana@pgtap.test' and sub_id = (select id from sam)$$, 'an admin can record an answer');
select public.record_reference(id, email, 'no_answer') from public.sub_references where email = 'pat@pgtap.test';
select results_eq(
  $$select email, heard_at is not null from public.sub_references where sub_id = (select id from sam) order by position$$,
  $$values ('dana@pgtap.test', true), ('pat@pgtap.test', false)$$, 'only an answer counts as heard');

-- Asking for more, then sent again
select lives_ok($$select public.review_sub(id, submitted_at, 'needs_more', 'New selfie please') from sam$$, 'an admin can ask for more');
reset role;
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select is((select status_note from public.subs), 'New selfie please', 'the sub gets the message');
select is_empty('select * from public.sub_reviews', 'but not the review');
select is_empty('select * from public.sub_reference_notes', 'or what a reference said');
update public.sub_references set email = 'new@pgtap.test' where email = 'dana@pgtap.test';
select is((select heard_at from public.sub_references where position = 1), null, 'a new person has not answered yet');
reset role;
select is_empty($$select * from public.sub_reference_notes n join public.sub_references r on r.id = n.reference_id where r.email = 'new@pgtap.test'$$, 'and the old answer is gone');
select is_empty('select * from pg_temp.posts', 'none of that posts');
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
update public.subs set status = 'in_review';
reset role;
select is((select embed ->> 'title' from pg_temp.posts), 'Sub sent again', 'a sub that was answered before says so');
update sam set submitted_at = (select submitted_at from public.subs where id = sam.id);

-- Approved, then a reference raises a concern
select pg_temp.sign_in('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aal2');
select lives_ok($$select public.review_sub(id, submitted_at, 'approved') from sam$$, 'an admin can approve');
reset role;
select is((select array_agg((delete_after - now())::text) from public.sub_documents where sub_id = (select id from sam)), array['7 days', '7 days'], 'photos go within 7 days');
update public.sub_documents set delete_after = now() + interval '1 day' where sub_id = (select id from sam);
select pg_temp.sign_in('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aal2');
select throws_ok($$select public.review_sub(id, submitted_at, 'needs_more', 'x') from sam$$, 'P0001', null, 'an approved sub cannot be asked for more');
select lives_ok($$select public.review_sub(id, submitted_at, 'declined', 'A reference raised a concern') from sam$$, 'but the approval can be taken away');
reset role;
select is((select array_agg(distinct (delete_after - now())::text) from public.sub_documents where sub_id = (select id from sam)), array['1 day'], 'and photos never stay longer for it');
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select throws_ok($$update public.subs set status = 'in_review'$$, 'P0001', null, 'a declined sub cannot send it again on their own');
reset role;
select pg_temp.sign_in('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aal2');
select lives_ok($$select public.review_sub(id, submitted_at, 'needs_more', 'Try again') from sam$$, 'until the team lets them');
reset role;
select is((select count(*)::int from public.sub_documents where sub_id = (select id from sam) and delete_after is not null), 0, 'and their photos are kept again');

-- Deleting on time
select is_empty($$select 1 from public.documents_to_purge() where path ~ '^a{8}'$$, 'nothing is due yet');
update public.sub_documents set delete_after = now() - interval '1 minute' where sub_id = (select id from sam);
select results_eq(
  $$select bucket, count(*)::int from public.documents_to_purge() where path ~ '^a{8}' and not forget group by 1$$,
  $$values ('sub-documents', 2)$$, 'due photos are listed with their bucket');
select pg_temp.put_file('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/lost.jpg');
update storage.objects set created_at = now() - interval '2 days' where name ~ 'b{12}/lost';
select results_eq(
  $$select document_id, forget from public.documents_to_purge() where path ~ 'b{12}/lost'$$,
  $$values (null::uuid, true)$$, 'and so are files nothing points to');

update public.sub_documents set delete_after = null, uploaded_at = now() - interval '31 days' where sub_id = (select id from sam);
alter table public.subs disable trigger user;
update public.subs set status = 'waitlist', updated_at = now() - interval '31 days' where id = (select id from sam);
select is((select count(*)::int from public.documents_to_purge() where path ~ '^a{8}' and forget), 2, 'photos do not wait on the waitlist for ever');
update public.subs set status = 'needs_more', updated_at = now() where id = (select id from sam);
alter table public.subs enable trigger user;

-- A broken alert never stops anyone
create or replace function private.post_to_discord(secret_name text, payload jsonb) returns void language plpgsql as $$ begin raise exception 'down'; end; $$;
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
update public.subs set status = 'in_review';
select is((select status from public.subs), 'in_review', 'a sub is sent even when the alert fails');
reset role;

select * from finish();
rollback;
