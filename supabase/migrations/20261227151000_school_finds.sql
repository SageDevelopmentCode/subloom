-- A school finds a sub: search, saving someone, and an invite the sub says yes or no to.
--
-- Schools still can't read any sub table. Everything they see comes from private.sub_view(), which leaves
-- out the last name, phone, ZIP code, names of past places, credential numbers and photos, and anything
-- the team could not confirm. Last names and phone numbers open once a sub is on the bench.

-- Tables ---------------------------------------------------------------------------------------

create table public.saved_subs (
  school_id uuid not null references public.schools (id) on delete cascade,
  sub_id uuid not null references public.subs (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (school_id, sub_id)
);
create index saved_subs_sub_id_idx on public.saved_subs (sub_id);

-- One school and one sub, from the invite to the bench.
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  sub_id uuid not null references public.subs (id) on delete cascade,

  -- An invite nobody answered stays 'invited' after expires_at. private.match_status() says 'expired'.
  status text not null default 'invited' check (status in ('invited', 'talking', 'bench', 'declined', 'expired', 'ended')),
  days text[] not null check (cardinality(days) > 0 and days <@ array['mon', 'tue', 'wed', 'thu', 'fri']),
  reasons text[] not null check (cardinality(reasons) > 0 and reasons <@ array['same_day', 'planned']),
  -- The sub reads this before the two are connected, so it can't hold a way around that.
  message text not null check (char_length(message) between 1 and 300 and not private.has_contact(message)),
  -- What the sub asked for when they were invited. Changing their rate later doesn't change this.
  hourly_rate smallint not null check (hourly_rate between 10 and 100),

  invited_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '5 days',
  answered_at timestamptz,
  benched_at timestamptz,
  ended_at timestamptz,
  ended_by text check (ended_by in ('school', 'sub', 'team')),

  -- Null means the email still has to go out.
  invite_emailed_at timestamptz,
  answer_emailed_at timestamptz,
  -- When each side last looked. Anything newer gets a dot.
  school_seen_at timestamptz,
  sub_seen_at timestamptz,

  updated_at timestamptz not null default now(),
  constraint matches_ended_says_who check ((status = 'ended') = (ended_by is not null))
);
comment on column public.matches.hourly_rate is 'Whole US dollars.';
create unique index matches_one_open_idx on public.matches (school_id, sub_id) where status in ('invited', 'talking', 'bench');
create index matches_school_id_idx on public.matches (school_id, invited_at desc);
create index matches_sub_id_idx on public.matches (sub_id, invited_at desc);

create index subs_findable_idx on public.subs (state) where status = 'approved';

create trigger touch_updated_at before update on public.matches
  for each row execute function private.touch_updated_at();

-- Small helpers -----------------------------------------------------------------------------------

-- The caller's school, once the team has approved it. Null for everyone else.
create function private.open_school() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.schools where owner_id = (select auth.uid()) and status = 'approved';
$$;

create function private.open_sub() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.subs where user_id = (select auth.uid()) and status = 'approved';
$$;

-- "Sam L." The app has the same rule in lib/sub-options.ts.
create function private.public_name(full_name text) returns text
language sql immutable set search_path = '' as $$
  select case
    when cardinality(names) < 2 then coalesce(names[1], '')
    else names[1] || ' ' || upper(left(names[cardinality(names)], 1)) || '.'
  end
  from (select regexp_split_to_array(btrim(coalesce(full_name, '')), '\s+') as names) as split;
$$;

-- Whole miles between two ZIP codes, and never less than one. A ZIP code that is only for mail boxes has
-- no place of its own, so it gets the middle of the ones around it. Null when we don't know either.
create function private.zip_miles(a text, b text) returns integer
language sql stable set search_path = '' as $$
  with spots as (
    select
      coalesce(
        (select point(z.lon, z.lat) from private.zip_places z where z.zip = left(want.zip, 5)),
        (select point(avg(z.lon), avg(z.lat)) from private.zip_places z
          where z.zip >= left(want.zip, 3) || '00' and z.zip <= left(want.zip, 3) || '99')
      ) as spot,
      want.which
    from (values (a, 1), (b, 2)) as want (zip, which)
  ), pair as (
    select max(radians(spot[1])) filter (where which = 1) as lat1, max(radians(spot[0])) filter (where which = 1) as lon1,
      max(radians(spot[1])) filter (where which = 2) as lat2, max(radians(spot[0])) filter (where which = 2) as lon2
    from spots
  )
  -- greatest() skips nulls, so an unknown place has to be said out loud.
  select case when lat1 is not null and lat2 is not null then greatest(1, round(
    3959 * 2 * asin(sqrt(least(1, power(sin((lat2 - lat1) / 2), 2) + cos(lat1) * cos(lat2) * power(sin((lon2 - lon1) / 2), 2))))
  ))::integer end
  from pair;
