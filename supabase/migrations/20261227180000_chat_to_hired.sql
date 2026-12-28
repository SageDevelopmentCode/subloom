-- From a yes to the bench: chat, an interview, the background check, a visit and the last papers.
--
-- Every step goes through a function that checks the one before it, so nobody reaches the bench without
-- a saved check. We keep who ran a check and when it finished, and never what it said.

-- Tables ---------------------------------------------------------------------------------------

alter table public.matches
  -- The school runs the check with a company of its own.
  add column check_ordered_at timestamptz,
  add column check_company text check (char_length(check_company) between 2 and 80),
  add column check_finished_on date,
  add column check_saved_at timestamptz,
  -- What the school ticks off before hiring. Null means not yet.
  add column hire_list_at timestamptz,
  add column hire_papers_at timestamptz,
  add column hire_pay_at timestamptz,
  -- The last thing the other side did, for the dot and the email.
  add column school_news text,
  add column school_news_at timestamptz,
  add column school_news_emailed_at timestamptz,
  add column sub_news text,
  add column sub_news_at timestamptz,
  add column sub_news_emailed_at timestamptz,
  add constraint matches_check_is_whole check (
    (check_saved_at is null) = (check_company is null) and (check_saved_at is null) = (check_finished_on is null)
  ),
  add constraint matches_bench_is_earned check (
    status <> 'bench' or (check_saved_at is not null and hire_list_at is not null and hire_papers_at is not null and hire_pay_at is not null)
  );

