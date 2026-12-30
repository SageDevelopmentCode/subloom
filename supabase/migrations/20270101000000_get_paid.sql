-- Pay: what a school owes for a day, that it was paid, and that it arrived. Schools pay subs themselves, outside
-- the app, and this only keeps track. No cards, no bank details. It builds on work_a_shift.

-- Tables -------------------------------------------------------------------------------------------

-- One day that has to be paid. It is made when the hours are agreed, and holds everything it needs by itself:
-- when one side deletes their account, the other keeps this for their records.
create table public.day_pay (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid unique references public.shifts (id) on delete set null,
  school_id uuid references public.schools (id) on delete set null,
  sub_id uuid references public.subs (id) on delete set null,
  school_name text not null,
  sub_name text not null,
  zone text not null,
  -- What it is for. Short notice comes later.
  why text not null default 'worked' check (why in ('worked')),
  day date not null,
  came_in timestamptz not null,
  went_out timestamptz not null,
  hourly_rate smallint not null check (hourly_rate between 10 and 100),
  cents integer not null check (cents >= 0),
  owed_at timestamptz not null,
  -- The hours are open again, so nobody should pay yet.
  checking_since timestamptz,
  -- Kind reminders to the school, two at most, and one line to the sub.
  reminders smallint not null default 0,
  reminded_at timestamptz,
  told_sub_at timestamptz,
  constraint day_pay_in_order check (went_out > came_in)
);
comment on column public.day_pay.hourly_rate is 'Whole US dollars.';
comment on column public.day_pay.cents is 'US cents, before taxes.';
create index day_pay_school_id_idx on public.day_pay (school_id, day);
create index day_pay_sub_id_idx on public.day_pay (sub_id, day);

-- The school says it paid, one row for each day. A day can have more than one: when it came short, or the hours
-- went up later.
create table public.day_payments (
  id uuid primary key default gen_random_uuid(),
  pay_id uuid not null references public.day_pay (id) on delete cascade,
  -- Everything that was marked in one tap. The app makes it, so sending it twice changes nothing.
  batch uuid not null,
  cents integer not null check (cents > 0),
  -- What the school said, when less than that arrived.
  said_cents integer not null,
  -- Null when our team or the sub settled it.
  how text check (how in ('cash', 'check', 'app', 'payroll')),
  paid_on date not null,
  marked_at timestamptz not null,
  -- 'marked': the sub has not answered. 'got': the sub got it. 'closed': nobody answered for a week, or nobody is
  -- left to ask. 'missing': the sub says it did not arrive. 'undone': the school took it back.
  status text not null default 'marked' check (status in ('marked', 'got', 'closed', 'missing', 'undone')),
  answered_at timestamptz,
  told_at timestamptz,
  -- When to ask once more, and when to stop waiting.
  ask_at timestamptz,
  close_at timestamptz not null,
  unique (batch, pay_id)
);
create index day_payments_pay_id_idx on public.day_payments (pay_id);
create index day_payments_open_idx on public.day_payments (marked_at) where status = 'marked';

-- A sub says something about a payment is not right. The school answers, and our team can see it from the start.
create table public.pay_problems (
  id uuid primary key default gen_random_uuid(),
  pay_id uuid not null references public.day_pay (id) on delete cascade,
  payment_id uuid references public.day_payments (id) on delete set null,
  kind text not null check (kind in ('hours', 'amount', 'not_paid', 'other')),
  words text check (char_length(words) <= 500),
  got_cents integer check (got_cents > 0),
  real_in timestamptz,
  real_out timestamptz,
  made_at timestamptz not null,
  school_answer text check (school_answer in ('paid', 'reply', 'team')),
  school_words text check (char_length(school_words) <= 500),
  school_at timestamptz,
  ended_at timestamptz,
  ended_by text check (ended_by in ('school', 'sub', 'team')),
  -- What our team decided.
  settled text check (settled in ('paid', 'owed', 'hours', 'close')),
  settled_by uuid references auth.users (id) on delete set null,
  constraint pay_problems_in_order check (real_out > real_in)
);
create index pay_problems_pay_id_idx on public.pay_problems (pay_id);
create index pay_problems_payment_id_idx on public.pay_problems (payment_id);
create index pay_problems_settled_by_idx on public.pay_problems (settled_by);
create unique index pay_problems_one_open_idx on public.pay_problems (pay_id) where ended_at is null;

-- Small helpers -----------------------------------------------------------------------------------

-- By the minute, rounded to the cent. The app has the same rule in lib/rate.ts.
create function private.pay_cents(rate integer, came_in timestamptz, went_out timestamptz) returns integer
language sql immutable set search_path = '' as $$
  select round(rate * extract(epoch from went_out - came_in) / 36)::integer;
$$;

create function private.paid_cents(pay uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(p.cents), 0)::integer from public.day_payments p where p.pay_id = pay and p.status in ('marked', 'got', 'closed');
$$;

create function private.has_problem(pay uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pay_problems p where p.pay_id = pay and p.ended_at is null);
$$;

-- Money stays theirs to see, also when their profile is not open right now.
create function private.pay_school() returns uuid
language sql stable security definer set search_path = '' as $$ select h.id from public.schools h where h.owner_id = (select auth.uid()); $$;
create function private.pay_sub() returns uuid
language sql stable security definer set search_path = '' as $$ select s.id from public.subs s where s.user_id = (select auth.uid()); $$;

-- "Thu, Jan 28" or "3 days". Never an amount: alerts show on a locked phone.
create function private.pay_days_words(days date[]) returns text
language sql immutable set search_path = '' as $$
  select case when cardinality(days) = 1 then to_char(days[1], 'Dy, Mon FMDD') else cardinality(days) || ' days' end;