$$;

create function private.match_status(m public.matches) returns text
language sql stable set search_path = '' as $$
  select case when m.status = 'invited' and m.expires_at <= now() then 'expired' else m.status end;
$$;

-- When this school may ask this sub again. Null means now. A no, or no answer, counts for 30 days. An
-- invite the school took back can be sent once more, to fix a mistake.
create function private.ask_again_at(school uuid, sub uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select max(m.invited_at) + interval '30 days'
  from public.matches m
  where m.school_id = school and m.sub_id = sub and m.invited_at > now() - interval '30 days'
  having bool_or(
      private.match_status(m) in ('declined', 'expired') or (m.status = 'ended' and m.ended_by <> 'school')
    ) or count(*) filter (where m.status = 'ended') >= 2;
$$;

-- Everything a school may see about a sub. `whole` adds what opens on the bench.
create function private.sub_view(sub uuid, school uuid, whole boolean default false) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id,
    'name', case when whole then p.full_name else private.public_name(p.full_name) end,
    'phone', case when whole then p.phone end,
    'rate', s.hourly_rate,
    'miles', private.zip_miles(home.zip, s.zip),
    'mornings', s.free_mornings,
    'afternoons', s.free_afternoons,
    'age_groups', s.age_groups,
    'experience', s.experience,
    'training', s.training,
    'great_at', s.great_at,
    'hello', s.hello,
    'places', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', job.id, 'title', job.title, 'years', job.years, 'created_at', job.created_at,
        'vouched', exists (select 1 from public.sub_vouches v where v.place_id = job.id and v.vouched_at is not null)
      ) order by job.created_at)
      from public.sub_places job where job.sub_id = s.id
    ), '[]'),
    'credentials', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'kind', c.kind, 'title', c.title, 'good_until', c.good_until,
        -- Waiting for the team looks the same as never asked. Schools only learn what is checked.
        'status', case when c.status = 'checked' then 'checked' else 'added' end
      ) order by c.created_at)
      from public.sub_credentials c
      where c.sub_id = s.id and c.status <> 'not_confirmed'
        and (c.good_until is null or c.good_until >= (now() at time zone 'America/Chicago')::date)
    ), '[]'),
    'saved', exists (select 1 from public.saved_subs k where k.school_id = school and k.sub_id = s.id),
    'match', (
      select jsonb_build_object('id', m.id, 'status', m.status) from public.matches m
      where m.school_id = school and m.sub_id = s.id
        and private.match_status(m) in ('invited', 'talking', 'bench')
    ),
    'ask_again_at', private.ask_again_at(school, s.id)
  )
  from public.subs s
  join public.profiles p on p.id = s.user_id
  join public.schools home on home.id = school
  where s.id = sub;
$$;

-- Searching ----------------------------------------------------------------------------------------

