-- Gives school@find.test a bench to look after. Run find-a-sub.sql first, then this, only on your own computer:
--
--   docker exec -i supabase_db_subloom psql -U postgres < supabase/samples/manage-bench.sql
--
-- On the bench: Ruth and Inés are ready, Sam's check runs out soon, Dana's ran out, and Omar is paused.
-- On their way: June is talking, Theo needs a check, and Walt is someone the school knows already.
-- Pat was asked by email five days ago, so there is a reminder to send.
begin;

do $$
begin
  if exists (select 1 from auth.users where email !~ '(\.test|@example\.com)$') then
    raise exception 'There are real people in this database. Nothing was added.';
  end if;
end;
$$;

delete from public.matches m using public.schools h, auth.users u where h.id = m.school_id and u.id = h.owner_id and u.email = 'school@find.test';
delete from public.known_invites k using public.schools h, auth.users u where h.id = k.school_id and u.id = h.owner_id and u.email = 'school@find.test';
delete from public.bench_orders o using public.schools h, auth.users u where h.id = o.school_id and u.id = h.owner_id and u.email = 'school@find.test';

insert into public.matches (school_id, sub_id, days, reasons, message, hourly_rate, status, known, invited_at, answered_at, benched_at,
  school_seen_at, sub_seen_at, check_ordered_at, check_company, check_finished_on, check_saved_at, hire_list_at, hire_papers_at, hire_pay_at,
  paused_at, school_note)
select h.id, s.id, (select array_agg(distinct day) from unnest(s.free_mornings || s.free_afternoons) as day), '{same_day}',
  'We would love to have you on our bench.', s.hourly_rate, who.status, who.known, now() - interval '130 days', now() - interval '129 days',
  case when who.status = 'bench' then now() - make_interval(days => who.joined) end, now(), now(),
  case when who.checked is not null then now() - interval '125 days' end, case when who.checked is not null then 'Clear Checks' end,
  (now() at time zone 'America/Chicago')::date - who.checked, case when who.checked is not null then now() - interval '124 days' end,
  case when who.status = 'bench' then now() - interval '123 days' end, case when who.status = 'bench' then now() - interval '123 days' end, case when who.status = 'bench' then now() - interval '123 days' end,
  case when who.paused then now() - interval '3 days' end, who.note
from (values
  ('sam', 'bench', false, 122, 346, false, 'Knows the Maple Room. Calm at drop-off.'),
  ('ruth', 'bench', false, 90, 100, false, null),
  ('dana', 'bench', false, 60, 369, false, null),
  ('ines', 'bench', false, 30, 40, false, null),
  ('omar', 'bench', false, 20, 60, true, null),
  ('june', 'talking', false, null, null, false, null),
  ('theo', 'talking', false, null, null, false, null),
  ('walt', 'talking', true, null, null, false, null)
) as who (name, status, known, joined, checked, paused, note)
join auth.users u on u.email = who.name || '@find.test' join public.subs s on s.user_id = u.id
join public.schools h on h.owner_id = (select id from auth.users where email = 'school@find.test');

-- They all met, except June, who is still talking, and Walt, who the school knows already.
insert into public.match_times (match_id, kind, offered, link, picked, done_at)
select m.id, kind, array[m.answered_at + interval '1 day'], case when kind = 'interview' then 'https://meet.google.com/abc-defg-hij' end, m.answered_at + interval '1 day', m.answered_at + interval '2 days'
from public.matches m join public.subs s on s.id = m.sub_id join auth.users su on su.id = s.user_id
join public.schools h on h.id = m.school_id join auth.users hu on hu.id = h.owner_id, unnest(array['interview', 'visit']) as kind
where hu.email = 'school@find.test' and su.email not in ('june@find.test', 'walt@find.test');

insert into public.known_invites (school_id, name, email, knows, created_at, expires_at, emailed_at)
select h.id, 'Pat Lowe', 'pat@find.test', 'worked_here', now() - interval '5 days', now() + interval '25 days', now() - interval '5 days'
from public.schools h join auth.users u on u.id = h.owner_id where u.email = 'school@find.test';

commit;
