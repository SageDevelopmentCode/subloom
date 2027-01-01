-- Every moment of a review that is wrong, to try it yourself. Run cover-a-day.sql first. This keeps the accounts, so
-- both phones stay signed in. Each run puts new days in place of the worked ones before it. Only for the database on
-- your own computer:
--
--   docker exec -i supabase_db_subloom psql -U postgres -v try=start < supabase/samples/unfair-review.sql
--
-- On Sam's phone it is in Days, under "Before". `try` is one of these:
--
--   start      Little Oak School gave Sam two stars and said "Came late". The clock says 7:56. Ask us from there
--   opinion    the same with one star and "Hard time with kids", which we can not check
--   over       the same, and the two weeks to ask are over
--   asked      Sam asked. It is in "To do today" on the website, where you can answer it yourself
--   late       the same, and we are later than we promised
--   removed    we took it off. Kim hears it too, in Days
--   few        the same, and Sam has two reviews left, so the stars wait
--   stays      we looked, and it stays
--   gone       the school deleted its account before we answered
\if :{?try} \else \set try start \endif
begin;
select set_config('try.what', :'try', true) \g /dev/null

-- The school days before today, 1 is the last one.
create temp table before on commit drop as
select row_number() over (order by d desc)::int as n, d::date as day
from generate_series((private.clock() at time zone 'America/Chicago')::date - 220, (private.clock() at time zone 'America/Chicago')::date - 1, '1 day') as d where extract(isodow from d) < 6;

-- A day someone worked, with a review from both sides at 5:00. Sam had the plan open the evening before.
create function pg_temp.worked(who text, ago int, teacher_name text, came time, gone time, stars int, tags text[]) returns uuid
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
    state = 'agreed', final_in = (d + came) at time zone 'America/Chicago', final_out = (d + gone) at time zone 'America/Chicago',
    agreed_at = (d + time '16:00') at time zone 'America/Chicago', agreed_by = 'school', told_review_at = (d + gone) at time zone 'America/Chicago', plan_opened_at = (d - 1 + time '20:10') at time zone 'America/Chicago'
  where x.shift_id = shift;
  insert into public.shift_reviews (shift_id, side, school_id, sub_id, stars, tags, answers, again, created_at)
  select shift, one.side, t.school_id, m.sub_id, one.stars, one.tags, one.answers, coalesce(one.stars > 2, true), (d + time '17:00') at time zone 'America/Chicago'
  from (values ('school', stars, tags, null::jsonb), ('sub', null, '{}', '{"plan": "yes", "friendly": "yes", "safe": "yes", "described": "yes"}')) as one (side, stars, tags, answers);
  return shift;
end;
$$;

do $$
declare
  what text := current_setting('try.what');
  whats text[] := array['start', 'opinion', 'over', 'asked', 'late', 'removed', 'few', 'stays', 'gone'];
  kim uuid := (select id from auth.users where email = 'school@day.test');
  sam uuid := (select id from auth.users where email = 'sam@day.test');
  ana uuid := (select user_id from public.admins order by created_at limit 1);
  school uuid := (select id from public.schools where owner_id = kim);
  today date := (private.clock() at time zone 'America/Chicago')::date;
  low uuid;
  ask uuid;
begin
  if exists (select 1 from auth.users where email !~ '(\.test|@example\.com)$') then
    raise exception 'There are real people in this database. Nothing was added.';
  end if;
  if school is null or sam is null then raise exception 'Run cover-a-day.sql first.'; end if;
  if what <> all (whats) then raise exception 'There is nothing called "%". Try one of: %', what, array_to_string(whats, ', '); end if;

  delete from public.review_asks where asked_by = sam;
  delete from public.day_pay where school_id = school;
  delete from public.covers c where c.school_id = school and exists (select 1 from public.shifts x where x.cover_id = c.id and x.day <= today);
  delete from public.alerts where user_id in (kim, sam);

  low := pg_temp.worked('sam', case when what = 'late' then 5 else 2 end, 'Ms. Rivera', '07:56', '15:04', case what when 'opinion' then 1 else 2 end, case what when 'opinion' then '{hard_time}' when 'late' then '{late}' else '{late,hard_time}' end::text[]);
  perform pg_temp.worked('sam', 3, 'Ms. Rivera', '07:58', '15:00', 5, '{on_time,kids}'), pg_temp.worked('sam', 4, 'Ms. Rivera', '08:00', '15:00', 4, '{plan,notes}');
  if what <> 'few' then
    perform pg_temp.worked('sam', 8, 'Ms. Rivera', '07:59', '15:02', 5, '{on_time,plan,kids}'), pg_temp.worked('sam', 11, 'Ms. Rivera', '07:55', '15:00', 5, '{kids}');
  end if;
  -- The good ones were read already.
  update public.shift_reviews set seen_at = created_at where school_id = school and side = 'school' and (shift_id <> low or what not in ('start', 'opinion'));
  if what = 'over' then update public.shift_reviews set seen_at = private.clock() - interval '15 days' where shift_id = low and side = 'school'; end if;

  if what in ('asked', 'late', 'removed', 'few', 'stays', 'gone') then
    perform set_config('request.jwt.claims', json_build_object('sub', sam, 'role', 'authenticated')::text, true);
    perform public.ask_about_review(low, '{late}', 'I was at the door at 7:50, and the gate was still locked.');
    ask := (select a.id from public.review_asks a where a.shift_id = low);
  end if;
  if what = 'late' then
    update public.review_asks set asked_at = private.clock() - interval '76 hours', decide_by = private.clock() - interval '4 hours' where id = ask;
  elsif what in ('removed', 'few', 'stays') then
    if ana is null then raise exception 'Nobody is on the team. See "Team website" in the README.'; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', ana, 'role', 'authenticated', 'aal', 'aal2')::text, true);
    if what = 'stays' then perform public.decide_review_ask(ask, 'stays', null, 'right'); else perform public.decide_review_ask(ask, 'removed', '{late}'); end if;
  elsif what = 'gone' then
    -- As if it was a school that is not here any more. Little Oak School stays.
    update public.review_asks set with_name = 'Maple Lane School' where id = ask;
    delete from public.covers where id = (select cover_id from public.shifts where id = low);
  end if;
  raise notice 'Done: %', what;
end;
$$;
commit;
