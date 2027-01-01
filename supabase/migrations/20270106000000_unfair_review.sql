-- A review with wrong facts. Whoever it is about asks our team to look, once for each review, and a person decides.
-- We take one off only when a fact in it is wrong, never because it is a low rating.
--
-- Whoever wrote it hears nothing while we look, or when it stays. One we take off is marked and never deleted:
-- otherwise the other review of that day would hide again, and they could write a second one. Subs can ask now. The
-- table has a side, so schools can ask later.

-- Tables -------------------------------------------------------------------------------------------

alter table public.shift_reviews
  -- When whoever it is about first opened it. Their time to ask starts then.
  add column seen_at timestamptz,
  add column removed_at timestamptz;

-- When the sub first had the day plan open. Only our team sees it. Empty for days before this, and without a plan.
alter table public.shift_times add column plan_opened_at timestamptz;

create table public.review_asks (
  id uuid primary key default gen_random_uuid(),
  -- The review. No foreign key on purpose: the answer stays when the review goes with a deleted account.
  shift_id uuid not null,
  side text not null check (side in ('school', 'sub')),
  asked_by uuid not null references public.profiles (id) on delete cascade,
  -- Who wrote it and for which day, for when they are gone.
  with_name text not null,
  day date not null,
  -- What they say is wrong. 'mixed_up': it is about someone else, or another day.
  wrong text[] not null check (cardinality(wrong) > 0 and wrong <@ array['late', 'left_early', 'no_plan', 'mixed_up', 'other']),
  words text check (char_length(words) between 1 and 500),
  asked_at timestamptz not null,
  decide_by timestamptz not null,
  warned_at timestamptz,
  ended_at timestamptz,
  -- 'gone': the review went with a deleted account before we answered.
  answer text check (answer in ('removed', 'stays', 'gone')),
  -- The facts our team found wrong, and for one that stays, why.
  found text[] check (found <@ array['late', 'left_early', 'no_plan', 'mixed_up', 'other']),
  why text check (why in ('right', 'opinion', 'unclear')),
  decided_by uuid references public.profiles (id) on delete set null,
  unique (shift_id, side),
  constraint review_asks_whole check (
    (ended_at is null) = (answer is null)
    and (answer is not distinct from 'removed') = (coalesce(cardinality(found), 0) > 0)
    and (answer is not distinct from 'stays') = (why is not null)
  )
);
create index review_asks_asked_by_idx on public.review_asks (asked_by);
create index review_asks_decided_by_idx on public.review_asks (decided_by);
create index review_asks_open_idx on public.review_asks (decide_by) where ended_at is null;

-- Small helpers -----------------------------------------------------------------------------------

-- Who a review is about.
create function private.reviewed_person(r public.shift_reviews) returns uuid
language sql stable security definer set search_path = '' as $$
  select case r.side when 'school' then private.user_of(r.sub_id) else private.owner_of(r.school_id) end;
$$;

-- When it began to show: once both were in, or a week after the day.
create function private.review_shown_at(r public.shift_reviews) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select least(private.review_by(x), (select greatest(o.created_at, r.created_at) from public.shift_reviews o where o.shift_id = r.shift_id and o.side <> r.side))
  from public.shifts x where x.id = r.shift_id;
$$;

-- Two weeks after they first saw it, and never later than 30 days after it shows. For one they did not open yet, as
-- if they open it now. Days our team had them paused do not count.
create function private.review_ask_by(r public.shift_reviews) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select b.until + coalesce((
    select sum(coalesce(p.ended_at, private.clock()) - greatest(p.made_at, b.shown)) from public.team_pauses p
    where p.person = private.reviewed_person(r) and p.made_at < b.until and coalesce(p.ended_at, private.clock()) > b.shown
  ), interval '0')
  from (select s.shown, least(coalesce(r.seen_at, private.clock()) + interval '14 days', s.shown + interval '30 days') as until from (select private.review_shown_at(r) as shown) s) b;
$$;

-- Of these, the facts this review can have wrong. What it does not say can't be wrong in it. "Hard time with kids" and
-- the stars are how someone saw it, so they are not here.
create function private.checkable(r public.shift_reviews, facts text[]) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(cardinality(facts) > 0 and facts <@ (array['mixed_up', 'other'] || r.tags) and facts <@ array['late', 'left_early', 'no_plan', 'mixed_up', 'other'], false);
$$;

-- What was there already ------------------------------------------------------------------------------------