-- Subs near the caller's school. Someone free on more of the days asked for comes first, then the nearest.
-- `take` 0 only counts. Age, sex, race and religion are never asked for and never here.
create function private.search_subs(
  days text[], age_from integer, age_to integer, must text[], within integer, top_rate integer, skip integer, take integer
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  home public.schools;
  result jsonb;
begin
  select * into home from public.schools s where s.id = private.open_school();
  if home.id is null then
    raise exception 'Only an approved school can do that.' using errcode = '42501';
  end if;

  with near as materialized (
    select s.id, s.created_at, private.zip_miles(home.zip, s.zip) as miles, s.miles as goes,
      (select count(*) from unnest(days) as d (day) where d.day = any (s.free_mornings) or d.day = any (s.free_afternoons)) as fits
    from public.subs s
    where s.status = 'approved' and s.state = home.state
      and (top_rate is null or s.hourly_rate <= top_rate)
      and (coalesce(cardinality(days), 0) = 0 or s.free_mornings && days or s.free_afternoons && days)
      and (age_from is null or age_to is null or exists (
        select 1 from unnest(s.age_groups) as g (span)
        where split_part(replace(g.span, '+', '-18'), '-', 1)::integer <= age_to
          and split_part(replace(g.span, '+', '-18'), '-', 2)::integer >= age_from
      ))
      -- Only what the team has checked counts as having it.
      and not exists (
        select 1 from unnest(must) as want (kind)
        where not exists (
          select 1 from public.sub_credentials c
          where c.sub_id = s.id and c.kind = want.kind and c.status = 'checked'
            and (c.good_until is null or c.good_until >= (now() at time zone 'America/Chicago')::date)
        )
      )
      and not exists (select 1 from public.matches m where m.school_id = home.id and m.sub_id = s.id and m.status = 'bench')
  ), found as (
    select n.* from near n
    -- As far as the school wants to look, and never further than the sub wants to go.
    where (n.miles is null or n.miles <= least(coalesce(within, n.goes), n.goes))
      and private.ask_again_at(home.id, n.id) is null
  ), page as (
    select f.*, row_number() over (order by f.fits desc, f.miles nulls last, f.created_at, f.id) as place
    from found f
    order by place
    offset greatest(coalesce(skip, 0), 0) limit least(greatest(coalesce(take, 20), 0), 50)
  )
  select jsonb_build_object(
    'total', (select count(*) from found),
    'subs', coalesce((select jsonb_agg(private.sub_view(page.id, home.id) order by page.place) from page), '[]')
  ) into result;
  return result;
end;
$$;

-- One sub, as they are right now. Null when they are not here anymore.
create function private.see_sub(sub uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.sub_view(s.id, home.id)
  from public.schools home join public.subs s on s.state = home.state and s.status = 'approved'
  where home.id = private.open_school() and s.id = sub;
$$;

-- Everyone the school saved, newest first. Someone who left Subloom is gone from here too.
create function private.my_saved_subs() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.sub_view(k.sub_id, k.school_id) order by k.created_at desc), '[]')
  from public.saved_subs k join public.subs s on s.id = k.sub_id
  where k.school_id = private.open_school() and s.status = 'approved'
    and not exists (select 1 from public.matches m where m.school_id = k.school_id and m.sub_id = k.sub_id and m.status = 'bench');
$$;

