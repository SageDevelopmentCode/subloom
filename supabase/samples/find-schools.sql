-- Schools that let subs find them, to try "Schools near me" with. Run find-a-sub.sql first, then this, only on
-- your own computer:
--
--   docker exec -i supabase_db_subloom psql -U postgres < supabase/samples/find-schools.sql
--
-- Sign in as sam@find.test to look for a school, and as school@find.test to answer. Dana is asking Oak Street
-- already, and Willow Creek wants Sam. It has been a while since Sam said the week is right.
-- Oak Street also invited lee@find.test by email. Sign up as a sub with that address to see the welcome.
-- Run it again to start over. Oak Street's bench and chats start over too.
begin;

do $$
begin
  if exists (select 1 from auth.users where email !~ '(\.test|@example\.com)$') then
    raise exception 'There are real people in this database. Nothing was added.';
  end if;
  if not exists (select 1 from auth.users where email = 'sam@find.test') then
    raise exception 'Run find-a-sub.sql first. Nothing was added.';
  end if;
end;
$$;

delete from auth.users where email like '%@near.find.test' or email = 'lee@find.test';
delete from public.matches m using public.schools h, auth.users u where h.id = m.school_id and u.id = h.owner_id and u.email = 'school@find.test';
delete from public.known_invites k using public.schools h, auth.users u where h.id = k.school_id and u.id = h.owner_id and u.email = 'school@find.test';
delete from public.bench_requests r using public.subs s, auth.users u where s.id = r.sub_id and u.id = s.user_id and u.email like '%@find.test';
delete from public.sub_days d using public.subs s, auth.users u where s.id = d.sub_id and u.id = s.user_id and u.email like '%@find.test';

create temp table near (name text, school text, person text, zip text, kids text, age_min int, age_max int, styles text[], days text[]) on commit drop;
insert into near values
  ('willow', 'Willow Creek Montessori', 'Ana Flores', '78704', '11-20', 3, 9, '{montessori}', '{thu}'),
  ('juniper', 'Juniper Street Schoolhouse', 'Ben Ito', '78702', '1-10', 5, 12, '{projects,nature}', '{mon,thu,fri}'),
  ('pecan', 'Pecan Grove Learning Pod', 'Rosa Lind', '78745', '1-10', 6, 10, '{faith}', '{tue,wed}'),
  ('barton', 'Barton Hills Classical', 'Joe Marsh', '78746', '41+', 5, 14, '{classical}', '{mon,tue,wed,thu,fri}'),
  ('meadow', 'The Meadow School for Curious Children', 'Lin Zhao', '78751', '21-40', 4, 11, '{projects}', '{fri}');

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new, raw_app_meta_data, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', name || '@near.find.test', now(), now(), now(), '', '', '', '',
  '{"provider": "email", "providers": ["email"]}', '{}' from near;
insert into auth.identities (user_id, provider_id, provider, created_at, updated_at, identity_data)
select id, id::text, 'email', now(), now(), jsonb_build_object('sub', id, 'email', email, 'email_verified', true) from auth.users where email like '%@near.find.test';
update public.profiles p set role = 'school', full_name = near.person, phone = '+15125550102'
from auth.users u, near where u.id = p.id and u.email = near.name || '@near.find.test';
insert into public.schools (owner_id, name, street, city, state, zip, kid_count, age_min, age_max, teaching_styles, status, submitted_at)
select u.id, n.school, '5 Creek Road', 'Austin', 'TX', n.zip, n.kids, n.age_min, n.age_max, n.styles, 'approved', now()
from near n join auth.users u on u.email = n.name || '@near.find.test';

insert into public.school_openings (school_id, days, on_at)
select h.id, n.days, now() from near n join auth.users u on u.email = n.name || '@near.find.test' join public.schools h on h.owner_id = u.id
union all
select h.id, '{thu,fri}', now() from public.schools h join auth.users u on u.id = h.owner_id where u.email = 'school@find.test'
on conflict (school_id) do update set days = excluded.days, on_at = excluded.on_at;

update public.subs s set paused_at = null, week_confirmed_at = now() - case when u.email = 'sam@find.test' then interval '20 days' else interval '1 day' end
from auth.users u where u.id = s.user_id and u.email like '%@find.test';

insert into public.bench_requests (school_id, sub_id, days, hourly_rate, created_at, expires_at)
select h.id, s.id, '{thu,fri}', s.hourly_rate, now() - interval '1 day', now() + interval '6 days'
from public.schools h join auth.users hu on hu.id = h.owner_id, public.subs s join auth.users su on su.id = s.user_id
where hu.email = 'school@find.test' and su.email = 'dana@find.test';

insert into public.matches (school_id, sub_id, days, reasons, message, hourly_rate, status)
select h.id, s.id, '{thu}', '{same_day}', 'Hi Sam! We follow Montessori. Could you be our Thursday sub?', s.hourly_rate, 'invited'
from public.schools h join auth.users hu on hu.id = h.owner_id, public.subs s join auth.users su on su.id = s.user_id
where hu.email = 'willow@near.find.test' and su.email = 'sam@find.test';

insert into public.known_invites (school_id, name, email, knows, emailed_at)
select h.id, 'Lee Moreno', 'lee@find.test', 'worked_here', now() from public.schools h join auth.users u on u.id = h.owner_id where u.email = 'school@find.test';

commit;