$$;

-- Both phones look again.
create function private.ping_pay() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'days', 'person:' || person.id, true)
  from public.day_pay d
  cross join lateral (
    select h.owner_id as id from public.schools h where h.id = d.school_id
    union select s.user_id from public.subs s where s.id = d.sub_id
  ) as person
  where d.id = case when tg_table_name = 'day_pay' then (to_jsonb(new) ->> 'id')::uuid else (to_jsonb(new) ->> 'pay_id')::uuid end;
  return null;
exception when others then
  -- The app also looks again whenever it is opened.
  raise warning 'Could not ping about pay: %', sqlerrm;
  return null;
end;
$$;
create trigger ping_pay after insert or update of cents, checking_since on public.day_pay for each row execute function private.ping_pay();
create trigger ping_pay after insert or update of status on public.day_payments for each row execute function private.ping_pay();
create trigger ping_pay after insert or update on public.pay_problems for each row execute function private.ping_pay();

-- When a day is owed ------------------------------------------------------------------------------

-- Follows the hours, whoever settles them. New hours change the amount, and what was paid stays paid.
create function private.hours_to_pay() returns trigger
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  before public.day_pay;
  total integer;
begin
  if new.state <> 'agreed' then
    if tg_op = 'UPDATE' and old.state = 'agreed' then
      update public.day_pay d set checking_since = private.clock() where d.shift_id = new.shift_id;
    end if;
    return null;
  end if;
  select * into before from public.day_pay d where d.shift_id = new.shift_id for update;
  if before.id is not null then
    total := private.pay_cents(before.hourly_rate, new.final_in, new.final_out);
    update public.day_pay d
    set came_in = new.final_in, went_out = new.final_out, cents = total, checking_since = null,
      -- More than before is a new thing to pay, with its own reminders.
      owed_at = case when total > before.cents then private.clock() else d.owed_at end,
      reminders = case when total > before.cents then 0 else d.reminders end
    where d.id = before.id;
    return null;
  end if;
  insert into public.day_pay (shift_id, school_id, sub_id, school_name, sub_name, zone, day, came_in, went_out, hourly_rate, cents, owed_at)
  select x.id, h.id, s.id, coalesce(h.name, 'A school'), coalesce(p.full_name, 'A sub'), private.zone_of(h.zip), x.day, new.final_in, new.final_out,
    x.hourly_rate, private.pay_cents(x.hourly_rate, new.final_in, new.final_out), coalesce(new.agreed_at, private.clock())
  from public.shifts x join public.schools h on h.id = x.school_id join public.subs s on s.id = new.sub_id join public.profiles p on p.id = s.user_id
  where x.id = new.shift_id and x.hourly_rate is not null;
  return null;
end;
$$;
create trigger hours_to_pay after insert or update of state, final_in, final_out on public.shift_times
  for each row execute function private.hours_to_pay();

-- The days that were agreed before pay was here. They count as owed, without reminders.
insert into public.day_pay (shift_id, school_id, sub_id, school_name, sub_name, zone, day, came_in, went_out, hourly_rate, cents, owed_at, reminders, told_sub_at)
select x.id, h.id, s.id, coalesce(h.name, 'A school'), coalesce(p.full_name, 'A sub'), private.zone_of(h.zip), x.day, t.final_in, t.final_out,
  x.hourly_rate, private.pay_cents(x.hourly_rate, t.final_in, t.final_out), coalesce(t.agreed_at, now()), 2, now()
from public.shift_times t join public.shifts x on x.id = t.shift_id join public.schools h on h.id = x.school_id
join public.subs s on s.id = t.sub_id join public.profiles p on p.id = s.user_id
where t.state = 'agreed' and x.hourly_rate is not null;

-- One side left. What they wrote goes, except in a problem that is still open. When both are gone, so is the rest.
create function private.pay_left() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.school_id is null and new.sub_id is null then
    delete from public.day_pay d where d.id = new.id;
  else
    update public.pay_problems p set words = null, school_words = null where p.pay_id = new.id and p.ended_at is not null;
    -- Nobody is left to answer.
    if new.sub_id is null then
      update public.day_payments p set status = 'closed' where p.pay_id = new.id and p.status = 'marked';
    end if;
  end if;
  return null;
end;
$$;
create trigger pay_left after update of school_id, sub_id on public.day_pay
  for each row when (new.school_id is null or new.sub_id is null) execute function private.pay_left();

-- A problem ends by itself once everything is paid and has arrived.
create function private.end_problem(pay uuid, by_whom text, decided text default null) returns void
language sql security definer set search_path = '' as $$
  update public.pay_problems p
  set ended_at = private.clock(), ended_by = by_whom, settled = decided, settled_by = case when by_whom = 'team' then (select auth.uid()) end,
    words = case when d.school_id is null or d.sub_id is null then null else p.words end,
    school_words = case when d.school_id is null or d.sub_id is null then null else p.school_words end
  from public.day_pay d
  where p.pay_id = pay and d.id = p.pay_id and p.ended_at is null;
$$;

-- What a school does ------------------------------------------------------------------------------

-- `days` are ids of day_pay. `total` is what the screen said, so nobody marks an amount they never saw.
create function private.mark_paid(batch uuid, days uuid[], how text, paid_on date, total integer) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := private.pay_school();
  ids uuid[] := array(select distinct d from unnest(days) as d where d is not null);
  found integer;
  sum_owed integer;
  last_day date;
  today date;