create table public.match_messages (
  -- Made on the phone, so trying again never sends the same message twice.
  id uuid primary key,
  place bigint generated always as identity,
  match_id uuid not null references public.matches (id) on delete cascade,
  side text not null check (side in ('school', 'sub')),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index match_messages_match_id_idx on public.match_messages (match_id, place desc);

-- An interview or a visit. The school offers up to three times and the sub picks one.
create table public.match_times (
  match_id uuid not null references public.matches (id) on delete cascade,
  kind text not null check (kind in ('interview', 'visit')),
  offered timestamptz[] not null default '{}' check (cardinality(offered) <= 3),
  -- Only the video services below. Anything else could be a link to somewhere harmful.
  link text check (
    char_length(link) <= 500
    and link ~* '^https://([a-z0-9-]+\.)*(zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|facetime\.apple\.com)/[^\s]+$'
  ),
  picked timestamptz,
  -- The sub can't make any of them. New times clear it.
  refused_at timestamptz,
  done_at timestamptz,
  skipped_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (match_id, kind),
  constraint match_times_picks_an_offer check (picked is null or picked = any (offered)),
  constraint match_times_interview_needs_link check (kind = 'visit' or link is not null),
  constraint match_times_only_a_visit_is_skipped check (skipped_at is null or kind = 'visit')
);
create trigger touch_updated_at before update on public.match_times
  for each row execute function private.touch_updated_at();

create table public.match_reports (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  -- Who told us. The other side is never told.
  side text not null check (side in ('school', 'sub')),
  reason text not null check (reason in ('unsafe', 'rude', 'money', 'fake', 'other')),
  note text check (char_length(note) between 1 and 500),
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  handled_by uuid references public.profiles (id) on delete set null
);
create index match_reports_match_id_idx on public.match_reports (match_id);
create index match_reports_handled_by_idx on public.match_reports (handled_by);
create index match_reports_waiting_idx on public.match_reports (created_at) where handled_at is null;

-- Small helpers -----------------------------------------------------------------------------------

create function private.my_side(m public.matches) returns text
language sql stable set search_path = '' as $$
  select case when m.school_id = private.open_school() then 'school' when m.sub_id = private.open_sub() then 'sub' end;
$$;

-- The match someone is about to change, locked. `side` is who may do this, or null for both.
create function private.hold_match(match uuid, side text default null) returns public.matches
language plpgsql set search_path = '' as $$
declare
  current public.matches;
begin
  select m.* into current from public.matches m
  where m.id = match and (m.school_id = private.open_school() or m.sub_id = private.open_sub()) for update;
  if current.id is null or (side is not null and private.my_side(current) <> side) then
    raise exception 'There is no such match.' using errcode = 'P0001', hint = 'match_gone';
  end if;
  if current.status not in ('talking', 'bench') then
    raise exception 'This one is closed.' using errcode = 'P0001', hint = 'match_gone';
  end if;
  return current;
end;
$$;

-- Leaves news for the other side. Whoever did it has clearly just looked.
create function private.tell_other(m public.matches, what text) returns void
language sql set search_path = '' as $$
  update public.matches
  set school_news = case when private.my_side(m) = 'sub' then what else school_news end,
      school_news_at = case when private.my_side(m) = 'sub' then clock_timestamp() else school_news_at end,
      school_seen_at = case when private.my_side(m) = 'school' then clock_timestamp() else school_seen_at end,
      sub_news = case when private.my_side(m) = 'school' then what else sub_news end,
      sub_news_at = case when private.my_side(m) = 'school' then clock_timestamp() else sub_news_at end,
      sub_seen_at = case when private.my_side(m) = 'sub' then clock_timestamp() else sub_seen_at end
  where id = m.id;
$$;

-- Someone is acting on a screen that is out of date. The app reads again and shows what is true now.
create function private.out_of_step() returns void
language plpgsql set search_path = '' as $$
begin
  raise exception 'Something changed. That step is not open.' using errcode = 'P0001', hint = 'out_of_step';
end;
$$;

-- Chat ---------------------------------------------------------------------------------------------

create function private.send_message(id uuid, match uuid, body text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.matches := private.hold_match(match);
  words text := btrim(body, E' \t\r\n');
begin
  if exists (select 1 from public.match_messages m where m.id = id and m.match_id = match and m.side = private.my_side(current)) then
    return;
  end if;
  -- The app has the same rule in lib/chat.ts.
  if words ~ '(^|[^0-9])[0-9]{3}[- ][0-9]{2}[- ][0-9]{4}($|[^0-9])' then
    raise exception 'Never send a Social Security number.' using errcode = 'P0001', hint = 'no_ssn';
  end if;
  if (select count(*) from public.match_messages m where m.match_id = match and m.side = private.my_side(current) and m.created_at > now() - interval '1 minute') >= 30 then
    raise exception 'That is a lot of messages.' using errcode = 'P0001', hint = 'too_many_messages';
  end if;
  insert into public.match_messages (id, match_id, side, body) values (id, match, private.my_side(current), words);
  perform private.tell_other(current, 'message');
end;
$$;

-- The newest 50, or the 50 before `before`. Oldest first, as they are read.
create function private.read_messages(match uuid, before bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', page.id, 'place', page.place, 'mine', page.side = page.me, 'body', page.body, 'at', page.created_at
  ) order by page.place), '[]')
  from (
    select t.*, private.my_side(m) as me
    from public.matches m join public.match_messages t on t.match_id = m.id
    where m.id = match and private.my_side(m) is not null and (before is null or t.place < before)
    order by t.place desc limit 50
  ) as page;
$$;

-- Interview and visit -------------------------------------------------------------------------------

