-- One moment of getting paid, to try "Pays subs" and "Gets paid" with. Run cover-a-day.sql first. This keeps the
-- accounts, so both phones stay signed in. Each run puts new days in place of the worked ones before it. Only for the
-- database on your own computer:
--
--   docker exec -i supabase_db_subloom psql -U postgres -v try=owed < supabase/samples/get-paid.sql
--
-- `try` is one of these:
--
--   owed       Sam worked one day, and nobody said how it was yet. Paying it is "All paid up!"
--   several    four days of three subs, and one day of Omar that is not final yet
--   last       two days are paid. One is left
--   marked     the school marked two days as paid, and Sam answers
--   closed     the same a week later. Sam never answered
--   late       a day from two weeks ago. Sam can say it is not paid
--   hours      Sam says the hours are wrong
--   short      Sam got less than the school marked
--   missing    Sam says the check did not arrive
--   question   Sam has another question
--   team       the school asked our team, so it is in "To do today" on the website
--   changed    a paid day got longer, so a little is owed again
--   gone       the other side of an owed day deleted its account
--   history    five months of paid days, for the totals and the pay list
\if :{?try} \else \set try owed \endif
begin;
select set_config('try.what', :'try', true) \g /dev/null

-- The school days before today, 1 is the last one.
create temp table before on commit drop as
select row_number() over (order by d desc)::int as n, d::date as day
from generate_series((private.clock() at time zone 'America/Chicago')::date - 220, (private.clock() at time zone 'America/Chicago')::date - 1, '1 day') as d where extract(isodow from d) < 6;

-- A day someone worked. The hours are agreed an hour later, unless `final` is false.
create function pg_temp.worked(who text, ago int, teacher_name text, came time, gone time, final boolean default true, reviewed boolean default true) returns uuid
language plpgsql as $$
declare
  t public.teachers;
  m public.matches;
  d date := (select b.day from before b where b.n = ago);
  cover uuid;
  shift uuid;
begin
  select x.* into t from public.teachers x join public.schools h on h.id = x.school_id join auth.users u on u.id = h.owner_id where u.email = 'school@day.test' and x.name = teacher_name;
  select x.* into m from public.matches x join public.subs s on s.id = x.sub_id join auth.users u on u.id = s.user_id where x.school_id = t.school_id and u.email = who || '@day.test';
  insert into public.covers (school_id, teacher_id, request, part) values (t.school_id, t.id, gen_random_uuid(), 'day') returning id into cover;
  insert into public.shifts (cover_id, school_id, teacher_id, day, starts_at, ends_at, status, match_id, sub_id, hourly_rate, booked_at)
  values (cover, t.school_id, t.id, d, (d + time '08:00') at time zone 'America/Chicago', (d + time '15:00') at time zone 'America/Chicago', 'booked', m.id, m.sub_id, m.hourly_rate, (d - 3)::timestamptz) returning id into shift;
  update public.shift_times x set in_at = (d + came) at time zone 'America/Chicago', in_by = 'sub', out_at = (d + gone) at time zone 'America/Chicago', went = 'good', told_way_at = (d + came) at time zone 'America/Chicago',
    state = case when final then 'agreed' else 'open' end, final_in = case when final then (d + came) at time zone 'America/Chicago' end, final_out = case when final then (d + gone) at time zone 'America/Chicago' end,
    agreed_at = case when final then (d + time '16:00') at time zone 'America/Chicago' end, agreed_by = case when final then 'school' end, told_review_at = (d + gone) at time zone 'America/Chicago'
  where x.shift_id = shift;
  if final and reviewed then
    insert into public.shift_reviews (shift_id, side, school_id, sub_id, stars, answers, again, created_at)
    select shift, one.side, t.school_id, m.sub_id, one.stars, one.answers, true, (d + time '17:00') at time zone 'America/Chicago'
    from (values ('school', 5, null::jsonb), ('sub', null, '{"plan": "yes", "friendly": "yes", "safe": "yes", "described": "yes"}')) as one (side, stars, answers);
  end if;
  return (select p.id from public.day_pay p where p.shift_id = shift);
end;
$$;

-- The school paid these in one tap.
create function pg_temp.paid(pays uuid[], with_what text, ago interval, state text) returns void
language sql as $$
  with one as (select gen_random_uuid() as batch)
  insert into public.day_payments (pay_id, batch, cents, said_cents, how, paid_on, marked_at, status, told_at, ask_at, close_at, answered_at)
  select d.id, one.batch, d.cents, d.cents, with_what, greatest(((private.clock() - ago) at time zone d.zone)::date, d.day), private.clock() - ago, state,
    private.clock() - ago, private.clock() - ago + interval '2 days', private.clock() - ago + interval '7 days', case when state = 'got' then private.clock() - ago + interval '3 hours' end
  from public.day_pay d, one where d.id = any (pays);
$$;

do $$
declare
  what text := current_setting('try.what');
  kim uuid := (select id from auth.users where email = 'school@day.test');
  sam uuid := (select id from auth.users where email = 'sam@day.test');
  school uuid := (select id from public.schools where owner_id = kim);
  sub uuid := (select id from public.subs where user_id = sam);
  today date := (private.clock() at time zone 'America/Chicago')::date;
  one uuid;
  two uuid;
  shift uuid;
  who text;
  problem uuid;