begin
  if school is null then
    raise exception 'Only a school can do that.' using errcode = '42501';
  end if;
  if batch is null or paid_on is null or total is null or cardinality(ids) not between 1 and 200 or how is null or how not in ('cash', 'check', 'app', 'payroll') then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  perform 1 from public.day_pay d where d.id = any (ids) and d.school_id = school order by d.id for update;
  -- They tapped twice, or the first answer got lost on the way.
  if exists (select 1 from public.day_payments p join public.day_pay d on d.id = p.pay_id where p.batch = batch and d.school_id = school) then return; end if;

  select count(*), sum(d.cents - private.paid_cents(d.id)), max(d.day), max((private.clock() at time zone d.zone)::date)
  into found, sum_owed, last_day, today
  from public.day_pay d
  where d.id = any (ids) and d.school_id = school and d.checking_since is null and d.cents > private.paid_cents(d.id);
  if found <> cardinality(ids) or sum_owed <> total then
    raise exception 'This changed in the meantime.' using errcode = 'P0001', hint = 'pay_changed';
  end if;
  if paid_on > today or paid_on < last_day then
    raise exception 'That date does not fit.' using errcode = 'P0001', hint = 'date_odd';
  end if;

  insert into public.day_payments (pay_id, batch, cents, said_cents, how, paid_on, marked_at, status, ask_at, close_at)
  select d.id, batch, d.cents - private.paid_cents(d.id), d.cents - private.paid_cents(d.id), how, paid_on, private.clock(),
    case when d.sub_id is null then 'closed' else 'marked' end, private.clock() + interval '2 days', private.clock() + interval '7 days'
  from public.day_pay d where d.id = any (ids);
end;
$$;

