-- A school with a bench of four and two teachers, to try "A teacher is out" with. It stands by itself, so the other
-- samples stay as they are. Only for the database on your own computer:
--
--   docker exec -i supabase_db_subloom psql -U postgres < supabase/samples/cover-a-day.sql
--
-- Sign in as school@day.test on one phone, and as sam@day.test on another. Codes and emails show up at
-- http://127.0.0.1:55324. Run it again to start over.
--
--   Sam    first in line, and up from 5:30. Has a booked day, and a question from Pine Street School.
--   Ruth   second. Up from 5:30.
--   Dana   third. Mornings only.
--   Omar   last. Asked for quiet until 7:00.
--
-- To try the day itself, such as clocking in, run work-a-shift.sql after this one.
--
-- Ms. Rivera has a day plan. Mr. Ortiz has none yet. For one later day everyone passed, so nobody can come.
--
-- Everything goes by the clock of Austin. Asking is quiet from 9 p.m. to 5:30 a.m. To try it at night, move the
-- database's clock, for example twelve hours back, and put it back with the second line:
--
--   create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as $$ select now() - interval '12 hours'; $$;
--   create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as $$ select now(); $$;
begin;

do $$
begin
  if exists (select 1 from auth.users where email !~ '(\.test|@example\.com)$') then
    raise exception 'There are real people in this database. Nothing was added.';
  end if;
end;
$$;

delete from auth.users where email like '%@day.test';

create temp table people (name text, role text, full_name text, zip text, mornings text[], afternoons text[], rate int, early boolean, place int) on commit drop;
insert into people values
  ('school', 'school', 'Kim Alvarez', '78702', null, null, null, null, null),
  ('pine', 'school', 'Lou Park', '78704', null, null, null, null, null),
  ('sam', 'sub', 'Sam Rivera', '78704', '{mon,tue,wed,thu,fri}', '{mon,tue,wed,thu,fri}', 25, true, 1),
  ('ruth', 'sub', 'Ruth Bennett', '78751', '{mon,tue,wed,thu,fri}', '{mon,tue,wed,thu,fri}', 30, true, 2),
  ('dana', 'sub', 'Dana Cole', '78702', '{mon,tue,wed,thu,fri}', '{}', 22, true, 3),
  ('omar', 'sub', 'Omar Haddad', '78745', '{mon,tue,wed,thu,fri}', '{mon,tue,wed,thu,fri}', 28, false, 4);

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new, raw_app_meta_data, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', name || '@day.test', now(), now(), now(), '', '', '', '',
  '{"provider": "email", "providers": ["email"]}', '{}' from people;
insert into auth.identities (user_id, provider_id, provider, created_at, updated_at, identity_data)
select id, id::text, 'email', now(), now(), jsonb_build_object('sub', id, 'email', email, 'email_verified', true) from auth.users where email like '%@day.test';
update public.profiles p set role = people.role, full_name = people.full_name, phone = '+1512555010' || coalesce(people.place, 0)
from auth.users u, people where u.id = p.id and u.email = people.name || '@day.test';

insert into public.schools (owner_id, name, street, city, state, zip, kid_count, age_min, age_max, teaching_styles, status, submitted_at)
select u.id, case p.name when 'pine' then 'Pine Street School' else 'Little Oak School' end, case p.name when 'pine' then '9 Pine Street' else '12 Oak Lane' end,
  'Austin', 'TX', p.zip, '11-20', 4, 9, '{projects}', 'approved', now()
from people p join auth.users u on u.email = p.name || '@day.test' where p.role = 'school';
insert into public.subs (user_id, zip, experience, age_groups, training, free_mornings, free_afternoons, miles, hourly_rate, early_alerts, hello, status, submitted_at)
select u.id, p.zip, '{teacher}', '{3-5,6-7,8-10}', '{cpr}', p.mornings, p.afternoons, 20, p.rate, p.early, 'Calm, kind and on time.', 'approved', now()
from people p join auth.users u on u.email = p.name || '@day.test' where p.role = 'sub';

-- Everyone is on the bench of Little Oak. Sam is also on the one of Pine Street.
insert into public.matches (school_id, sub_id, days, reasons, message, hourly_rate, status, invited_at, answered_at, benched_at, school_seen_at, sub_seen_at,
  check_ordered_at, check_company, check_finished_on, check_saved_at, hire_list_at, hire_papers_at, hire_pay_at)
select h.id, s.id, '{mon,tue,wed,thu,fri}', '{same_day,planned}', 'We would love to have you on our bench.', s.hourly_rate, 'bench',
  now() - interval '60 days', now() - interval '59 days', now() - interval '50 days' + p.place * interval '1 day', now(), now(),
  now() - interval '55 days', 'Clear Checks', current_date - 54, now() - interval '54 days', now() - interval '51 days', now() - interval '51 days', now() - interval '51 days'
from people p join auth.users u on u.email = p.name || '@day.test' join public.subs s on s.user_id = u.id
join public.schools h on h.name = 'Little Oak School' or (h.name = 'Pine Street School' and p.name = 'sam')
join auth.users o on o.id = h.owner_id and o.email like '%@day.test';