create function private.save_sub(sub uuid, saved boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  school uuid := private.open_school();
begin
  if school is null then
    raise exception 'Only an approved school can do that.' using errcode = '42501';
  end if;
  if not saved then
    delete from public.saved_subs k where k.school_id = school and k.sub_id = sub;
    return;
  end if;
  insert into public.saved_subs (school_id, sub_id)
  select school, s.id from public.subs s join public.schools home on home.id = school
  where s.id = sub and s.status = 'approved' and s.state = home.state
  on conflict do nothing;
  if not exists (select 1 from public.saved_subs k where k.school_id = school and k.sub_id = sub) then
    raise exception 'This sub is not here anymore.' using errcode = 'P0001', hint = 'sub_gone';
  end if;
end;
$$;

-- Inviting -----------------------------------------------------------------------------------------

create function private.send_invite(sub uuid, days text[], reasons text[], message text, seen_rate integer) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  home public.schools;
  person public.subs;
  made uuid;
begin
  -- Locked, so two invites at once can't both be the last one allowed.
  select * into home from public.schools s where s.id = private.open_school() for update;
  if home.id is null then
    raise exception 'Only an approved school can do that.' using errcode = '42501';
  end if;
  select * into person from public.subs s where s.id = sub and s.status = 'approved' and s.state = home.state for share;
  if person.id is null then
    raise exception 'This sub is not here anymore.' using errcode = 'P0001', hint = 'sub_gone';
  end if;

  update public.matches m set status = 'expired'
  where m.school_id = home.id and m.status = 'invited' and m.expires_at <= now();

  if exists (select 1 from public.matches m where m.school_id = home.id and m.sub_id = sub and m.status in ('invited', 'talking', 'bench')) then
    raise exception 'You already invited this sub.' using errcode = 'P0001', hint = 'already_invited';
  end if;
  if private.ask_again_at(home.id, sub) is not null then
    raise exception 'You asked this sub not long ago.' using errcode = 'P0001', hint = 'asked_recently';
  end if;
  if (select count(*) from public.matches m where m.school_id = home.id and m.status = 'invited') >= 20 then
    raise exception 'Twenty open invites is the most.' using errcode = 'P0001', hint = 'too_many_invites';
  end if;
  -- The sub can change these while the school is writing.
  if person.hourly_rate is distinct from seen_rate
    or not days <@ (person.free_mornings || person.free_afternoons)
    or private.zip_miles(home.zip, person.zip) > person.miles
  then
    raise exception 'This sub changed something.' using errcode = 'P0001', hint = 'sub_changed';
  end if;

  insert into public.matches (school_id, sub_id, days, reasons, message, hourly_rate, school_seen_at)
  values (home.id, sub, days, reasons, btrim(message), person.hourly_rate, now())
  returning id into made;
  return made;
end;
$$;

-- Saying the same thing twice is fine. A phone that lost its connection tries again.
create function private.answer_invite(match uuid, yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  current public.matches;
  wanted text := case when yes then 'talking' else 'declined' end;
begin
  select m.* into current from public.matches m where m.id = match and m.sub_id = private.open_sub() for update;
  if current.id is null or yes is null then
    raise exception 'There is no such invite.' using errcode = 'P0001', hint = 'invite_gone';
  end if;
  if current.status = wanted then return; end if;
  if private.match_status(current) <> 'invited' then
    raise exception 'This invite is closed.' using errcode = 'P0001', hint = 'invite_gone';
  end if;
  update public.matches set status = wanted, answered_at = now(), sub_seen_at = now() where id = match;
end;
$$;

-- Either side can close it, at any time and without a reason.
create function private.end_match(match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  current public.matches;
  who text;
begin
  select m.* into current from public.matches m
  where m.id = match and (m.school_id = private.open_school() or m.sub_id = private.open_sub()) for update;
  if current.id is null then
    raise exception 'There is no such invite.' using errcode = 'P0001', hint = 'invite_gone';
  end if;
  who := case when current.school_id = private.open_school() then 'school' else 'sub' end;
  -- A sub answers an invite with no. That is not the same as ending something.
  if current.status = 'invited' and who = 'sub' then
    raise exception 'Answer the invite first.' using errcode = 'P0001', hint = 'invite_gone';
  end if;
  if current.status not in ('invited', 'talking', 'bench') then return; end if;
  update public.matches set status = 'ended', ended_by = who, ended_at = now() where id = match;
end;
$$;

create function private.see_match(match uuid) returns void
language sql security definer set search_path = '' as $$
  update public.matches m
  set school_seen_at = case when m.school_id = private.open_school() then now() else m.school_seen_at end,
      sub_seen_at = case when m.sub_id = private.open_sub() then now() else m.sub_seen_at end
  where m.id = match and (m.school_id = private.open_school() or m.sub_id = private.open_sub());
$$;

-- Every match of whoever asks, newest first. What is over stays for 30 days, with only a name.
create function private.my_matches() returns jsonb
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
      when mine.as_school then coalesce(greatest(mine.answered_at, case when mine.ended_by <> 'school' then mine.ended_at end) > coalesce(mine.school_seen_at, '-infinity'), false)
      else coalesce(greatest(mine.invited_at, mine.benched_at, case when mine.ended_by <> 'sub' then mine.ended_at end) > coalesce(mine.sub_seen_at, '-infinity'), false)
    end,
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
      ) || case when mine.now_status = 'bench' then jsonb_build_object(
        'person', p.full_name, 'phone', p.phone, 'street', home.street, 'street2', home.street2, 'state', home.state, 'zip', home.zip
      ) else '{}' end
      from public.schools home
      join public.profiles p on p.id = home.owner_id
      join public.subs s on s.id = mine.sub_id
      where home.id = mine.school_id
    ) end
  ) order by mine.invited_at desc), '[]')
  from mine;
$$;

-- When the team takes someone off Subloom, whatever they had going is over.
create function private.close_matches() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.matches m
  set status = 'ended', ended_by = 'team', ended_at = now()
  where m.status in ('invited', 'talking', 'bench')
    and case when tg_table_name = 'subs' then m.sub_id = new.id else m.school_id = new.id end;
  return null;
end;
$$;
create trigger close_matches after update of status on public.subs
  for each row when (old.status = 'approved' and new.status <> 'approved') execute function private.close_matches();
create trigger close_matches after update of status on public.schools
  for each row when (old.status = 'approved' and new.status <> 'approved') execute function private.close_matches();

-- Emails -------------------------------------------------------------------------------------------

-- Gets one email ready for the match-email function, which is the only one that can call this. It has
-- already checked who `person` is. No row comes back when there is nothing left to send.
create function public.prepare_match_email(person uuid, match uuid, kind text) returns table (
  to_name text, to_email text, school_name text, city text, sub_name text, days text[], hourly_rate smallint, said_yes boolean
)
language sql stable security definer set search_path = '' as $$
  select
    split_part(btrim(case when kind = 'invite' then sub_person.full_name else owner.full_name end), ' ', 1),
    (select u.email::text from auth.users u where u.id = case when kind = 'invite' then sub_person.id else owner.id end),
    home.name, home.city, private.public_name(sub_person.full_name), m.days, m.hourly_rate, m.status in ('talking', 'bench')
  from public.matches m
  join public.schools home on home.id = m.school_id
  join public.profiles owner on owner.id = home.owner_id
  join public.subs s on s.id = m.sub_id
  join public.profiles sub_person on sub_person.id = s.user_id
  where m.id = match and (
    (kind = 'invite' and owner.id = person and private.match_status(m) = 'invited' and m.invite_emailed_at is null)
    or (kind = 'answer' and sub_person.id = person and m.status in ('talking', 'declined') and m.answer_emailed_at is null)
  );