-- Until the sub answers. In a batch for several subs, only for those who did not yet.
create function private.undo_paid(batch uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := private.pay_school();
  one record;
begin
  perform 1 from public.day_pay d where d.school_id = school and d.id in (select p.pay_id from public.day_payments p where p.batch = batch) order by d.id for update;
  if not found then
    raise exception 'There is no such payment.' using errcode = 'P0001', hint = 'pay_gone';
  end if;
  if not exists (select 1 from public.day_payments p where p.batch = batch and p.status = 'marked') then
    if exists (select 1 from public.day_payments p where p.batch = batch and p.status = 'undone') then return; end if;
    raise exception 'It is too late to undo that.' using errcode = 'P0001', hint = 'pay_answered';
  end if;
  -- Only who already heard that it was paid.
  for one in
    select s.user_id, min(d.school_name) as school_name, array_agg(d.day order by d.day) as days
    from public.day_payments p join public.day_pay d on d.id = p.pay_id join public.subs s on s.id = d.sub_id
    where p.batch = batch and p.status = 'marked' and p.told_at is not null group by s.user_id
  loop
    perform private.alert(one.user_id, 'pay_undone', 'Not paid yet', format('%s took back what it said about %s.', one.school_name, private.pay_days_words(one.days)), '/pay', false, private.clock() + interval '2 days');
  end loop;
  update public.day_payments p set status = 'undone', answered_at = private.clock() where p.batch = batch and p.status = 'marked';
end;
$$;

-- 'use_hours': the sub is right about the hours. 'paid': it was paid, look again. 'reply': only words. 'team': our team decides.
create function private.answer_pay_problem(problem uuid, answer text, words text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := private.pay_school();
  p public.pay_problems;
  d public.day_pay;
  said text := nullif(btrim(words), '');
begin
  select * into p from public.pay_problems w where w.id = problem;
  select * into d from public.day_pay w where w.id = p.pay_id and w.school_id = school;
  if d.id is null then
    raise exception 'There is no such problem.' using errcode = 'P0001', hint = 'pay_gone';
  end if;
  -- The day first, then its pay: the same order as everywhere else.
  if answer = 'use_hours' and d.shift_id is not null then perform private.hold_booked(d.shift_id); end if;
  select * into d from public.day_pay w where w.id = p.pay_id for update;
  select * into p from public.pay_problems w where w.id = problem;
  if p.ended_at is not null then return; end if;
  if answer = 'use_hours' and p.kind = 'hours' and p.real_in is not null and d.shift_id is not null then
    perform private.agree(d.shift_id, p.real_in, p.real_out, 'school');
    perform private.end_problem(d.id, 'school');
  elsif answer = 'paid' and p.payment_id is not null then
    -- It is asked again, with the words of the school.
    update public.day_payments w
    set status = 'marked', cents = w.said_cents, marked_at = private.clock(), answered_at = null, told_at = private.clock(), ask_at = private.clock() + interval '2 days', close_at = private.clock() + interval '7 days'
    -- Not when it was paid once more by now.
    where w.id = p.payment_id and (w.status = 'missing' or w.cents < w.said_cents)
      and private.paid_cents(d.id) - (case when w.status = 'missing' then 0 else w.cents end) + w.said_cents <= d.cents;
    update public.pay_problems w set school_answer = 'paid', school_words = said, school_at = private.clock() where w.id = problem;
  elsif answer in ('reply', 'team') then
    if answer = 'reply' and said is null then
      raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
    end if;
    update public.pay_problems w set school_answer = answer, school_words = coalesce(said, w.school_words), school_at = private.clock() where w.id = problem;
  else
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  perform private.alert(s.user_id, 'pay_answer', d.school_name || ' answered', format('About your pay for %s.', private.pay_days_words(array[d.day])), '/pay/problem/' || d.id, false, private.clock() + interval '3 days')
  from public.subs s where s.id = d.sub_id;
end;
$$;

-- What a sub does ---------------------------------------------------------------------------------

-- "Yes, I got it", or a few more days. Also after it closed by itself.
create function private.answer_paid(batch uuid, got boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  me uuid := private.pay_sub();
  ids uuid[];
  one uuid;
begin
  if got is null then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  perform 1 from public.day_pay d where d.sub_id = me and d.id in (select p.pay_id from public.day_payments p where p.batch = batch) order by d.id for update;
  ids := array(select p.id from public.day_payments p join public.day_pay d on d.id = p.pay_id where p.batch = batch and d.sub_id = me and p.status in ('marked', 'closed'));
  if cardinality(ids) = 0 then
    -- The same answer again.
    if exists (select 1 from public.day_payments p join public.day_pay d on d.id = p.pay_id where p.batch = batch and d.sub_id = me and p.status = 'got') then return; end if;
    raise exception 'There is no such payment.' using errcode = 'P0001', hint = 'pay_gone';
  end if;
  if not got then
    update public.day_payments p
    set ask_at = private.clock() + interval '3 days', close_at = greatest(p.close_at, private.clock() + interval '7 days'), told_at = coalesce(p.told_at, private.clock())
    where p.id = any (ids) and p.status = 'marked';
    return;
  end if;
  update public.day_payments p set status = 'got', answered_at = private.clock() where p.id = any (ids);
  for one in select distinct p.pay_id from public.day_payments p where p.id = any (ids) loop
    perform private.end_problem(d.id, 'sub') from public.day_pay d
    where d.id = one and d.checking_since is null and private.paid_cents(d.id) >= d.cents
      and not exists (select 1 from public.day_payments w where w.pay_id = d.id and w.status = 'marked')
      -- Only when it was about the money.
      and exists (select 1 from public.pay_problems w where w.pay_id = d.id and w.ended_at is null and w.kind in ('amount', 'not_paid'));
  end loop;
end;
$$;

-- The school is gone, so the sub says it by themselves.
create function private.got_paid_anyway(pay uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  d public.day_pay;
  rest integer;
begin
  select * into d from public.day_pay w where w.id = pay and w.sub_id = private.pay_sub() and w.school_id is null for update;
  if d.id is null then
    raise exception 'There is no such payment.' using errcode = 'P0001', hint = 'pay_gone';
  end if;
  rest := d.cents - private.paid_cents(d.id);
  if rest > 0 then
    insert into public.day_payments (pay_id, batch, cents, said_cents, paid_on, marked_at, status, answered_at, close_at)
    values (d.id, gen_random_uuid(), rest, rest, (private.clock() at time zone d.zone)::date, private.clock(), 'got', private.clock(), private.clock());
  end if;
  perform private.end_problem(d.id, 'sub');
end;
$$;

-- A school has three days before "not paid yet" can be said, unless it says it paid.
create function private.can_say_not_paid(d public.day_pay) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.day_payments p where p.pay_id = d.id and p.status in ('marked', 'closed'))
    or (d.checking_since is null and d.cents > private.paid_cents(d.id) and (d.school_id is null or private.clock() >= d.owed_at + interval '3 days'));
$$;

create function private.tell_pay_problem(pay uuid, kind text, words text, got_cents integer, real_in timestamptz, real_out timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  me uuid := private.pay_sub();
  d public.day_pay;
  told public.pay_problems;
  last public.day_payments;
  x public.shifts;
  said text := nullif(btrim(words), '');
  came timestamptz := private.to_minute(real_in);
  gone timestamptz := private.to_minute(real_out);
begin
  select * into d from public.day_pay w where w.id = pay and w.sub_id = me for update;
  if d.id is null then
    raise exception 'There is no such payment.' using errcode = 'P0001', hint = 'pay_gone';
  end if;
  select * into told from public.pay_problems w where w.pay_id = d.id and w.ended_at is null;
  if told.id is not null then
    -- They tapped twice.
    if told.kind = kind then return; end if;
    raise exception 'You already told them.' using errcode = 'P0001', hint = 'already_told';
  end if;
  if kind is null or kind not in ('hours', 'amount', 'not_paid', 'other') then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  -- What they talk about: the last one the school marked.
  select * into last from public.day_payments w where w.pay_id = d.id and w.status in ('marked', 'closed') order by w.marked_at desc limit 1;

  if kind = 'hours' then
    select * into x from public.shifts w where w.id = d.shift_id;
    if x.id is null or d.checking_since is not null then
      raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
    end if;
    perform private.check_hours(x, came, gone);
    if (came, gone) is not distinct from (d.came_in, d.went_out) then
      raise exception 'Those are the same hours.' using errcode = 'P0001', hint = 'same_hours';
    end if;
  elsif kind = 'amount' and last.id is not null then
    if got_cents is null or got_cents <= 0 or got_cents >= last.cents then
      raise exception 'That amount does not fit.' using errcode = 'P0001', hint = 'amount_odd';
    end if;
    update public.day_payments w set status = 'got', cents = got_cents, answered_at = private.clock() where w.id = last.id;
  elsif kind = 'not_paid' then
    if not private.can_say_not_paid(d) then
      raise exception 'Give the school a little time.' using errcode = 'P0001', hint = 'pay_too_soon';
    end if;
    update public.day_payments w set status = 'missing', answered_at = private.clock() where w.id = last.id;
  elsif said is null then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;

  insert into public.pay_problems (pay_id, payment_id, kind, words, got_cents, real_in, real_out, made_at)
  values (d.id, last.id, kind, said, case when kind = 'amount' and last.id is not null then got_cents end,
    case when kind = 'hours' then came end, case when kind = 'hours' then gone end, private.clock());
  perform private.alert(h.owner_id, 'pay_problem', format('%s has a question about pay', coalesce(nullif(private.first_name(d.sub_name), ''), 'Your sub')), format('It is about %s.', private.pay_days_words(array[d.day])), '/pay/problem/' || d.id, false, private.clock() + interval '3 days')
  from public.schools h where h.id = d.school_id;
end;
$$;

-- "It is fixed." What they said was missing has arrived.
create function private.pay_is_fixed(problem uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  d public.day_pay;
  p public.pay_problems;
begin
  select w.* into d from public.day_pay w join public.pay_problems q on q.pay_id = w.id where q.id = problem and w.sub_id = private.pay_sub() for update of w;
  if d.id is null then
    raise exception 'There is no such problem.' using errcode = 'P0001', hint = 'pay_gone';
  end if;
  select * into p from public.pay_problems w where w.id = problem;
  if p.ended_at is not null then return; end if;
  update public.day_payments w set status = 'got', cents = least(w.said_cents, w.cents + greatest(d.cents - private.paid_cents(d.id), 0)), answered_at = private.clock()
  where w.id = p.payment_id and w.status = 'got' and p.kind = 'amount' and w.cents < w.said_cents;
  update public.day_payments w set status = 'got', answered_at = private.clock()
  where w.pay_id = d.id and p.kind in ('amount', 'not_paid') and (w.status = 'marked' or (w.id = p.payment_id and w.status = 'missing' and private.paid_cents(d.id) + w.cents <= d.cents));
  perform private.end_problem(d.id, 'sub');
end;
$$;

-- What the job does -------------------------------------------------------------------------------

create function private.tend_pay() returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  clock timestamptz := private.clock();
  one record;
begin
  -- "Did you get it?" It waits two minutes, so an undo right away is never heard, and for daytime.
  for one in
    select p.batch, s.user_id, min(d.school_name) as school_name, array_agg(d.day order by d.day) as days, array_agg(p.id) as ids
    from public.day_payments p join public.day_pay d on d.id = p.pay_id join public.subs s on s.id = d.sub_id
    where p.status = 'marked' and p.close_at > clock and extract(hour from clock at time zone d.zone) between 8 and 19
      and ((p.told_at is null and p.marked_at <= clock - interval '2 minutes') or (p.told_at is not null and p.ask_at <= clock))
    group by p.batch, s.user_id
  loop
    update public.day_payments p set ask_at = case when p.told_at is null then p.ask_at end, told_at = coalesce(p.told_at, clock) where p.id = any (one.ids);
    perform private.alert(one.user_id, 'pay_got', 'Did you get it?', format('%s marked %s as paid.', one.school_name, private.pay_days_words(one.days)), '/pay/got/' || one.batch, false, clock + interval '3 days');
  end loop;

  -- Nobody answered for a week.
  update public.day_payments p set status = 'closed' where p.status = 'marked' and p.close_at <= clock and not private.has_problem(p.pay_id);

  -- A school that is late: after 3 days and after 7, at 10 on a weekday, one alert for everything.
  for one in
    select h.owner_id, h.id as school_id, count(distinct coalesce(d.sub_id::text, d.sub_name)) as subs, min(private.first_name(d.sub_name)) as name,
      array_agg(d.day order by d.day) as days,
      bool_or((d.reminders = 0 and clock >= d.owed_at + interval '3 days') or (d.reminders = 1 and clock >= d.owed_at + interval '7 days')) as due,
      max(d.reminded_at) as last
    from public.day_pay d join public.schools h on h.id = d.school_id
    where extract(hour from clock at time zone d.zone) between 10 and 11 and extract(isodow from clock at time zone d.zone) < 6
      and d.checking_since is null and d.cents > private.paid_cents(d.id) and not private.has_problem(d.id)
    group by h.id
  loop
    continue when not one.due or one.last > clock - interval '3 days';
    update public.day_pay d
    set reminders = case when clock >= d.owed_at + interval '7 days' then 2 when clock >= d.owed_at + interval '3 days' then 1 else 0 end, reminded_at = clock
    where d.school_id = one.school_id and d.reminders < 2 and d.checking_since is null and d.cents > private.paid_cents(d.id) and not private.has_problem(d.id);
    perform private.alert(one.owner_id, 'pay_due', case when one.subs = 1 then format('Did you pay %s?', one.name) else 'Did you pay your subs?' end,
      case when cardinality(one.days) = 1 then private.pay_days_words(one.days) || ' is still open.' else private.pay_days_words(one.days) || ' are still open.' end, '/pay', false, clock + interval '2 days');
  end loop;

  -- Two weeks, and still nothing.
  for one in
    select d.id, d.day, d.school_name, s.user_id from public.day_pay d join public.subs s on s.id = d.sub_id
    where d.told_sub_at is null and d.owed_at <= clock - interval '14 days' and extract(hour from clock at time zone d.zone) between 10 and 11
      and d.checking_since is null and d.cents > private.paid_cents(d.id) and not private.has_problem(d.id)
  loop
    update public.day_pay d set told_sub_at = clock where d.id = one.id;
    perform private.alert(one.user_id, 'pay_late', 'Still not paid? Tell us', format('%s, %s.', one.school_name, private.pay_days_words(array[one.day])), '/pay/problem/' || one.id, false, clock + interval '3 days');
  end loop;
exception when others then
  raise warning 'Could not look after pay: %', sqlerrm;
  perform private.report_error('functions', 'looking after pay', sqlerrm, sqlstate, null, null, null, false);
end;
$$;

-- As before, and pay.
create or replace procedure private.run_days()
language plpgsql as $$
declare
  one uuid;
begin
  for one in select distinct x.cover_id from public.shifts x where x.status in ('asking', 'nobody') and x.ends_at > private.clock() - interval '1 hour' loop
    perform private.tend_cover(one);
    commit;
  end loop;
  for one in
    select x.id from public.shifts x join public.shift_times t on t.shift_id = x.id
    where x.status = 'booked' and x.starts_at < private.clock() + interval '2 days' and x.starts_at > private.clock() - interval '14 days'
      and (x.ends_at > private.clock() - interval '1 day' or t.state in ('open', 'changed', 'answered'))
    order by x.starts_at
  loop
    perform private.tend_shift(one);
    commit;
  end loop;
  perform private.tend_pay();
  commit;
  if exists (select 1 from public.alerts a where a.sent_at is null and a.tries < 5 and a.expires_at > private.clock())
    or exists (select 1 from private.push_tickets t where t.created_at < now() - interval '15 minutes')
  then
    perform private.call_send_alerts();
  end if;
end;
$$;

-- As before, without the pay: an alert shows on a locked phone. The request in the app has it.
create or replace function private.ask(cover public.covers, days uuid[], match uuid, pace text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  zone text := private.zone_of_school(cover.school_id);
  m public.matches;
  s public.subs;
  home_name text;
  rate integer;
  first public.shifts;
  made public.asks;
  many integer := cardinality(days);
begin
  select * into m from public.matches x where x.id = match;
  select * into s from public.subs x where x.id = m.sub_id;
  select x.name into home_name from public.schools x where x.id = cover.school_id;
  select * into first from public.shifts x where x.id = any (days) order by x.starts_at limit 1;
  rate := greatest(m.hourly_rate, coalesce(cover.offer, 0));

  insert into public.asks (cover_id, match_id, sub_id, round, pace, hourly_rate, asked_at, answer_by)
  values (cover.id, m.id, s.id, cover.round, pace, rate, private.clock(), private.answer_by(pace, first.starts_at, zone, coalesce(s.early_alerts, false)))
  returning * into made;
  insert into public.ask_days (ask_id, shift_id) select made.id, d from unnest(days) as d;

  perform private.alert(
    s.user_id, 'ask',
    case when many > 1 then format('Can you cover %s days?', many) else format('Can you cover %s?', private.day_words(first.day, zone)) end,
    home_name || case
      when many > 1 then format('. Starts %s.', private.day_words(first.day, zone))
      else format('. %s to %s.', private.time_words(first.starts_at, zone), private.time_words(first.ends_at, zone))
    end || case
      when pace = 'all' then ' The first yes gets it.'
      when pace = 'later' then format(' Answer by %s.', private.day_words((made.answer_by at time zone zone)::date, zone))
      else format(' Answer by %s.', private.time_words(made.answer_by, zone))
    end,
    '/day/ask/' || made.id, pace in ('today', 'all'), made.answer_by
  );
end;
$$;

-- What each side sees -----------------------------------------------------------------------------

create function private.problem_view(p public.pay_problems) returns jsonb
language sql stable set search_path = '' as $$
  select case when p.id is not null then jsonb_build_object(
    'id', p.id, 'kind', p.kind, 'words', p.words, 'got_cents', p.got_cents, 'real_in', p.real_in, 'real_out', p.real_out, 'made_at', p.made_at,
    'payment_id', p.payment_id, 'school_answer', p.school_answer, 'school_words', p.school_words, 'school_at', p.school_at,
    'ended_at', p.ended_at, 'ended_by', p.ended_by, 'settled', p.settled) end;
$$;

-- Everything still open, and what was paid in one year. Without a year, in this one.
create function private.my_pay(year integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  school uuid := private.pay_school();
  me uuid := case when private.pay_school() is null then private.pay_sub() end;
  zone text := coalesce(private.zone_of_school(school), (select private.zone_of(s.zip) from public.subs s where s.id = me), 'America/Chicago');
  today date := (private.clock() at time zone zone)::date;
  wanted integer := coalesce(year, extract(year from (private.clock() at time zone zone))::integer);
begin
  return jsonb_build_object(
    'now', private.clock(), 'today', today, 'year', wanted,
    'days', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'shift_id', d.shift_id, 'match_id', x.match_id,
        'name', case when school is not null then d.sub_name else d.school_name end,
        'gone', case when school is not null then d.sub_id is null else d.school_id is null end,
        'who', coalesce(case when school is not null then d.sub_id else d.school_id end, d.id),
        'day', d.day, 'came_in', d.came_in, 'went_out', d.went_out, 'starts_at', x.starts_at, 'ends_at', x.ends_at,
        'offset', private.offset_of(d.came_in, d.zone), 'rate', d.hourly_rate, 'cents', d.cents, 'paid_cents', private.paid_cents(d.id),
        'owed_at', d.owed_at, 'checking', d.checking_since is not null, 'can_say_not_paid', private.can_say_not_paid(d),
        'payments', coalesce((
          select jsonb_agg(jsonb_build_object('id', p.id, 'batch', p.batch, 'cents', p.cents, 'said_cents', p.said_cents, 'how', p.how, 'paid_on', p.paid_on,
            'marked_at', p.marked_at, 'status', p.status, 'answered_at', p.answered_at, 'close_at', p.close_at,
            -- "Wait a few days."
            'wait_until', case when p.ask_at > p.marked_at + interval '2 days' then p.ask_at end) order by p.marked_at desc, p.id)
          from public.day_payments p where p.pay_id = d.id and p.status <> 'undone'
        ), '[]'),
        'problem', (select private.problem_view(p) from public.pay_problems p where p.pay_id = d.id order by p.ended_at is null desc, p.made_at desc limit 1)
      ) order by d.day desc, d.id)
      from public.day_pay d left join public.shifts x on x.id = d.shift_id
      where (d.school_id = school or d.sub_id = me)
        and (d.checking_since is not null or d.cents > private.paid_cents(d.id) or private.has_problem(d.id)
          or exists (select 1 from public.day_payments p where p.pay_id = d.id and (p.status = 'marked' or (p.status in ('got', 'closed') and extract(year from p.paid_on) = wanted))))
    ), '[]'),
    -- Worked, but the hours are not agreed yet.
    'waiting', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'day', x.day, 'name', case when school is not null then p.full_name else h.name end, 'state', t.state,
        'match_id', x.match_id, 'can_open', x.day >= today - 8) order by x.day desc)
      from public.shifts x join public.shift_times t on t.shift_id = x.id join public.schools h on h.id = x.school_id
      join public.subs s on s.id = x.sub_id join public.profiles p on p.id = s.user_id
      where (x.school_id = school or x.sub_id = me) and x.status = 'booked' and (x.ends_at <= private.clock() or t.out_at is not null)
        and t.state in ('open', 'changed', 'answered', 'disputed', 'unknown') and (x.day >= today - 30 or t.state = 'disputed')
        and not exists (select 1 from public.day_pay d where d.shift_id = x.id)
    ), '[]')
  );