insert into public.teachers (school_id, name, room, starts, ends, created_at)
select h.id, t.name, t.room, '08:00', '15:00', now() - t.ago
from (values ('Little Oak School', 'Ms. Rivera', 'Maple Room', interval '2 minutes'), ('Little Oak School', 'Mr. Ortiz', 'Birch Room', interval '1 minute'), ('Pine Street School', 'Ms. Lane', null, interval '1 minute')) as t (school, name, room, ago)
join public.schools h on h.name = t.school join auth.users o on o.id = h.owner_id and o.email like '%@day.test';
insert into public.teacher_plans (teacher_id, steps, arrive, places, emergency)
select t.id, '[{"at": "08:30", "what": "Circle time"}, {"at": "09:00", "what": "Math, workbooks on shelf B"}, {"at": "10:15", "what": "Snack and outside"}, {"at": "11:00", "what": "Reading groups"}, {"at": "12:00", "what": "Lunch"}, {"at": "13:00", "what": "Projects"}]',
  'Side lot. Blue door. Ask for Kim.', 'Keys in the top drawer. First aid kit by the sink.', 'Call 911, then Kim. Meet at the big oak.'
from public.teachers t join public.schools h on h.id = t.school_id join auth.users o on o.id = h.owner_id where o.email = 'school@day.test' and t.name = 'Ms. Rivera';
insert into public.teacher_kids (teacher_id, allergies, pickup)
select p.teacher_id, E'Leo: peanuts, pen in the red bag\nMia: bee stings', E'Leo: Grandma Rosa\nMia: Dad, Tom\nAda: Mom or Aunt Jo'
from public.teacher_plans p join public.teachers t on t.id = p.teacher_id join public.schools h on h.id = t.school_id join auth.users o on o.id = h.owner_id where o.email = 'school@day.test';

-- The next school days after today, in order.
create temp table ahead on commit drop as
select row_number() over (order by d)::int as n, d::date as day
from generate_series((now() at time zone 'America/Chicago')::date + 1, (now() at time zone 'America/Chicago')::date + 14, '1 day') as d where extract(isodow from d) < 6;

-- Asks as the school would, with the functions the app calls.
do $$
declare
  kim uuid := (select id from auth.users where email = 'school@day.test');
  lou uuid := (select id from auth.users where email = 'pine@day.test');
  sam uuid := (select id from auth.users where email = 'sam@day.test');
  rivera uuid := (select t.id from public.teachers t join public.schools h on h.id = t.school_id where h.owner_id = kim and t.name = 'Ms. Rivera');
  lane uuid := (select t.id from public.teachers t join public.schools h on h.id = t.school_id where h.owner_id = lou);
  booked date := (select day from ahead where n = 3);
  nobody date := (select day from ahead where n = 6);
begin
  -- As if it were ten in the morning, so nobody waits for the night to end.
  execute $f$create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as $c$
    select ((now() at time zone 'America/Chicago')::date + time '10:00') at time zone 'America/Chicago'; $c$; $f$;
  perform set_config('request.jwt.claims', json_build_object('sub', kim, 'role', 'authenticated')::text, true);
  perform public.ask_bench(gen_random_uuid(), array[rivera], array[booked], 'day');
  perform public.ask_bench(gen_random_uuid(), array[rivera], array[nobody], 'day');
  perform set_config('request.jwt.claims', json_build_object('sub', sam, 'role', 'authenticated')::text, true);
  perform public.answer_ask((select a.id from public.asks a join public.ask_days d on d.ask_id = a.id join public.shifts x on x.id = d.shift_id join public.subs s on s.id = a.sub_id where s.user_id = sam and x.day = booked), true);
  update public.asks a set status = 'passed', answered_at = now() from public.ask_days d join public.shifts x on x.id = d.shift_id where d.ask_id = a.id and x.day = nobody and x.teacher_id = rivera;
  insert into public.asks (cover_id, match_id, sub_id, round, status, pace, hourly_rate, asked_at, answer_by, answered_at)
  select x.cover_id, m.id, m.sub_id, 1, 'passed', 'later', m.hourly_rate, now(), now(), now()
  from public.shifts x join public.matches m on m.school_id = x.school_id where x.day = nobody and x.teacher_id = rivera and not exists (select 1 from public.asks a where a.cover_id = x.cover_id and a.sub_id = m.sub_id);
  insert into public.ask_days (ask_id, shift_id) select a.id, x.id from public.asks a join public.shifts x on x.cover_id = a.cover_id where x.day = nobody and x.teacher_id = rivera on conflict do nothing;
  perform private.move_on((select cover_id from public.shifts where day = nobody and teacher_id = rivera));
  perform set_config('request.jwt.claims', json_build_object('sub', lou, 'role', 'authenticated')::text, true);
  perform public.ask_bench(gen_random_uuid(), array[lane], array[(select day from ahead where n = 5)], 'morning');
  execute $f$create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as 'select now();'; $f$;
end;
$$;

-- So emails about a day land in the inbox above. Needs `npx supabase functions serve`.
select vault.create_secret('http://supabase_kong_subloom:8000/functions/v1/send-alerts', 'send_alerts_url') where not exists (select 1 from vault.secrets where name = 'send_alerts_url');
select vault.create_secret('on-this-computer', 'send_alerts_secret') where not exists (select 1 from vault.secrets where name = 'send_alerts_secret');

commit;
