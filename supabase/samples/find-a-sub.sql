-- A school and nine subs to try "Find subs" with. Only for the database on your own computer:
--
--   docker exec -i supabase_db_subloom psql -U postgres < supabase/samples/find-a-sub.sql
--
-- Sign in as school@find.test (or sam@find.test, and so on). The code shows up at http://127.0.0.1:55324.
-- Run it again to start over.
begin;

do $$
begin
  if exists (select 1 from auth.users where email !~ '(\.test|@example\.com)$') then
    raise exception 'There are real people in this database. Nothing was added.';
  end if;
end;
$$;

delete from auth.users where email like '%@find.test';

create temp table people (
  name text, full_name text, zip text, experience text[], ages text[], training text[], mornings text[], afternoons text[],
  miles int, rate int, great_at text[], hello text, checked text[]
) on commit drop;
insert into people values
  ('sam', 'Sam Rivera', '78704', '{teacher,tutor}', '{6-7,8-10}', '{cpr,first_aid}', '{mon,thu,fri}', '{mon,thu,fri}', 20, 25, '{reading,art}', 'Books, paint and a calm room.', '{certificate,cpr}'),
  ('dana', 'Dana Cole', '78702', '{tutor}', '{3-5,6-7}', '{cpr}', '{thu,fri}', '{thu}', 10, 22, '{music}', 'I bring my ukulele.', '{cpr}'),
  ('omar', 'Omar Haddad', '78745', '{teacher}', '{8-10,11-14}', '{first_aid}', '{mon,tue}', '{mon,tue,wed}', 20, 28, '{math,science}', null, '{degree}'),
  ('june', 'June Park', '78751', '{homeschool}', '{6-7,8-10}', '{none}', '{wed,thu}', '{}', 10, 20, '{outdoors}', 'Happiest outside.', '{}'),
  ('theo', 'Theo Grant', '78757', '{other}', '{8-10,11-14}', '{cpr,first_aid}', '{tue,wed,thu}', '{tue,wed,thu}', 10, 24, '{outdoors,feelings}', null, '{first_aid}'),
  ('ruth', 'Ruth Bennett', '78664', '{teacher}', '{11-14,15+}', '{cpr}', '{mon,tue,wed,thu,fri}', '{}', 20, 32, '{reading,math}', 'Thirty years in a classroom.', '{certificate,degree,cpr}'),
  ('ines', 'Inés Morales', '78613', '{teacher}', '{3-5,6-7}', '{none}', '{thu,fri}', '{thu,fri}', 20, 30, '{languages}', 'Hablo español con los niños.', '{certificate,special_needs}'),
  ('walt', 'Walt Young', '78620', '{homeschool}', '{8-10}', '{none}', '{fri}', '{fri}', 20, 18, '{science}', null, '{}'),
  ('bea', 'Bea Lindqvist-Montgomery', '78701', '{tutor}', '{15+}', '{none}', '{tue}', '{}', 5, 40, '{}', null, '{}');

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new, raw_app_meta_data, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', name || '@find.test', now(), now(), now(), '', '', '', '',
  '{"provider": "email", "providers": ["email"]}', '{}'
from (select name from people union all select 'school' union all select 'new') as everyone;
insert into auth.identities (user_id, provider_id, provider, created_at, updated_at, identity_data)
select id, id::text, 'email', now(), now(), jsonb_build_object('sub', id, 'email', email, 'email_verified', true) from auth.users where email like '%@find.test';

update public.profiles p set role = 'school', full_name = case when u.email like 'new%' then 'Ned Ortiz' else 'Kim Alvarez' end, phone = '+15125550100'
from auth.users u where u.id = p.id and u.email in ('school@find.test', 'new@find.test');
update public.profiles p set role = 'sub', full_name = people.full_name, phone = '+15125550101'
from auth.users u, people where u.id = p.id and u.email = people.name || '@find.test';

insert into public.schools (owner_id, name, street, city, state, zip, kid_count, age_min, age_max, teaching_styles, status, submitted_at)
select id, case when email like 'new%' then 'Wild Fern Forest School' else 'Oak Street School' end, '12 Oak Street', 'Austin', 'TX', '78702', '21-40', 4, 11, '{projects}', 'approved', now()
from auth.users where email in ('school@find.test', 'new@find.test');

insert into public.subs (user_id, zip, experience, age_groups, training, free_mornings, free_afternoons, miles, hourly_rate, early_alerts, great_at, hello, status, submitted_at)
select u.id, p.zip, p.experience, p.ages, p.training, p.mornings, p.afternoons, p.miles, p.rate, false, p.great_at, p.hello, 'approved', now()
from people p join auth.users u on u.email = p.name || '@find.test';
-- Sam has three jobs, one of them with a family. Bea has none yet.
insert into public.sub_places (sub_id, kind, title, place_name, years, age_groups, created_at)
select s.id, job.kind, job.title, job.place, job.years, job.ages::text[], now() - make_interval(mins => job.ago)
from (values
  ('sam', 'classroom', '2nd grade teacher', 'Maple Grove Elementary', '8_plus', '{6-7,8-10}', 3),
  ('sam', 'camp', 'Art camp leader', 'Barton Creek Art Camp', '1_3', '{8-10}', 2),
  ('sam', 'childcare', 'After-school sitter', 'The Nguyen family', '1_3', '{3-5,6-7}', 1),
  ('dana', 'classroom', 'Preschool sub', 'Little Acorns Preschool', '1_3', '{3-5,6-7}', 1),
  ('omar', 'classroom', 'Middle school science', 'Riverbend Middle School', '4_7', '{8-10,11-14}', 1),
  ('june', 'homeschool', 'Homeschool co-op lead', 'Park family co-op', '4_7', '{6-7,8-10}', 1),
  ('theo', 'camp', 'Camp counselor', 'Camp Tall Pines', '1_3', '{8-10,11-14}', 1),
  ('ruth', 'classroom', 'High school English teacher', 'Round Rock East High', '8_plus', '{11-14,15+}', 1),
  ('ines', 'classroom', 'Bilingual kindergarten teacher', 'Escuela Sol', '4_7', '{3-5,6-7}', 1),
  ('walt', 'tutoring', 'Woodshop helper', 'Hill Country Makers', 'under_1', '{8-10}', 1)
) as job (name, kind, title, place, years, ages, ago)
join auth.users u on u.email = job.name || '@find.test' join public.subs s on s.user_id = u.id;
-- Someone from Omar's school vouched.
insert into public.sub_vouches (place_id, name, email, sent_at, vouched_at)
select j.id, 'Pat Lowe', 'pat@find.test', now(), now() from public.sub_places j where j.place_name = 'Riverbend Middle School';
insert into public.sub_credentials (sub_id, kind, title, number, status)
select s.id, kind, case when kind = 'degree' then 'Education' end, case when kind = 'certificate' then '1' end, 'added'
from people p join auth.users u on u.email = p.name || '@find.test' join public.subs s on s.user_id = u.id, unnest(p.checked) kind;
-- A new one never starts out checked, so that takes a second step.
update public.sub_credentials c set status = 'checked' from public.subs s, auth.users u where s.id = c.sub_id and u.id = s.user_id and u.email like '%@find.test';

commit;