end;
$$;

-- For our team ------------------------------------------------------------------------------------

create function private.waiting_pay_problems() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'kind', p.kind, 'since', p.made_at, 'school', d.school_name, 'sub', d.sub_name, 'answer', p.school_answer) order by p.made_at)
    from public.pay_problems p join public.day_pay d on d.id = p.pay_id where p.ended_at is null
  ), '[]');
end;
$$;

create function private.open_pay_problem(problem uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  return (
    select private.problem_view(p) || jsonb_build_object(
      'day', d.day, 'zone', d.zone, 'came_in', d.came_in, 'went_out', d.went_out, 'rate', d.hourly_rate, 'cents', d.cents, 'paid_cents', private.paid_cents(d.id),
      'has_day', d.shift_id is not null, 'checking', d.checking_since is not null,
      'payments', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'cents', w.cents, 'said_cents', w.said_cents, 'how', w.how, 'paid_on', w.paid_on, 'marked_at', w.marked_at, 'status', w.status) order by w.marked_at)
        from public.day_payments w where w.pay_id = d.id), '[]'),
      'school', jsonb_build_object('id', h.id, 'name', d.school_name, 'person', owner.full_name, 'phone', owner.phone),
      'sub', jsonb_build_object('id', s.id, 'name', d.sub_name, 'phone', person.phone)
    )
    from public.pay_problems p join public.day_pay d on d.id = p.pay_id
    left join public.schools h on h.id = d.school_id left join public.profiles owner on owner.id = h.owner_id
    left join public.subs s on s.id = d.sub_id left join public.profiles person on person.id = s.user_id
    where p.id = problem
  );
