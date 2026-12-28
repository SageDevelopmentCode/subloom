-- Where a sub has worked. A school sees the job, the kind of place, the years and the ages from the start.
-- The name of the place opens once the sub says yes to that school.

-- Subs used to be told that schools never see these names. So it starts out off, and only a yes given
-- after they are told turns it on.
alter table public.matches add column places_open boolean not null default false;

create or replace function private.answer_invite(match uuid, yes boolean) returns void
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
  update public.matches set status = wanted, answered_at = now(), sub_seen_at = now(), places_open = yes where id = match;
end;
$$;

-- Childcare and homeschool are often a family's own name, so those never open. Neither does a name with a
-- phone number, email or link in it.
create or replace function private.sub_view(sub uuid, school uuid, whole boolean default false) returns jsonb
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
        'id', job.id, 'kind', job.kind, 'title', job.title, 'years', job.years, 'age_groups', job.age_groups, 'created_at', job.created_at,
        'place_name', case when job.kind not in ('childcare', 'homeschool') and not private.has_contact(job.place_name) and exists (
          select 1 from public.matches m where m.school_id = school and m.sub_id = s.id and m.places_open
            and private.match_status(m) in ('talking', 'bench')
        ) then job.place_name end,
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