-- As before, without the ones we took off.
create or replace function private.sub_rating(sub uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when count(*) >= 3 then jsonb_build_object('stars', round(avg(r.stars), 1), 'count', count(*)) end
  from public.shift_reviews r where r.sub_id = sub and r.side = 'school' and r.removed_at is null and private.review_shows(r);
$$;
create or replace function private.school_rating(school uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when count(*) >= 3 then jsonb_build_object('again', count(*) filter (where r.again), 'count', count(*)) end
  from public.shift_reviews r where r.school_id = school and r.side = 'sub' and r.removed_at is null and private.review_shows(r);
$$;

-- As before. Of one we took off, the other side only hears that.
create or replace function private.review_view(x public.shifts, wrote text, reader text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when r.removed_at is not null and wrote <> reader then '{"removed": true}'::jsonb else jsonb_strip_nulls(jsonb_build_object(
    'stars', r.stars, 'tags', to_jsonb(r.tags), 'answers', r.answers, 'again', case when wrote = reader then r.again end, 'removed', case when r.removed_at is not null then true end)) end
  from public.shift_reviews r where r.shift_id = x.id and r.side = wrote and (wrote = reader or private.review_shows(r));
$$;

create or replace function private.record_of(school uuid, sub uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'covered', (select count(*) from public.shift_times t where (t.school_id = school or t.sub_id = sub) and t.state = 'agreed'),
    'late_cancels', (select count(*) from public.shift_marks m where (m.school_id = school or m.sub_id = sub) and m.kind = 'cancel' and private.mark_counts(m)),
    'no_shows', (select count(*) from public.shift_marks m where (m.school_id = school or m.sub_id = sub) and m.kind = 'no_show' and private.mark_counts(m)),
    'cancelled_late', (select count(*) from public.school_cancels c where c.school_id = school and c.short and c.reason is distinct from 'closed'),
    'closed_days', (select count(*) from public.school_closures c where c.school_id = school and c.undone_at is null),
    'stars', case when sub is not null then (select round(avg(r.stars), 1) from public.shift_reviews r where r.sub_id = sub and r.side = 'school' and r.removed_at is null) end,
    'reviews', (select count(*) from public.shift_reviews r where r.removed_at is null and ((r.school_id = school and r.side = 'sub') or (r.sub_id = sub and r.side = 'school')))
  );
end;
$$;

create trigger ping_removed after update of removed_at on public.shift_reviews for each row execute function private.ping_times();

-- Keeps when a plan was first open. Reading it must never fail because of this.
create function private.plan_opened(shift uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  update public.shift_times t set plan_opened_at = private.clock()
  where t.shift_id = shift and t.sub_id = private.pay_sub() and t.plan_opened_at is null
    and exists (select 1 from public.shifts x join public.teacher_plans p on p.teacher_id = x.teacher_id where x.id = shift and (p.steps <> '[]' or p.places is not null or p.emergency is not null));
exception when others then
  raise warning 'Could not keep that a plan was opened: %', sqlerrm;
  perform private.report_error('functions', 'keeping that a day plan was opened', sqlerrm, sqlstate, null, null, null, false);
end;
$$;
create or replace function public.day_plan(shift uuid) returns jsonb
language plpgsql volatile security invoker set search_path = '' as $$
#variable_conflict use_variable
declare
  plan jsonb := private.day_plan(shift);
begin
  if plan is not null then perform private.plan_opened(shift); end if;
  return plan;
end;
$$;

-- What each side sees -------------------------------------------------------------------------------

-- Every review about a sub that shows, the newest first. `ask_by` is empty when there is nothing to ask any more.
-- "Again" is never in here. Of one we took off, only that stays, for a month.
create function private.reviews_of_sub(sub uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(l.one order by l.at desc), '[]') from (
    select s.at, jsonb_strip_nulls(jsonb_build_object(
      'id', r.shift_id, 'who', h.name, 'day', x.day, 'shown_at', s.at, 'stars', case when r.removed_at is null then r.stars end, 'tags', case when r.removed_at is null then to_jsonb(r.tags) end, 'new', r.seen_at is null and r.removed_at is null,
      'ask_by', case when r.removed_at is null and a.id is null and r.stars < 5 and b.until > private.clock() then b.until end,
      'ask', case when a.id is not null then jsonb_build_object('at', a.asked_at, 'decide_by', a.decide_by, 'ended_at', a.ended_at, 'answer', a.answer, 'why', a.why) end
    )) as one
    from public.shift_reviews r join public.shifts x on x.id = r.shift_id join public.schools h on h.id = r.school_id
    cross join lateral (select private.review_shown_at(r) as at) s
    cross join lateral (select private.review_ask_by(r) as until) b
    left join public.review_asks a on a.shift_id = r.shift_id and a.side = r.side
    where r.sub_id = sub and r.side = 'school' and s.at <= private.clock() and (r.removed_at is null or r.removed_at > private.clock() - interval '30 days')
    union all
    select a.ended_at, jsonb_build_object('id', a.shift_id, 'who', a.with_name, 'day', a.day, 'shown_at', a.ended_at, 'new', false,
      'ask', jsonb_build_object('at', a.asked_at, 'decide_by', a.decide_by, 'ended_at', a.ended_at, 'answer', a.answer))
    from public.review_asks a where a.asked_by = private.user_of(sub) and a.side = 'school' and a.answer = 'gone' and a.ended_at > private.clock() - interval '30 days'
    order by 1 desc limit 100
  ) l;
$$;

-- What a school wrote and we took off, for a month. Never that someone asked.
create function private.reviews_taken(school uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.shift_id, 'who', private.name_of_sub(r.sub_id), 'day', x.day, 'shown_at', r.removed_at, 'new', false, 'found', a.found) order by r.removed_at desc), '[]')
  from public.shift_reviews r join public.shifts x on x.id = r.shift_id left join public.review_asks a on a.shift_id = r.shift_id and a.side = r.side
  where r.school_id = school and r.side = 'school' and r.removed_at > private.clock() - interval '30 days';
$$;

alter function private.sub_shifts() rename to sub_shifts_base;
create function private.sub_shifts() returns jsonb
language sql stable security definer set search_path = '' as $$ select private.sub_shifts_base() || jsonb_build_object('reviews', private.reviews_of_sub(private.pay_sub())); $$;
alter function private.school_days() rename to school_days_base;
create function private.school_days() returns jsonb
language sql stable security definer set search_path = '' as $$ select private.school_days_base() || jsonb_build_object('reviews', private.reviews_taken(private.pay_school())); $$;

-- They opened it, so their two weeks start.
create function private.see_review(shift uuid) returns void
language sql security definer set search_path = '' as $$
  update public.shift_reviews r set seen_at = private.clock()
  where r.shift_id = see_review.shift and r.side = 'school' and r.sub_id = private.pay_sub() and r.seen_at is null and private.review_shows(r);
$$;

create function private.ask_about_review(shift uuid, wrong text[], words text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  me uuid := private.open_sub();
  current public.shift_reviews;
  said text := nullif(btrim(words), '');
  ask uuid;
begin
  perform private.say_held();
  select * into current from public.shift_reviews r where r.shift_id = shift and r.side = 'school' and r.sub_id = me for update;
  if current.shift_id is null or not private.review_shows(current) then
    raise exception 'There is no such review.' using errcode = 'P0001', hint = 'review_gone';
  end if;
  -- Once for each review. Sending it twice changes nothing.
  if current.removed_at is not null or exists (select 1 from public.review_asks a where a.shift_id = shift and a.side = 'school') then return; end if;
  if current.stars = 5 or private.review_ask_by(current) <= private.clock() then
    raise exception 'The time to ask is over.' using errcode = 'P0001', hint = 'review_late';
  end if;
  if not private.checkable(current, wrong) or ('other' = any (wrong) and said is null) then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  insert into public.review_asks (shift_id, side, asked_by, with_name, day, wrong, words, asked_at, decide_by)
  select shift, 'school', private.user_of(me), h.name, x.day, array(select distinct unnest(wrong) order by 1), said, private.clock(), private.clock() + interval '3 days'
  from public.shifts x join public.schools h on h.id = x.school_id where x.id = shift
  returning id into ask;
  update public.shift_reviews r set seen_at = private.clock() where r.shift_id = shift and r.side = 'school' and r.seen_at is null;
  perform private.tell_team('Someone asks us to look at a review', '/reviews/' || ask, false);
end;
$$;

-- Only whoever asked. The other side must not notice that something happened.
create function private.ping_review_ask() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'days', 'person:' || new.asked_by, true);
  return null;
exception when others then
  -- The app also looks again whenever it is opened.
  raise warning 'Could not ping about a review: %', sqlerrm;
  return null;
end;
$$;
create trigger ping_review_ask after insert or update of ended_at on public.review_asks for each row execute function private.ping_review_ask();

-- A lock screen never says more than this.
create function private.tell_about_review(person uuid, shift uuid) returns void
language sql security definer set search_path = '' as $$
  select private.alert(person, 'account', 'News from Subloom', 'Please open the app to read it.', '/reviews/' || shift, false, private.clock() + interval '7 days');
$$;

-- The review went with a deleted account, so there is nothing left to decide.
create function private.review_is_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  person uuid;
begin
  update public.review_asks a set ended_at = private.clock(), answer = 'gone' where a.shift_id = old.shift_id and a.side = old.side and a.ended_at is null returning a.asked_by into person;
  if person is not null then perform private.tell_about_review(person, old.shift_id); end if;
  return null;
exception when others then
  -- Deleting an account must never fail because of this.
  raise warning 'Could not close a question about a review: %', sqlerrm;
  perform private.report_error('functions', 'closing a question about a review', sqlerrm, sqlstate, null, null, null, false);
  return null;
end;
$$;
create trigger review_is_gone after delete on public.shift_reviews for each row execute function private.review_is_gone();

-- Our team ---------------------------------------------------------------------------------------------

create function private.waiting_review_asks() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_team();
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'since', a.asked_at, 'decide_by', a.decide_by, 'name', p.full_name, 'about', a.with_name) order by a.asked_at)
    from public.review_asks a join public.profiles p on p.id = a.asked_by where a.ended_at is null
  ), '[]');