end;
$$;

-- 'paid': it was all paid. 'owed': it did not arrive. 'hours': the day counts as these times. 'close': nothing changes.
create function private.settle_pay_problem(problem uuid, answer text, came_in timestamptz, went_out timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  p public.pay_problems;
  d public.day_pay;
  x public.shifts;
  rest integer;
  first timestamptz := private.to_minute(came_in);
  last timestamptz := private.to_minute(went_out);
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  if answer is null or answer not in ('paid', 'owed', 'hours', 'close') then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  select * into p from public.pay_problems w where w.id = problem;
  select * into d from public.day_pay w where w.id = p.pay_id;
  if answer = 'hours' then
    perform 1 from public.covers c join public.shifts w on w.cover_id = c.id where w.id = d.shift_id for no key update of c;
  end if;
  select * into d from public.day_pay w where w.id = p.pay_id for update;
  select * into p from public.pay_problems w where w.id = problem;
  if p.id is null or p.ended_at is not null then return; end if;

  if answer = 'hours' then
    select * into x from public.shifts w where w.id = d.shift_id and w.status = 'booked';
    if x.id is null then
      raise exception 'There is no such day.' using errcode = 'P0001', hint = 'day_gone';
    end if;
    perform private.check_hours(x, first, last);
    perform private.agree(x.id, first, last, 'team');
  elsif answer = 'paid' then
    update public.day_payments w set status = 'closed', cents = w.said_cents
    where w.id = p.payment_id and (w.status = 'missing' or w.cents < w.said_cents)
      and private.paid_cents(d.id) - (case when w.status = 'missing' then 0 else w.cents end) + w.said_cents <= d.cents;
    update public.day_payments w set status = 'closed' where w.pay_id = d.id and w.status = 'marked';
    rest := d.cents - private.paid_cents(d.id);
    if rest > 0 then
      insert into public.day_payments (pay_id, batch, cents, said_cents, paid_on, marked_at, status, close_at)
      values (d.id, gen_random_uuid(), rest, rest, (private.clock() at time zone d.zone)::date, private.clock(), 'closed', private.clock());
    end if;
  elsif answer = 'owed' then
    update public.day_payments w set status = 'missing', answered_at = private.clock() where w.pay_id = d.id and (w.status = 'marked' or (w.id = p.payment_id and w.status = 'closed'));
    update public.day_pay w set owed_at = private.clock(), reminders = 0 where w.id = d.id;
  end if;
  perform private.end_problem(d.id, 'team', answer);
  perform private.alert(person.id, 'pay_settled', 'We looked at your pay', format('See what we decided about %s.', private.pay_days_words(array[d.day])), '/pay/problem/' || d.id, false, private.clock() + interval '3 days')
  from (
    select h.owner_id as id from public.schools h where h.id = d.school_id
    union all select s.user_id from public.subs s where s.id = d.sub_id
  ) as person;
end;
$$;

-- Says that there is something to read, never what was said, who it is about or how much.
create function private.announce_pay_problem() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  site text;
begin
  select decrypted_secret into site from vault.decrypted_secrets where name = 'admin_url';
  perform private.post_to_discord('DISCORD_SIGNUPS_WEBHOOK_URL', jsonb_build_object(
    'embeds', jsonb_build_array(jsonb_build_object(
      'title', 'A sub has a problem with their pay',
      'description', rtrim(coalesce(nullif(site, ''), 'http://localhost:3000'), '/') || '/pay/' || new.id,
      'color', 14723100,
      'timestamp', now()
    ))
  ));
  return null;
exception when others then
  -- The team missing a post must never stop someone from telling us.
  raise warning 'Could not announce a pay problem: %', sqlerrm;
  return null;
end;
$$;
create trigger announce_pay_problem after insert on public.pay_problems
  for each row execute function private.announce_pay_problem();

-- What the apps call ------------------------------------------------------------------------------

create function public.my_pay(year integer default null) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.my_pay(year); $$;
create function public.mark_paid(batch uuid, days uuid[], how text, paid_on date, total integer) returns void
language sql security invoker set search_path = '' as $$ select private.mark_paid(batch, days, how, paid_on, total); $$;
create function public.undo_paid(batch uuid) returns void
language sql security invoker set search_path = '' as $$ select private.undo_paid(batch); $$;
create function public.answer_pay_problem(problem uuid, answer text, words text default null) returns void
language sql security invoker set search_path = '' as $$ select private.answer_pay_problem(problem, answer, words); $$;
create function public.answer_paid(batch uuid, got boolean) returns void
language sql security invoker set search_path = '' as $$ select private.answer_paid(batch, got); $$;
create function public.got_paid_anyway(pay uuid) returns void
language sql security invoker set search_path = '' as $$ select private.got_paid_anyway(pay); $$;
create function public.tell_pay_problem(pay uuid, kind text, words text default null, got_cents integer default null, real_in timestamptz default null, real_out timestamptz default null) returns void
language sql security invoker set search_path = '' as $$ select private.tell_pay_problem(pay, kind, words, got_cents, real_in, real_out); $$;
create function public.pay_is_fixed(problem uuid) returns void
language sql security invoker set search_path = '' as $$ select private.pay_is_fixed(problem); $$;
create function public.waiting_pay_problems() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.waiting_pay_problems(); $$;
create function public.open_pay_problem(problem uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.open_pay_problem(problem); $$;
create function public.settle_pay_problem(problem uuid, answer text, came_in timestamptz default null, went_out timestamptz default null) returns void
language sql security invoker set search_path = '' as $$ select private.settle_pay_problem(problem, answer, came_in, went_out); $$;

-- Access ------------------------------------------------------------------------------------------

revoke execute on function
  private.pay_cents(integer, timestamptz, timestamptz), private.paid_cents(uuid), private.has_problem(uuid), private.pay_school(), private.pay_sub(),
  private.pay_days_words(date[]), private.ping_pay(), private.hours_to_pay(), private.pay_left(), private.end_problem(uuid, text, text),
  private.can_say_not_paid(public.day_pay), private.tend_pay(), private.problem_view(public.pay_problems), private.announce_pay_problem(),
  private.ask(public.covers, uuid[], uuid, text),
  private.my_pay(integer), private.mark_paid(uuid, uuid[], text, date, integer), private.undo_paid(uuid), private.answer_pay_problem(uuid, text, text),
  private.answer_paid(uuid, boolean), private.got_paid_anyway(uuid), private.tell_pay_problem(uuid, text, text, integer, timestamptz, timestamptz), private.pay_is_fixed(uuid),
  private.waiting_pay_problems(), private.open_pay_problem(uuid), private.settle_pay_problem(uuid, text, timestamptz, timestamptz),
  public.my_pay(integer), public.mark_paid(uuid, uuid[], text, date, integer), public.undo_paid(uuid), public.answer_pay_problem(uuid, text, text),
  public.answer_paid(uuid, boolean), public.got_paid_anyway(uuid), public.tell_pay_problem(uuid, text, text, integer, timestamptz, timestamptz), public.pay_is_fixed(uuid),
  public.waiting_pay_problems(), public.open_pay_problem(uuid), public.settle_pay_problem(uuid, text, timestamptz, timestamptz)
  from public, anon, authenticated;
revoke execute on procedure private.run_days() from public, anon, authenticated;
-- Each of these works out who is asking by itself.
grant execute on function
  private.my_pay(integer), private.mark_paid(uuid, uuid[], text, date, integer), private.undo_paid(uuid), private.answer_pay_problem(uuid, text, text),
  private.answer_paid(uuid, boolean), private.got_paid_anyway(uuid), private.tell_pay_problem(uuid, text, text, integer, timestamptz, timestamptz), private.pay_is_fixed(uuid),
  private.waiting_pay_problems(), private.open_pay_problem(uuid), private.settle_pay_problem(uuid, text, timestamptz, timestamptz),
  public.my_pay(integer), public.mark_paid(uuid, uuid[], text, date, integer), public.undo_paid(uuid), public.answer_pay_problem(uuid, text, text),
  public.answer_paid(uuid, boolean), public.got_paid_anyway(uuid), public.tell_pay_problem(uuid, text, text, integer, timestamptz, timestamptz), public.pay_is_fixed(uuid),
  public.waiting_pay_problems(), public.open_pay_problem(uuid), public.settle_pay_problem(uuid, text, timestamptz, timestamptz)
  to authenticated;

-- No policies on purpose. The functions above are the only way in.
alter table public.day_pay enable row level security;
alter table public.day_payments enable row level security;
alter table public.pay_problems enable row level security;
revoke all on public.day_pay, public.day_payments, public.pay_problems from anon, authenticated;
grant all on public.day_pay, public.day_payments, public.pay_problems to service_role;
