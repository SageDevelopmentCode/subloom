-- A busy day for the Activity tab on the website. Run cover-a-day.sql first, for its people. This replaces everything
-- in the list and touches nothing else. Only for the database on your own computer:
--
--   docker exec -i supabase_db_subloom psql -U postgres < supabase/samples/activity.sql
--
-- Real lines come by themselves when you use the app, or run cover-a-day.sql, work-a-shift.sql or get-paid.sql.
begin;
delete from private.activity;

create temp table who on commit drop as
select split_part(email, '@', 1) as name, id from auth.users where email like '%@day.test';

insert into private.activity (at, what, kind, side, person, other, guest, words, how, state)
select private.clock() - make_interval(mins => line.ago), case when line.state is null then 'did' else 'got' end, line.kind, line.side,
  p.id, o.id, line.guest,
  replace(replace(line.words, '{today}', private.day_name(private.clock()::date)), '{yesterday}', private.day_name(private.clock()::date - 1)), line.how, line.state
from (values
  (0, 'ask', 'sub', 'ruth', 'pine', null, 'Can you cover today?', 'push', 'sent'),
  (1, 'ask', 'school', 'pine', null, null, 'needs a sub for {today}', null, null),
  (4, 'here', 'school', 'school', 'sam', null, 'Sam is here', 'push', 'sent'),
  (4, 'clock', 'sub', 'sam', 'school', null, 'clocked in at {other}', null, null),
  (15, 'clock', 'sub', 'sam', 'school', null, 'is almost at {other}', null, null),
  (22, 'way', 'sub', 'sam', 'school', null, 'On your way?', 'push', 'sent'),
  (60, 'covered', 'school', 'school', 'sam', null, 'Your day is covered!', null, 'failed'),
  (60, 'yes', 'sub', 'sam', 'school', null, 'said yes to {other} for {today}', null, null),
  (62, 'ask', 'sub', 'sam', 'school', null, 'Can you cover today?', 'push', 'sent'),
  (62, 'no', 'sub', 'omar', 'school', null, 'passed on a day at {other}', null, null),
  (65, 'ask', 'sub', 'omar', 'school', null, 'Can you cover today?', 'email', 'sent'),
  (180, 'problem', null, null, null, null, 'A chat was reported', null, null),
  (200, 'chat', 'sub', 'dana', 'pine', null, 'wrote to {other}', null, null),
  (1500, 'pay', 'sub', 'sam', 'school', null, 'got paid by {other} for {yesterday}', null, null),
  (1560, 'pay', 'school', 'school', 'sam', null, 'marked {yesterday} as paid for {other}', null, null),
  (1600, 'problem', 'sub', 'omar', 'pine', null, 'has a question about pay from {other} for {yesterday}', null, null),
  (1700, 'review', 'school', 'school', 'sam', null, 'reviewed {other}', null, null),
  (3000, 'invite', null, null, 'pine', 'Max', '{other} asks you to join', 'email', 'sent'),
  (3100, 'bench', 'sub', 'dana', 'pine', null, 'joined the bench of {other}', null, null),
  (3200, 'decision', 'sub', 'dana', null, null, 'Our decision about their sign-up', 'email', 'sent'),
  (3205, 'decision', 'sub', 'dana', null, null, 'was approved', null, null),
  (4000, 'joining', 'sub', 'dana', null, null, 'sent their sign-up', null, null),
  (4300, 'gone', null, null, null, null, 'A sub deleted their account', null, null)
) as line (ago, kind, side, person, other, guest, words, how, state)
left join who p on p.name = line.person
left join who o on o.name = line.other
order by line.ago desc;

-- Enough for a second page.
insert into private.activity (at, what, kind, side, person, other, words)
select private.clock() - interval '5 days' - make_interval(mins => n * 40), 'did', 'chat', 'sub', s.id, h.id, 'wrote to {other}'
from generate_series(1, 60) as n, who s, who h where s.name = 'sam' and h.name = 'school';
commit;