end;
$$;

-- The review, what they say, and what we know of that day. Never "again": our team does not need it to decide.
create function private.open_review_ask(ask uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  perform private.need_team();
  return (
    select jsonb_build_object(
      'id', a.id, 'day', a.day, 'with_name', a.with_name, 'wrong', a.wrong, 'words', a.words, 'asked_at', a.asked_at, 'decide_by', a.decide_by,
      'ended_at', a.ended_at, 'answer', a.answer, 'found', a.found, 'why', a.why,
      'review', case when r.shift_id is not null then jsonb_build_object('stars', r.stars, 'tags', r.tags, 'at', r.created_at) end,
      'facts', case when x.id is not null then jsonb_build_object(
        'zone', private.zone_of(h.zip), 'starts_at', x.starts_at, 'ends_at', x.ends_at, 'booked_at', x.booked_at, 'has_plan', p.teacher_id is not null, 'plan_changed_at', p.updated_at, 'plan_opened_at', t.plan_opened_at,
        'leaving', (select jsonb_build_object('said_at', l.said_at, 'leave_by', l.leave_by, 'taken_at', l.taken_at) from public.shift_leaves l where l.shift_id = x.id and l.sub_id = r.sub_id and l.back_at is null),
        'due_at', private.due_at(x, t), 'on_way', t.on_way, 'on_way_at', t.on_way_at, 'in_at', t.in_at, 'in_by', t.in_by, 'out_at', t.out_at, 'fixed', t.fixed,
        'state', t.state, 'said_in', t.said_in, 'said_out', t.said_out, 'final_in', t.final_in, 'final_out', t.final_out, 'agreed_by', t.agreed_by
      ) end,
      'school', case when h.id is not null then jsonb_build_object('id', h.id, 'name', h.name, 'person', o.full_name, 'phone', o.phone) end,
      'sub', jsonb_build_object('id', s.id, 'name', me.full_name, 'phone', me.phone),
      'asked', (select count(*) from public.review_asks b where b.asked_by = a.asked_by), 'removed', (select count(*) from public.review_asks b where b.asked_by = a.asked_by and b.answer = 'removed'),
      -- What a yes would do to their stars.
      'rating', (select jsonb_build_object('count', count(*), 'stars', round(avg(w.stars), 1), 'count_without', count(*) filter (where w.shift_id <> a.shift_id), 'stars_without', round(avg(w.stars) filter (where w.shift_id <> a.shift_id), 1))
        from public.shift_reviews w where w.sub_id = s.id and w.side = 'school' and w.removed_at is null and private.review_shows(w))
    )
    from public.review_asks a join public.profiles me on me.id = a.asked_by left join public.subs s on s.user_id = me.id
    left join public.shift_reviews r on r.shift_id = a.shift_id and r.side = a.side left join public.shifts x on x.id = r.shift_id
    left join public.shift_times t on t.shift_id = x.id and t.sub_id = r.sub_id left join public.teacher_plans p on p.teacher_id = x.teacher_id
    left join public.schools h on h.id = r.school_id left join public.profiles o on o.id = h.owner_id
    where a.id = ask
  );
end;
$$;

-- `facts` are the facts that are wrong, for one we take off. `why` is for one that stays.
create function private.decide_review_ask(ask uuid, answer text, facts text[], why text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  a public.review_asks;
  r public.shift_reviews;
begin
  perform private.need_team();
  -- The review first, as asking does, so the two never wait for each other.
  select w.* into r from public.shift_reviews w join public.review_asks b on b.shift_id = w.shift_id and b.side = w.side where b.id = ask for update of w;
  select * into a from public.review_asks b where b.id = ask for update;
  if a.id is null or a.ended_at is not null or r.shift_id is null then
    raise exception 'Someone answered this already.' using errcode = 'P0001', hint = 'changed';
  end if;
  if answer is distinct from 'removed' and answer is distinct from 'stays'
    or (answer = 'removed' and not private.checkable(r, facts))
    or (answer = 'stays' and (why is null or why not in ('right', 'opinion', 'unclear')))
  then
    raise exception 'Something is missing.' using errcode = 'P0001', hint = 'incomplete';
  end if;
  if answer = 'removed' then
    update public.shift_reviews w set removed_at = private.clock() where w.shift_id = r.shift_id and w.side = r.side;
  end if;
  update public.review_asks b set ended_at = private.clock(), answer = answer, found = case when answer = 'removed' then array(select distinct unnest(facts) order by 1) end,
    why = case when answer = 'stays' then why end, decided_by = (select auth.uid())
  where b.id = ask;
  perform private.tell_about_review(a.asked_by, a.shift_id);
  -- Whoever wrote it only hears about one that is gone.
  if answer = 'removed' then
    perform private.tell_about_review(case r.side when 'school' then private.owner_of(r.school_id) else private.user_of(r.sub_id) end, a.shift_id);
  end if;
end;
$$;

-- What the job does -----------------------------------------------------------------------------------

create function private.tend_review_asks() returns void
language plpgsql security definer set search_path = '' as $$
declare
  one uuid;
begin
  for one in
    update public.review_asks a set warned_at = private.clock() where a.ended_at is null and a.warned_at is null and a.decide_by <= private.clock() + interval '12 hours' returning a.id
  loop
    perform private.tell_team('Decide about this review within 12 hours. We promised.', '/reviews/' || one, true);
  end loop;
exception when others then
  raise warning 'Could not look after the reviews: %', sqlerrm;
  perform private.report_error('functions', 'looking after questions about reviews', sqlerrm, sqlstate, null, null, null, false);
end;
$$;
select cron.schedule('review-asks', '*/10 * * * *', 'select private.tend_review_asks()');
-- What someone wrote is not needed for long. That they asked is, to see who asks about every review.
select cron.schedule('forget-review-words', '25 9 * * *', $$update public.review_asks set words = null where words is not null and ended_at < now() - interval '90 days'$$);

-- Activity -------------------------------------------------------------------------------------------------

-- As before, with questions about a review. Never which review, or why.
create or replace function private.note_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  adds boolean := tg_op = 'INSERT';
  owner uuid;
  person uuid;
  day text;
  pay public.day_pay;
begin
  case tg_table_name
  when 'schools', 'subs' then
    if tg_op = 'DELETE' then
      perform private.note(null, null, null, 'gone', case tg_table_name when 'schools' then 'A school deleted its account' else 'A sub deleted their account' end);
      return null;
    end if;
    person := case tg_table_name when 'schools' then to_jsonb(new) ->> 'owner_id' else to_jsonb(new) ->> 'user_id' end;
    if adds then
      perform private.note(rtrim(tg_table_name, 's'), person, null, 'joining', 'started a sign-up');
    elsif new.status is distinct from old.status and new.status <> 'draft' then
      perform private.note(rtrim(tg_table_name, 's'), person, null, case when new.status in ('in_review', 'waitlist') then 'joining' else 'decision' end,
        case new.status
          when 'in_review' then case when old.status = 'needs_more' or old.reviewed_at is not null then 'sent their sign-up again' else 'sent their sign-up' end
          when 'waitlist' then 'joined the waitlist'
          when 'approved' then 'was approved'
          when 'needs_more' then 'was asked for one more thing'
          else 'was declined'
        end);
    end if;
    if tg_table_name = 'subs' and not adds then
      if (new.paused_at is null) <> (old.paused_at is null) then
        perform private.note('sub', person, null, 'pause', case when new.paused_at is null then 'is back from a break' else 'is taking a break' end);
      end if;
    end if;

  when 'school_reviews' then
    perform private.note('school', private.owner_of(new.school_id), null, 'decision', 'Our decision about their sign-up', 'email');
  when 'sub_reviews' then
    perform private.note('sub', private.user_of(new.sub_id), null, 'decision', 'Our decision about their sign-up', 'email');

  when 'sub_credentials' then
    person := private.user_of(new.sub_id);
    if adds then
      perform private.note('sub', person, null, 'credential', 'added a credential');
    elsif new.status in ('checked', 'not_confirmed') and new.status is distinct from old.status then
      perform private.note('sub', person, null, 'decision', case new.status when 'checked' then 'had a credential checked' else 'has a credential we could not confirm' end);
    end if;

  when 'sub_vouches' then
    select private.user_of(p.sub_id) into person from public.sub_places p where p.id = new.place_id;
    perform private.note(null, null, person, 'vouch', case when new.reminded_at is not null then 'Reminder: can you vouch for {other}?' else 'Can you vouch for {other}?' end, 'email',
      coalesce(nullif(private.first_name(new.name), ''), 'Someone'));
  when 'sub_vouch_answers' then
    perform private.note('sub', private.user_of(new.sub_id), null, 'vouch', 'got an answer from a past job');

  when 'known_invites' then
    perform private.note(null, null, private.owner_of(new.school_id), 'invite', case when new.reminded_at is not null then 'Reminder: {other} asks you to join' else '{other} asks you to join' end, 'email',
      coalesce(nullif(private.first_name(new.name), ''), 'Someone'));

  when 'matches' then
    owner := private.owner_of(new.school_id);
    person := private.user_of(new.sub_id);
    if adds then
      if new.status = 'talking' then
        perform private.note('school', owner, person, 'yes', 'said yes to {other}');
      else
        perform private.note('school', owner, person, 'invite', 'invited {other} to the bench');
      end if;
      return null;
    end if;
    if new.status is distinct from old.status then
      case new.status
      when 'talking' then perform private.note('sub', person, owner, 'yes', 'said yes to {other}');
      when 'declined' then perform private.note('sub', person, owner, 'no', 'said no to {other}');
      when 'bench' then perform private.note('sub', person, owner, 'bench', 'joined the bench of {other}');
      when 'ended' then
        if new.ended_by = 'sub' then
          perform private.note('sub', person, owner, 'no', case when old.status = 'bench' then 'left the bench of {other}' else 'stopped talking with {other}' end);
        elsif new.ended_by = 'school' then
          perform private.note('school', owner, person, 'no', case old.status when 'bench' then 'took {other} off the bench' when 'invited' then 'took back the invite to {other}' else 'stopped talking with {other}' end);
        else
          perform private.note('school', owner, person, 'no', 'is no longer matched with {other}');
        end if;
      else null;
      end case;
    end if;
    if new.status = 'bench' and old.status = 'bench' and (new.paused_at is null) <> (old.paused_at is null) then
      perform private.note('school', owner, person, 'pause', case when new.paused_at is null then 'can ask {other} again' else 'paused {other}' end);
    end if;
    if new.invite_emailed_at is not null and old.invite_emailed_at is null then
      perform private.note('sub', person, owner, 'invite', 'You are invited to a bench', 'email');
    end if;
    if new.answer_emailed_at is not null and old.answer_emailed_at is null then
      perform private.note('school', owner, person, 'invite', 'An answer to your invite', 'email');
    end if;
    if new.sub_news_emailed_at is not null and new.sub_news_emailed_at is distinct from old.sub_news_emailed_at then
      perform private.note('sub', person, owner, 'chat', 'News in your chat', 'email');
    end if;
    if new.school_news_emailed_at is not null and new.school_news_emailed_at is distinct from old.school_news_emailed_at then
      perform private.note('school', owner, person, 'chat', 'News in your chat', 'email');
    end if;

  when 'match_messages' then
    -- Once an hour is enough to see that they talk.
    if exists (
      select 1 from public.match_messages m
      where m.match_id = new.match_id and m.side = new.side and m.id <> new.id and m.created_at > new.created_at - interval '1 hour'
    ) then return null; end if;
    select private.owner_of(m.school_id), private.user_of(m.sub_id) into owner, person from public.matches m where m.id = new.match_id;
    if new.side = 'school' then
      perform private.note('school', owner, person, 'chat', 'wrote to {other}');
    else
      perform private.note('sub', person, owner, 'chat', 'wrote to {other}');
    end if;
  when 'match_reports' then
    perform private.note(null, null, null, 'problem', case when private.is_urgent(new) then 'A safety report came in' else 'A chat was reported' end);

  when 'team_pauses' then
    perform private.note(null, null, null, 'pause', case when adds then 'Our team paused an account' when new.ended_as = 'back' then 'Our team ended a pause' else 'Our team took a paused account off' end);
  when 'team_asks' then
    perform private.note(null, null, null, 'joining', case new.kind when 'call' then 'Someone asked us to call' else 'Someone asked us to look at their sign-up again' end);

  when 'lost_emails' then
    perform private.note(null, null, null, 'joining', 'Someone lost their email and asked us for help');
  when 'email_changes' then
    if new.not_me_at is not null and old.not_me_at is null then
      perform private.note(null, null, null, 'problem', 'Someone said a new email was not them');
    elsif new.settled_as = 'back' and old.settled_as is null then
      perform private.note(null, null, null, 'decision', 'Our team put an old email back');
    elsif new.changed_at is not null and old.changed_at is null then
      perform private.note((select p.role from public.profiles p where p.id = new.person), new.person, null, 'joining', case when new.lost_id is not null then 'got back in with a new email' else 'changed their email' end);
    end if;

  when 'bench_requests' then
    owner := private.owner_of(new.school_id);
    person := private.user_of(new.sub_id);
    if adds then
      perform private.note('sub', person, owner, 'invite', 'asked to join {other}');
      return null;
    end if;
    -- A yes makes a match, which has its own line.
    if new.status is distinct from old.status then
      if new.status = 'declined' then
        perform private.note('school', owner, person, 'no', 'said no to {other}');
      elsif new.status = 'taken_back' then
        perform private.note('sub', person, owner, 'no', 'took back the request to {other}');
      end if;
    end if;
    if new.emailed_at is not null and old.emailed_at is null then
      perform private.note('school', owner, person, 'invite', 'A sub wants to join your bench', 'email');
    end if;
    if new.answer_emailed_at is not null and old.answer_emailed_at is null then
      perform private.note('sub', person, owner, 'invite', 'An answer to your request', 'email');
    end if;

  when 'shifts' then
    owner := private.owner_of(new.school_id);
    day := private.day_name(new.day);
    if adds then
      perform private.note('school', owner, null, 'ask', 'needs a sub for ' || day);
      return null;
    end if;
    if new.status is not distinct from old.status then return null; end if;
    person := private.user_of(coalesce(new.sub_id, old.sub_id));
    case new.status
    when 'booked' then perform private.note('sub', person, owner, 'yes', 'said yes to {other} for ' || day);
    when 'nobody' then perform private.note('school', owner, null, 'problem', 'has no one for ' || day);
    when 'handled' then perform private.note('school', owner, null, 'day', 'found another way for ' || day);
    when 'cancelled' then
      if new.cancelled_by = 'school' and old.status = 'booked' then
        perform private.note('school', owner, person, 'no', 'cancelled ' || day || ' with {other}');
      elsif new.cancelled_by = 'school' then
        perform private.note('school', owner, null, 'day', 'needs no sub any more for ' || day);
      elsif person is null then
        perform private.note('school', owner, null, 'no', 'had ' || day || ' called off');
      else
        perform private.note('school', owner, person, 'no', 'had ' || day || ' with {other} called off');
      end if;
    else
      -- A sub who can't come after all has a mark, which has its own line.
      if old.status in ('nobody', 'handled') then
        perform private.note('school', owner, null, 'ask', 'is asking again for ' || day);
      end if;
    end case;

  when 'asks' then
    select private.owner_of(c.school_id) into owner from public.covers c where c.id = new.cover_id;
    perform private.note('sub', private.user_of(new.sub_id), owner, 'no', case new.status when 'passed' then 'passed on a day at {other}' else 'did not answer {other} in time' end);

  when 'shift_times' then
    owner := private.owner_of(new.school_id);
    person := private.user_of(new.sub_id);
    select private.day_name(x.day) into day from public.shifts x where x.id = new.shift_id;
    if new.sure_at is not null and old.sure_at is null then
      perform private.note('sub', person, owner, 'day', 'is sure about ' || day || ' at {other}');
    end if;
    if new.on_way is not null and new.on_way is distinct from old.on_way then
      perform private.note('sub', person, owner, 'clock', case new.on_way when 'almost' then 'is almost at {other}' else 'is running late for {other}' end);
    end if;
    if new.in_at is not null and old.in_at is null then
      if new.in_by = 'school' then
        perform private.note('school', owner, person, 'clock', 'says {other} is there');
      else
        perform private.note('sub', person, owner, 'clock', 'clocked in at {other}');
      end if;
    end if;
    if new.out_at is not null and old.out_at is null then
      perform private.note('sub', person, owner, 'clock', 'clocked out at {other}');
    end if;
    if new.went = 'happened' and old.went is distinct from new.went then
      perform private.note('sub', person, owner, 'problem', 'left {other} a note about something that happened');
    end if;
    if new.state is distinct from old.state then
      case new.state
      when 'changed' then perform private.note('school', owner, person, 'hours', 'changed the hours of {other} for ' || day);
      when 'answered' then perform private.note('sub', person, owner, 'hours', 'sees the hours at {other} differently for ' || day);
      when 'disputed' then perform private.note('school', owner, person, 'problem', 'asked our team about the hours of {other} for ' || day);
      when 'agreed' then perform private.note('school', owner, person, 'hours', 'and {other} have their hours for ' || day);
      else null;
      end case;
    end if;

  when 'school_closures' then
    -- One line for everything that was closed or opened in one tap.
    if exists (
      select 1 from public.school_closures c where c.school_id = new.school_id and c.day < new.day
        and case when adds then c.made_at = new.made_at else c.undone_at = new.undone_at end
    ) then return null; end if;
    select private.pay_days_words(array_agg(c.day order by c.day)) into day from public.school_closures c
    where c.school_id = new.school_id and case when adds then c.made_at = new.made_at else c.undone_at = new.undone_at end;
    perform private.note('school', private.owner_of(new.school_id), null, 'day', case when adds then 'is closed for ' else 'is open again for ' end || day);

  when 'day_pay' then
    perform private.note('school', private.owner_of(new.school_id), private.user_of(new.sub_id), 'pay', 'pays {other} for short notice on ' || private.day_name(new.day));

  when 'shift_leaves' then
    owner := private.owner_of(new.school_id);
    person := private.user_of(new.sub_id);
    if new.back_at is not null and (adds or old.back_at is null) then
      perform private.note('sub', person, owner, 'clock', 'can stay at {other} after all');
    elsif new.taken_at is not null and (adds or old.taken_at is null) then
      perform private.note('school', owner, person, 'clock', 'has someone with the kids, so {other} can go');
    elsif new.back_at is null and (adds or old.back_at is not null) then
      perform private.note('sub', person, owner, 'problem', 'has to leave {other} early');
    end if;

  when 'shift_reviews' then
    owner := private.owner_of(new.school_id);
    person := private.user_of(new.sub_id);
    if new.side = 'school' then
      perform private.note('school', owner, person, 'review', 'reviewed {other}');
    else
      perform private.note('sub', person, owner, 'review', 'reviewed {other}');
    end if;

  when 'review_asks' then
    if adds then
      perform private.note((select p.role from public.profiles p where p.id = new.asked_by), new.asked_by, null, 'review', 'asked us to look at a review');
    elsif new.answer in ('removed', 'stays') and old.answer is null then
      perform private.note(null, null, null, 'decision', case new.answer when 'removed' then 'Our team took a review off' else 'Our team kept a review' end);
    end if;

  when 'shift_marks' then
    owner := private.owner_of(new.school_id);
    person := private.user_of(new.sub_id);
    if new.kind = 'cancel' then
      perform private.note('sub', person, owner, 'no', 'can not come to {other} on ' || private.day_name(new.day));
    else
      perform private.note('school', owner, person, 'problem', 'says {other} did not come on ' || private.day_name(new.day));
    end if;

  when 'day_payments' then
    select * into pay from public.day_pay d where d.id = new.pay_id;
    owner := private.owner_of(pay.school_id);
    person := private.user_of(pay.sub_id);
    day := private.day_name(pay.day);
    if not adds and new.status is not distinct from old.status then return null; end if;
    case new.status
    when 'marked' then perform private.note('school', owner, person, 'pay', 'marked ' || day || ' as paid for {other}');
    when 'undone' then perform private.note('school', owner, person, 'pay', 'took back that ' || day || ' was paid for {other}');
    when 'got' then
      -- Less than the school said comes with a problem, which has its own line.
      if new.cents >= new.said_cents then
        perform private.note('sub', person, owner, 'pay', 'got paid ' || case when owner is not null then 'by {other} ' else '' end || 'for ' || day);
      end if;
    else null;
    end case;

  when 'pay_problems' then
    select * into pay from public.day_pay d where d.id = new.pay_id;
    owner := private.owner_of(pay.school_id);
    person := private.user_of(pay.sub_id);
    perform private.note('sub', person, owner, case when adds then 'problem' else 'pay' end,
      case when adds then 'has a question about pay ' else 'has a settled pay question ' end
        -- The pay is kept when a school leaves.
        || case when owner is null then '' when adds then 'from {other} ' else 'with {other} ' end || 'for ' || private.day_name(pay.day));
  else null;
  end case;
  return null;
exception when others then
  raise warning 'Could not note activity on %: %', tg_table_name, sqlerrm;
  return null;
end;
$$;

create trigger note_activity after insert or update of answer on public.review_asks for each row execute function private.note_activity();

-- The API --------------------------------------------------------------------------------------------

create function public.see_review(shift uuid) returns void
language sql security invoker set search_path = '' as $$ select private.see_review(shift); $$;
create function public.ask_about_review(shift uuid, wrong text[], words text default null) returns void
language sql security invoker set search_path = '' as $$ select private.ask_about_review(shift, wrong, words); $$;
create function public.waiting_review_asks() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.waiting_review_asks(); $$;
create function public.open_review_ask(ask uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.open_review_ask(ask); $$;
create function public.decide_review_ask(ask uuid, answer text, facts text[] default null, why text default null) returns void
language sql security invoker set search_path = '' as $$ select private.decide_review_ask(ask, answer, facts, why); $$;

-- Access ---------------------------------------------------------------------------------------------

revoke execute on function
  private.reviewed_person(public.shift_reviews), private.review_shown_at(public.shift_reviews), private.review_ask_by(public.shift_reviews), private.checkable(public.shift_reviews, text[]),
  private.plan_opened(uuid), private.reviews_of_sub(uuid), private.reviews_taken(uuid), private.sub_shifts(), private.school_days(), private.see_review(uuid), private.ask_about_review(uuid, text[], text),
  private.ping_review_ask(), private.tell_about_review(uuid, uuid), private.review_is_gone(), private.waiting_review_asks(), private.open_review_ask(uuid), private.decide_review_ask(uuid, text, text[], text), private.tend_review_asks(),
  public.see_review(uuid), public.ask_about_review(uuid, text[], text), public.waiting_review_asks(), public.open_review_ask(uuid), public.decide_review_ask(uuid, text, text[], text)
  from public, anon, authenticated;
-- Each of these works out who is asking by itself.
grant execute on function
  private.plan_opened(uuid), private.see_review(uuid), private.ask_about_review(uuid, text[], text), private.waiting_review_asks(), private.open_review_ask(uuid), private.decide_review_ask(uuid, text, text[], text),
  public.see_review(uuid), public.ask_about_review(uuid, text[], text), public.waiting_review_asks(), public.open_review_ask(uuid), public.decide_review_ask(uuid, text, text[], text)
  to authenticated;

-- No policies on purpose. The functions above are the only way in.
alter table public.review_asks enable row level security;
revoke all on public.review_asks from anon, authenticated;
grant all on public.review_asks to service_role;