create function private.offer_times(match uuid, kind text, times timestamptz[], link text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.matches := private.hold_match(match, 'school');
  before public.match_times;
  sorted timestamptz[] := array(select distinct t from unnest(times) as t where t is not null order by t);
begin
  select t.* into before from public.match_times t where t.match_id = match and t.kind = kind;
  if current.status <> 'talking' or before.done_at is not null or (kind = 'visit' and current.check_saved_at is null) then
    perform private.out_of_step();
  end if;
  if cardinality(sorted) = 0 or sorted[1] < now() or sorted[cardinality(sorted)] > now() + interval '90 days' then
    raise exception 'One of those times has passed.' using errcode = 'P0001', hint = 'time_passed';
  end if;
  insert into public.match_times (match_id, kind, offered, link)
  values (match, kind, sorted, case when kind = 'interview' then btrim(link) end)
  on conflict on constraint match_times_pkey do update
  set offered = excluded.offered, link = excluded.link, picked = null, refused_at = null, skipped_at = null;
  perform private.tell_other(current, kind || '_times');
end;
$$;

create function private.pick_time(match uuid, kind text, picked timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.matches := private.hold_match(match, 'sub');
  before public.match_times;
begin
  select t.* into before from public.match_times t where t.match_id = match and t.kind = kind;
  if before.picked = picked then return; end if;
  if current.status <> 'talking' or before.match_id is null or before.done_at is not null or before.skipped_at is not null
    or picked is null or not picked = any (before.offered)
  then
    perform private.out_of_step();
  end if;
  if picked < now() then
    raise exception 'That time has passed.' using errcode = 'P0001', hint = 'time_passed';
  end if;
  update public.match_times t set picked = picked, refused_at = null where t.match_id = match and t.kind = kind;
  perform private.tell_other(current, kind || '_picked');
end;
$$;

-- "None of these work", or a picked time they can't make after all.
create function private.refuse_times(match uuid, kind text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.matches := private.hold_match(match, 'sub');
  before public.match_times;
begin
  select t.* into before from public.match_times t where t.match_id = match and t.kind = kind;
  if before.refused_at is not null then return; end if;
  if current.status <> 'talking' or before.match_id is null or before.done_at is not null or before.skipped_at is not null then
    perform private.out_of_step();
  end if;
  update public.match_times t set picked = null, refused_at = now() where t.match_id = match and t.kind = kind;
  perform private.tell_other(current, kind || '_refused');
end;
$$;

-- The school says it happened. A visit can also be skipped.
create function private.finish_time(match uuid, kind text, skipped boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.matches := private.hold_match(match, 'school');
  before public.match_times;
begin
  select t.* into before from public.match_times t where t.match_id = match and t.kind = kind;
  if before.done_at is not null then return; end if;
  if current.status <> 'talking' then perform private.out_of_step(); end if;
  if coalesce(skipped, false) then
    if kind <> 'visit' or current.check_saved_at is null then perform private.out_of_step(); end if;
    insert into public.match_times (match_id, kind, skipped_at) values (match, kind, now())
    on conflict on constraint match_times_pkey do update set offered = '{}', picked = null, refused_at = null, skipped_at = now();
  else
    if before.picked is null then perform private.out_of_step(); end if;
    update public.match_times t set done_at = now() where t.match_id = match and t.kind = kind;
  end if;
  perform private.tell_other(current, kind || case when coalesce(skipped, false) then '_skipped' else '_done' end);
end;
$$;

-- Check and hiring -----------------------------------------------------------------------------------

create function private.talked(match uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.match_times t where t.match_id = match and t.kind = 'interview' and t.done_at is not null);
$$;

-- The school ordered the check, so the sub knows to look for an email.
create function private.order_check(match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  current public.matches := private.hold_match(match, 'school');
begin
  if current.check_ordered_at is not null then return; end if;
  if current.status <> 'talking' or not private.talked(match) then perform private.out_of_step(); end if;
  update public.matches set check_ordered_at = now() where id = match;
  perform private.tell_other(current, 'check_ordered');
end;
$$;

create function private.save_check(match uuid, company text, finished_on date) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.matches := private.hold_match(match, 'school');
  today date := (now() at time zone 'America/Chicago')::date;
begin
  if current.status <> 'talking' or not private.talked(match) then perform private.out_of_step(); end if;
  if finished_on is null or finished_on > today or finished_on < today - 365 then
    raise exception 'That date does not work.' using errcode = 'P0001', hint = 'check_date';
  end if;
  update public.matches m
  set check_company = btrim(company), check_finished_on = finished_on, check_saved_at = coalesce(m.check_saved_at, now()),
      check_ordered_at = coalesce(m.check_ordered_at, now())
  where m.id = match;
  -- Fixing a typo is not news.
  if current.check_saved_at is null then perform private.tell_other(current, 'check_saved'); end if;
end;
$$;

-- Null when the visit is still open. The papers come after it.
create function private.visited(match uuid) returns timestamptz
language sql stable set search_path = '' as $$
  select coalesce(t.done_at, t.skipped_at) from public.match_times t where t.match_id = match and t.kind = 'visit';
$$;

create function private.set_hire_step(match uuid, step text, done boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.matches := private.hold_match(match, 'school');
begin
  if current.status <> 'talking' or current.check_saved_at is null or private.visited(match) is null
    or step is null or done is null or step not in ('list', 'papers', 'pay')
  then
    perform private.out_of_step();
  end if;
  update public.matches m
  set hire_list_at = case when step <> 'list' then m.hire_list_at when done then coalesce(m.hire_list_at, now()) end,
      hire_papers_at = case when step <> 'papers' then m.hire_papers_at when done then coalesce(m.hire_papers_at, now()) end,
      hire_pay_at = case when step <> 'pay' then m.hire_pay_at when done then coalesce(m.hire_pay_at, now()) end
  where m.id = match;
end;
$$;

create function private.join_bench(match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  current public.matches := private.hold_match(match, 'school');
begin
  if current.status = 'bench' then return; end if;
  if current.check_saved_at is null or private.visited(match) is null
    or current.hire_list_at is null or current.hire_papers_at is null or current.hire_pay_at is null
  then
    perform private.out_of_step();
  end if;
  update public.matches set status = 'bench', benched_at = now() where id = match;
  perform private.tell_other(current, 'bench');
end;
$$;

-- Reports --------------------------------------------------------------------------------------------

-- Works on anything they were part of, also after it ended.
create function private.report_match(match uuid, reason text, note text, and_end boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.matches;
begin
  select m.* into current from public.matches m
  where m.id = match and (m.school_id = private.open_school() or m.sub_id = private.open_sub()) for update;
  if current.id is null then
    raise exception 'There is no such match.' using errcode = 'P0001', hint = 'match_gone';
  end if;
  if (select count(*) from public.match_reports r where r.match_id = match and r.side = private.my_side(current) and r.handled_at is null) >= 5 then
    raise exception 'We are already reading your reports.' using errcode = 'P0001', hint = 'already_reported';
  end if;
  insert into public.match_reports (match_id, side, reason, note)
  values (match, private.my_side(current), reason, nullif(btrim(note), ''));
  if coalesce(and_end, false) and current.status in ('invited', 'talking', 'bench') then
    update public.matches set status = 'ended', ended_by = private.my_side(current), ended_at = now() where id = match;
  end if;
end;
$$;

-- What the team still has to read. Only the team can call these three.
create function private.waiting_reports() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', r.id, 'side', r.side, 'reason', r.reason, 'created_at', r.created_at, 'school', home.name, 'sub', p.full_name
    ) order by r.created_at)
    from public.match_reports r
    join public.matches m on m.id = r.match_id
    join public.schools home on home.id = m.school_id
    join public.subs s on s.id = m.sub_id
    join public.profiles p on p.id = s.user_id
    where r.handled_at is null
  ), '[]');
end;
$$;

-- A chat can only be read through a report about it.
create function private.open_report(report uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'id', r.id, 'side', r.side, 'reason', r.reason, 'note', r.note, 'created_at', r.created_at, 'handled_at', r.handled_at,
      'status', private.match_status(m), 'ended_by', m.ended_by, 'invited_at', m.invited_at, 'invite', m.message,
      'school', jsonb_build_object('id', home.id, 'name', home.name, 'person', owner.full_name, 'phone', owner.phone),
      'sub', jsonb_build_object('id', s.id, 'name', p.full_name, 'phone', p.phone),
      'messages', coalesce((
        select jsonb_agg(jsonb_build_object('id', t.id, 'side', t.side, 'body', t.body, 'at', t.created_at) order by t.place)
        from (select * from public.match_messages x where x.match_id = m.id order by x.place desc limit 500) as t
      ), '[]')
    )
    from public.match_reports r
    join public.matches m on m.id = r.match_id
    join public.schools home on home.id = m.school_id
    join public.profiles owner on owner.id = home.owner_id
    join public.subs s on s.id = m.sub_id
    join public.profiles p on p.id = s.user_id
    where r.id = report
  );
end;
$$;

create function private.settle_report(report uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  update public.match_reports set handled_at = now(), handled_by = auth.uid() where id = report and handled_at is null;
end;
$$;

-- Says that there is something to read, never what was said.
create function private.announce_report() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  site text;
begin
  select decrypted_secret into site from vault.decrypted_secrets where name = 'admin_url';
  perform private.post_to_discord('DISCORD_SIGNUPS_WEBHOOK_URL', jsonb_build_object(
    'embeds', jsonb_build_array(jsonb_build_object(
      'title', case when new.reason = 'unsafe' then 'Safety report about a chat. Read it now.' else 'New report about a chat' end,
      'description', rtrim(coalesce(nullif(site, ''), 'http://localhost:3000'), '/') || '/reports/' || new.id,
      'color', case when new.reason = 'unsafe' then 13189455 else 14723100 end,
      'timestamp', now(),
      'fields', jsonb_build_array(
        jsonb_build_object('name', 'From', 'value', case when new.side = 'school' then 'A school' else 'A sub' end, 'inline', true)
      )
    ))
  ));
  return null;
exception when others then
  -- The team missing a post must never stop someone from reporting.
  raise warning 'Could not announce report %: %', new.id, sqlerrm;
  return null;
end;
$$;
create trigger announce_report after insert on public.match_reports
  for each row execute function private.announce_report();

-- What both sides see ----------------------------------------------------------------------------------

-- clock_timestamp(), because news can land while this is waiting for its turn.
create or replace function private.see_match(match uuid) returns void
language sql security definer set search_path = '' as $$
  update public.matches m
  set school_seen_at = case when m.school_id = private.open_school() then clock_timestamp() else m.school_seen_at end,
      sub_seen_at = case when m.sub_id = private.open_sub() then clock_timestamp() else m.sub_seen_at end
  where m.id = match and (m.school_id = private.open_school() or m.sub_id = private.open_sub());
$$;

create function private.time_view(match uuid, kind text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'offered', t.offered, 'link', t.link, 'picked', t.picked, 'refused_at', t.refused_at, 'done_at', t.done_at, 'skipped_at', t.skipped_at
  )
  from public.match_times t where t.match_id = time_view.match and t.kind = time_view.kind;
$$;

-- As before, plus how far they are. The sub gets the school's address once a visit is set.
create or replace function private.my_matches() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as materialized (
    select private.open_school() as school, private.open_sub() as sub
  ), mine as (
    select m.*, private.match_status(m) as now_status, me.school is not null as as_school
    from public.matches m, me
    where (m.school_id = me.school or m.sub_id = me.sub)
      and (
        private.match_status(m) in ('invited', 'talking', 'bench')
        or coalesce(m.ended_at, m.answered_at, m.expires_at) > now() - interval '30 days'
      )
    order by m.invited_at desc
    limit 200
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', mine.id,
    'status', mine.now_status,
    'days', mine.days,
    'reasons', mine.reasons,
    'message', mine.message,
    'rate', mine.hourly_rate,
    'invited_at', mine.invited_at,
    'expires_at', mine.expires_at,
    'answered_at', mine.answered_at,
    'benched_at', mine.benched_at,
    'ended_at', mine.ended_at,
    'ended_by', mine.ended_by,
    'emailed', case when mine.answered_at is null then mine.invite_emailed_at else mine.answer_emailed_at end is not null,
    'unseen', case
      when mine.as_school then coalesce(greatest(mine.answered_at, mine.school_news_at, case when mine.ended_by <> 'school' then mine.ended_at end) > coalesce(mine.school_seen_at, '-infinity'), false)
      else coalesce(greatest(mine.invited_at, mine.sub_news_at, mine.benched_at, case when mine.ended_by <> 'sub' then mine.ended_at end) > coalesce(mine.sub_seen_at, '-infinity'), false)
    end,
    'last', (
      select jsonb_build_object('body', t.body, 'mine', (t.side = 'school') = mine.as_school, 'at', t.created_at)
      from public.match_messages t where t.match_id = mine.id order by t.place desc limit 1
    ),
    'interview', private.time_view(mine.id, 'interview'),
    'visit', private.time_view(mine.id, 'visit'),
    'check', jsonb_build_object(
      'ordered_at', mine.check_ordered_at, 'company', mine.check_company, 'finished_on', mine.check_finished_on, 'saved_at', mine.check_saved_at
    ),
    -- Only the school ticks these off.
    'hire', case when mine.as_school then jsonb_build_object(
      'list', mine.hire_list_at is not null, 'papers', mine.hire_papers_at is not null, 'pay', mine.hire_pay_at is not null
    ) end,
    'sub', case when mine.as_school then case
      when mine.now_status in ('invited', 'talking', 'bench') then private.sub_view(mine.sub_id, mine.school_id, mine.now_status = 'bench')
      else (
        select jsonb_build_object('id', s.id, 'name', private.public_name(p.full_name), 'ask_again_at', private.ask_again_at(mine.school_id, s.id))
        from public.subs s join public.profiles p on p.id = s.user_id where s.id = mine.sub_id
      ) end
    end,
    'school', case when not mine.as_school then (
      select jsonb_build_object(
        'name', home.name, 'city', home.city, 'miles', private.zip_miles(home.zip, s.zip),
        'age_min', home.age_min, 'age_max', home.age_max, 'kid_count', home.kid_count, 'teaching_styles', home.teaching_styles,
        'person', split_part(btrim(coalesce(p.full_name, '')), ' ', 1)
      ) || case when mine.now_status = 'bench' or (mine.now_status = 'talking' and exists (
        select 1 from public.match_times t where t.match_id = mine.id and t.kind = 'visit' and t.picked is not null
      )) then jsonb_build_object(
        'street', home.street, 'street2', home.street2, 'state', home.state, 'zip', home.zip
      ) else '{}' end || case when mine.now_status = 'bench' then jsonb_build_object('person', p.full_name, 'phone', p.phone) else '{}' end
      from public.schools home
      join public.profiles p on p.id = home.owner_id
      join public.subs s on s.id = mine.sub_id
      where home.id = mine.school_id
    ) end
  ) order by mine.invited_at desc), '[]')
  from mine;
$$;

-- Live -------------------------------------------------------------------------------------------------

-- Tells both phones to look again. It says nothing about what changed, and each phone reads that through
-- my_matches(), which knows who may see what.
create function private.ping_match() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('match', new.id), 'match', 'person:' || person.id, true)
  from (
    select owner_id as id from public.schools where id = new.school_id
    union all select user_id from public.subs where id = new.sub_id
  ) as person;
  return null;
exception when others then
  -- The app also looks again whenever it is opened.
  raise warning 'Could not ping match %: %', new.id, sqlerrm;
  return null;
end;
$$;
create trigger ping_new_match after insert on public.matches
  for each row execute function private.ping_match();
create trigger ping_match after update on public.matches
  for each row when (
    old.status is distinct from new.status
    or old.school_news_at is distinct from new.school_news_at
    or old.sub_news_at is distinct from new.sub_news_at
  ) execute function private.ping_match();

create policy "Hear about your own matches" on realtime.messages
  for select to authenticated
  using (extension = 'broadcast' and (select realtime.topic()) = 'person:' || (select auth.uid())::text);

-- Emails -----------------------------------------------------------------------------------------------

-- 'news' goes to whoever `person` was talking to, and only if they still haven't looked. Messages send one
-- email until they look again. A new step always sends one. Asking marks it as sent, so two at once
-- can't both go out.
drop function public.prepare_match_email(uuid, uuid, text);
create function public.prepare_match_email(person uuid, match uuid, kind text) returns table (
  to_name text, to_email text, school_name text, city text, sub_name text, days text[], hourly_rate smallint, said_yes boolean, news text, to_school boolean
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  current public.matches;
  from_school boolean;
  about text;
  seen timestamptz;
  -- An email sent after this already covers it.
  since timestamptz;
begin
  select m.* into current from public.matches m where m.id = match for update;
  if current.id is null then return; end if;
  from_school := exists (select 1 from public.schools home where home.id = current.school_id and home.owner_id = person);
  if not from_school and not exists (select 1 from public.subs s where s.id = current.sub_id and s.user_id = person) then return; end if;

  if kind = 'invite' then
    if not from_school or private.match_status(current) <> 'invited' or current.invite_emailed_at is not null then return; end if;
  elsif kind = 'answer' then
    if from_school or current.status not in ('talking', 'declined') or current.answer_emailed_at is not null then return; end if;
  elsif kind = 'news' then
    if current.status not in ('talking', 'bench') then return; end if;
    if from_school then
      about := current.sub_news;
      seen := coalesce(current.sub_seen_at, '-infinity');
      since := case when about = 'message' then seen else current.sub_news_at end;
      if current.sub_news_at is null or current.sub_news_at <= seen or current.sub_news_emailed_at > since then return; end if;
      update public.matches m set sub_news_emailed_at = clock_timestamp() where m.id = match;
    else
      about := current.school_news;
      seen := coalesce(current.school_seen_at, '-infinity');
      since := case when about = 'message' then seen else current.school_news_at end;
      if current.school_news_at is null or current.school_news_at <= seen or current.school_news_emailed_at > since then return; end if;
      update public.matches m set school_news_emailed_at = clock_timestamp() where m.id = match;
    end if;
  else
    return;
  end if;

  return query
  select
    split_part(btrim(case when from_school then sub_person.full_name else owner.full_name end), ' ', 1),
    (select u.email::text from auth.users u where u.id = case when from_school then sub_person.id else owner.id end),
    home.name, home.city, private.public_name(sub_person.full_name), current.days, current.hourly_rate,
    current.status in ('talking', 'bench'), about, not from_school
  from public.schools home
  join public.profiles owner on owner.id = home.owner_id
  join public.subs s on s.id = current.sub_id
  join public.profiles sub_person on sub_person.id = s.user_id
  where home.id = current.school_id;
end;
$$;

-- What the app calls --------------------------------------------------------------------------------

create function public.send_message(id uuid, match uuid, body text) returns void
language sql security invoker set search_path = '' as $$ select private.send_message(id, match, body); $$;
create function public.read_messages(match uuid, before bigint default null) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.read_messages(match, before); $$;
create function public.offer_times(match uuid, kind text, times timestamptz[], link text default null) returns void
language sql security invoker set search_path = '' as $$ select private.offer_times(match, kind, times, link); $$;
create function public.pick_time(match uuid, kind text, picked timestamptz) returns void
language sql security invoker set search_path = '' as $$ select private.pick_time(match, kind, picked); $$;
create function public.refuse_times(match uuid, kind text) returns void
language sql security invoker set search_path = '' as $$ select private.refuse_times(match, kind); $$;
create function public.finish_time(match uuid, kind text, skipped boolean default false) returns void
language sql security invoker set search_path = '' as $$ select private.finish_time(match, kind, skipped); $$;
create function public.order_check(match uuid) returns void
language sql security invoker set search_path = '' as $$ select private.order_check(match); $$;
create function public.save_check(match uuid, company text, finished_on date) returns void
language sql security invoker set search_path = '' as $$ select private.save_check(match, company, finished_on); $$;
create function public.set_hire_step(match uuid, step text, done boolean) returns void
language sql security invoker set search_path = '' as $$ select private.set_hire_step(match, step, done); $$;
create function public.join_bench(match uuid) returns void
language sql security invoker set search_path = '' as $$ select private.join_bench(match); $$;
create function public.report_match(match uuid, reason text, note text default null, and_end boolean default false) returns void
language sql security invoker set search_path = '' as $$ select private.report_match(match, reason, note, and_end); $$;
create function public.waiting_reports() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.waiting_reports(); $$;
create function public.open_report(report uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.open_report(report); $$;
create function public.settle_report(report uuid) returns void
language sql security invoker set search_path = '' as $$ select private.settle_report(report); $$;

-- Access ---------------------------------------------------------------------------------------------

revoke execute on function
  private.my_side(public.matches), private.hold_match(uuid, text), private.tell_other(public.matches, text), private.out_of_step(),
  private.talked(uuid), private.visited(uuid), private.time_view(uuid, text), private.announce_report(), private.ping_match(),
  private.send_message(uuid, uuid, text), private.read_messages(uuid, bigint),
  private.offer_times(uuid, text, timestamptz[], text), private.pick_time(uuid, text, timestamptz), private.refuse_times(uuid, text),
  private.finish_time(uuid, text, boolean), private.order_check(uuid), private.save_check(uuid, text, date),
  private.set_hire_step(uuid, text, boolean), private.join_bench(uuid), private.report_match(uuid, text, text, boolean),
  private.waiting_reports(), private.open_report(uuid), private.settle_report(uuid),
  public.prepare_match_email(uuid, uuid, text),
  public.send_message(uuid, uuid, text), public.read_messages(uuid, bigint),
  public.offer_times(uuid, text, timestamptz[], text), public.pick_time(uuid, text, timestamptz), public.refuse_times(uuid, text),
  public.finish_time(uuid, text, boolean), public.order_check(uuid), public.save_check(uuid, text, date),
  public.set_hire_step(uuid, text, boolean), public.join_bench(uuid), public.report_match(uuid, text, text, boolean),
  public.waiting_reports(), public.open_report(uuid), public.settle_report(uuid)
  from public, anon, authenticated;
-- Each of these works out who is asking by itself.
grant execute on function
  private.send_message(uuid, uuid, text), private.read_messages(uuid, bigint),
  private.offer_times(uuid, text, timestamptz[], text), private.pick_time(uuid, text, timestamptz), private.refuse_times(uuid, text),
  private.finish_time(uuid, text, boolean), private.order_check(uuid), private.save_check(uuid, text, date),
  private.set_hire_step(uuid, text, boolean), private.join_bench(uuid), private.report_match(uuid, text, text, boolean),
  private.waiting_reports(), private.open_report(uuid), private.settle_report(uuid),
  public.send_message(uuid, uuid, text), public.read_messages(uuid, bigint),
  public.offer_times(uuid, text, timestamptz[], text), public.pick_time(uuid, text, timestamptz), public.refuse_times(uuid, text),
  public.finish_time(uuid, text, boolean), public.order_check(uuid), public.save_check(uuid, text, date),
  public.set_hire_step(uuid, text, boolean), public.join_bench(uuid), public.report_match(uuid, text, text, boolean),
  public.waiting_reports(), public.open_report(uuid), public.settle_report(uuid)
  to authenticated;
grant execute on function public.prepare_match_email(uuid, uuid, text) to service_role;

-- No policies on purpose. The functions above are the only way in.
alter table public.match_messages enable row level security;
alter table public.match_times enable row level security;
alter table public.match_reports enable row level security;
revoke all on public.match_messages, public.match_times, public.match_reports from anon, authenticated;
grant all on public.match_messages, public.match_times, public.match_reports to service_role;