$$;

create function public.match_emailed(match uuid, kind text) returns void
language sql set search_path = '' as $$
  update public.matches
  set invite_emailed_at = case when kind = 'invite' then now() else invite_emailed_at end,
      answer_emailed_at = case when kind = 'answer' then now() else answer_emailed_at end
  where id = match;
$$;

-- What the app calls --------------------------------------------------------------------------------

-- The API only reaches the public schema, so these pass the call along with no extra rights.
create function public.search_subs(
  days text[] default '{}', age_from integer default null, age_to integer default null, must text[] default '{}',
  within integer default null, top_rate integer default null, skip integer default 0, take integer default 20
) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.search_subs(days, age_from, age_to, must, within, top_rate, skip, take);
$$;
create function public.see_sub(sub uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.see_sub(sub); $$;
create function public.my_saved_subs() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.my_saved_subs(); $$;
create function public.save_sub(sub uuid, saved boolean) returns void
language sql security invoker set search_path = '' as $$ select private.save_sub(sub, saved); $$;
create function public.send_invite(sub uuid, days text[], reasons text[], message text, seen_rate integer) returns uuid
language sql security invoker set search_path = '' as $$ select private.send_invite(sub, days, reasons, message, seen_rate); $$;
create function public.answer_invite(match uuid, yes boolean) returns void
language sql security invoker set search_path = '' as $$ select private.answer_invite(match, yes); $$;
create function public.end_match(match uuid) returns void
language sql security invoker set search_path = '' as $$ select private.end_match(match); $$;
create function public.see_match(match uuid) returns void
language sql security invoker set search_path = '' as $$ select private.see_match(match); $$;
create function public.my_matches() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.my_matches(); $$;

-- Access ---------------------------------------------------------------------------------------------

revoke execute on function
  private.open_school(), private.open_sub(), private.public_name(text), private.zip_miles(text, text),
  private.match_status(public.matches), private.ask_again_at(uuid, uuid), private.sub_view(uuid, uuid, boolean),
  private.search_subs(text[], integer, integer, text[], integer, integer, integer, integer),
  private.see_sub(uuid), private.my_saved_subs(), private.save_sub(uuid, boolean), private.send_invite(uuid, text[], text[], text, integer),
  private.answer_invite(uuid, boolean), private.end_match(uuid), private.see_match(uuid), private.my_matches(),
  private.close_matches(),
  public.prepare_match_email(uuid, uuid, text), public.match_emailed(uuid, text),
  public.search_subs(text[], integer, integer, text[], integer, integer, integer, integer),
  public.see_sub(uuid), public.my_saved_subs(), public.save_sub(uuid, boolean), public.send_invite(uuid, text[], text[], text, integer),
  public.answer_invite(uuid, boolean), public.end_match(uuid), public.see_match(uuid), public.my_matches()
  from public, anon, authenticated;
-- Each of these works out who is asking by itself. The helpers above stay out of reach: sub_view would
-- show anyone's profile to anyone.
grant execute on function
  private.search_subs(text[], integer, integer, text[], integer, integer, integer, integer),
  private.see_sub(uuid), private.my_saved_subs(), private.save_sub(uuid, boolean), private.send_invite(uuid, text[], text[], text, integer),
  private.answer_invite(uuid, boolean), private.end_match(uuid), private.see_match(uuid), private.my_matches(),
  public.search_subs(text[], integer, integer, text[], integer, integer, integer, integer),
  public.see_sub(uuid), public.my_saved_subs(), public.save_sub(uuid, boolean), public.send_invite(uuid, text[], text[], text, integer),
  public.answer_invite(uuid, boolean), public.end_match(uuid), public.see_match(uuid), public.my_matches()
  to authenticated;
grant execute on function public.prepare_match_email(uuid, uuid, text), public.match_emailed(uuid, text) to service_role;

-- No policies on purpose. The functions above are the only way in.
alter table public.saved_subs enable row level security;
alter table public.matches enable row level security;
revoke all on public.saved_subs, public.matches from anon, authenticated;
grant all on public.saved_subs, public.matches to service_role;