begin
  if exists (select 1 from auth.users where email !~ '(\.test|@example\.com)$') then
    raise exception 'There are real people in this database. Nothing was added.';
  end if;
  if school is null or sub is null then raise exception 'Run cover-a-day.sql first.'; end if;
  if what <> all (array['owed', 'several', 'last', 'marked', 'closed', 'late', 'hours', 'short', 'missing', 'question', 'team', 'changed', 'gone', 'history']) then raise exception 'There is nothing called "%".', what; end if;

  delete from public.day_pay d where d.school_id = school or d.sub_id = sub or (d.school_name = 'Maple Lane School' and d.sub_name = 'Sam Rivera') or (d.school_name = 'Little Oak School' and d.sub_id is null);
  delete from public.covers c where c.school_id = school and exists (select 1 from public.shifts x where x.cover_id = c.id and x.day <= today);
  delete from public.alerts where user_id in (kim, sam);

  if what = 'owed' then
    perform pg_temp.worked('sam', 1, 'Ms. Rivera', '07:56', '15:04', true, false);
  elsif what = 'several' then
    perform pg_temp.worked('sam', 1, 'Ms. Rivera', '07:56', '15:04'), pg_temp.worked('sam', 2, 'Ms. Rivera', '08:00', '15:00'), pg_temp.worked('ruth', 2, 'Mr. Ortiz', '08:00', '15:10'), pg_temp.worked('dana', 3, 'Ms. Rivera', '08:00', '12:00');
    perform pg_temp.worked('omar', 1, 'Mr. Ortiz', '07:58', '15:00', false);
  elsif what = 'last' then
    perform pg_temp.paid(array[pg_temp.worked('sam', 4, 'Ms. Rivera', '08:00', '15:00')], 'cash', interval '3 days', 'got');
    perform pg_temp.paid(array[pg_temp.worked('ruth', 3, 'Mr. Ortiz', '08:00', '15:00')], 'check', interval '2 days', 'got');
    perform pg_temp.worked('sam', 1, 'Ms. Rivera', '07:56', '15:04');
  elsif what in ('marked', 'closed') then
    perform pg_temp.paid(array[pg_temp.worked('sam', case what when 'marked' then 1 else 7 end, 'Ms. Rivera', '07:56', '15:04'), pg_temp.worked('sam', case what when 'marked' then 2 else 8 end, 'Ms. Rivera', '08:00', '15:00')],
      'cash', case what when 'marked' then interval '10 minutes' else interval '8 days' end, what);
  elsif what = 'late' then
    perform pg_temp.worked('sam', 10, 'Ms. Rivera', '07:56', '15:04');
  elsif what in ('hours', 'short', 'missing', 'question', 'team') then
    one := pg_temp.worked('sam', 2, 'Ms. Rivera', '07:56', '15:04');
    perform pg_temp.paid(array[pg_temp.worked('sam', 5, 'Ms. Rivera', '08:00', '15:00')], 'cash', interval '4 days', 'got');
    if what <> 'hours' then perform pg_temp.paid(array[one], case what when 'missing' then 'check' else 'cash' end, interval '20 hours', 'marked'); end if;
    perform set_config('request.jwt.claims', json_build_object('sub', sam, 'role', 'authenticated')::text, true);
    perform public.tell_pay_problem(one,
      case when what in ('hours') then 'hours' when what in ('short', 'team') then 'amount' when what = 'missing' then 'not_paid' else 'other' end,
      case what when 'hours' then 'I stayed for the late pickup' when 'question' then 'Can I get this one by check?' end,
      case when what in ('short', 'team') then 15000 end,
      case when what = 'hours' then (select d.came_in from public.day_pay d where d.id = one) end, case when what = 'hours' then (select d.went_out + interval '26 minutes' from public.day_pay d where d.id = one) end);
    if what = 'team' then
      problem := (select p.id from public.pay_problems p where p.pay_id = one);
      perform set_config('request.jwt.claims', json_build_object('sub', kim, 'role', 'authenticated')::text, true);
      perform public.answer_pay_problem(problem, 'team', 'I counted it twice before I gave it to Sam');
    end if;
  elsif what = 'changed' then
    one := pg_temp.worked('sam', 2, 'Ms. Rivera', '08:00', '15:00');
    perform pg_temp.paid(array[one], 'cash', interval '1 day', 'got');
    shift := (select d.shift_id from public.day_pay d where d.id = one);
    update public.shift_times t set final_out = t.final_out + interval '30 minutes' where t.shift_id = shift;
  elsif what = 'gone' then
    insert into public.day_pay (sub_id, school_id, school_name, sub_name, zone, day, came_in, went_out, hourly_rate, cents, owed_at)
    select x.sub_id, x.school_id, x.school_name, x.sub_name, 'America/Chicago', b.day, (b.day + time '08:00') at time zone 'America/Chicago', (b.day + time '15:00') at time zone 'America/Chicago', 25, 17500, (b.day + time '16:00') at time zone 'America/Chicago'
    from (values (sub, null::uuid, 'Maple Lane School', 'Sam Rivera'), (null, school, 'Little Oak School', 'Alex Kim')) as x (sub_id, school_id, school_name, sub_name), before b where b.n = 5;
  else
    for nth in reverse 100 .. 4 loop
      continue when nth % 4 <> 0;
      who := case nth % 3 when 0 then 'ruth' else 'sam' end;
      one := pg_temp.worked(who, nth, 'Ms. Rivera', '08:00', '15:00');
      two := case when nth % 8 = 0 then pg_temp.worked(who, nth + 1, 'Ms. Rivera', '07:55', '15:05') end;
      perform pg_temp.paid(array_remove(array[one, two], null), (array['cash', 'check', 'app', 'payroll'])[1 + nth / 4 % 4], private.clock() - ((select b.day from before b where b.n = nth) + 1 + time '10:00') at time zone 'America/Chicago', case when nth % 20 = 0 then 'closed' else 'got' end);
    end loop;
    perform pg_temp.worked('sam', 1, 'Ms. Rivera', '07:56', '15:04');
  end if;
end;
$$;
commit;
