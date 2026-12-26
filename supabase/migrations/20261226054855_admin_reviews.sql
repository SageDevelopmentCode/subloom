-- The team's web console: who may use it, what they can see, and how they answer a school.
--
-- Someone counts as an admin only when they are listed here and signed in with their authenticator
-- app. The database checks both, so the console needs no secret key and can't show more than this.

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
comment on table public.admins is 'People who review schools in apps/admin. Add them with SQL. The API can never write here.';

-- Runs as the definer so the policies below can call it without needing a policy of their own.
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt() ->> 'aal') = 'aal2', false)
    and exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;
revoke execute on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

-- One row for every answer the team gives. Kept apart from schools because owners can read those.
create table public.school_reviews (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  reviewer_id uuid references auth.users (id) on delete set null,
  decision text not null check (decision in ('approved', 'needs_more', 'declined')),
  reasons text[] not null default '{}' check (cardinality(reasons) <= 20),
  -- What the reviewer ticked as matching. The papers get deleted, so this is what is left to show.
  checks text[] not null default '{}' check (cardinality(checks) <= 20),
  message text check (char_length(message) between 1 and 1000),
  private_note text check (char_length(private_note) between 1 and 2000),
  -- When the owner's email went out. Null means it still has to.
  emailed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint school_reviews_says_why check (decision = 'approved' or message is not null)
);
create index school_reviews_school_id_idx on public.school_reviews (school_id, created_at desc);
create index school_reviews_reviewer_id_idx on public.school_reviews (reviewer_id);

-- Answering a school ----------------------------------------------------------------------------

-- The only way an admin changes a school. Runs as the definer, which guard_school takes for the team.
create function private.review_school(
  school uuid,
  seen_submitted_at timestamptz,
  decision text,
  message text,
  reasons text[],
  checks text[],
  private_note text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  current public.schools;
  review_id uuid;
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;

  select * into current from public.schools where id = school for update;

  -- An owner can take their answers back, or send new ones, while the page is open.
  if current.id is null
    or current.submitted_at is distinct from seen_submitted_at
    or not (
      current.status = 'in_review'
      -- A declined owner is stuck in the app until the team lets them try again.
      or (current.status = 'declined' and decision = 'needs_more')
    )
  then
    raise exception 'This school changed since you opened it.' using errcode = 'P0001', hint = 'changed';
  end if;

  insert into public.school_reviews (school_id, reviewer_id, decision, reasons, checks, message, private_note)
  values (
    school, (select auth.uid()), decision, coalesce(reasons, '{}'), coalesce(checks, '{}'),
    nullif(btrim(message), ''), nullif(btrim(private_note), '')
  )
  returning id into review_id;

  update public.schools
  set status = decision, status_note = nullif(btrim(message), '')
  where id = school;

  -- A decline put a delete date on the files. They are in use again now.
  if decision = 'needs_more' then
    update public.school_documents set delete_after = null where school_id = school;
  end if;

  return review_id;
end;
$$;
revoke execute on function private.review_school(uuid, timestamptz, text, text, text[], text[], text) from public, anon;
grant execute on function private.review_school(uuid, timestamptz, text, text, text[], text[], text) to authenticated;

-- Emails live in auth.users, which the API can't reach.
create function private.school_owner_email(school uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  return (
    select u.email from auth.users u
    join public.schools s on s.owner_id = u.id
    where s.id = school
  );
end;
$$;
revoke execute on function private.school_owner_email(uuid) from public, anon;
grant execute on function private.school_owner_email(uuid) to authenticated;

-- The API only reaches the public schema, so these pass the call along with no extra rights.
create function public.review_school(
  school uuid,
  seen_submitted_at timestamptz,
  decision text,
  message text default null,
  reasons text[] default '{}',
  checks text[] default '{}',
  private_note text default null
) returns uuid
language sql security invoker set search_path = '' as $$
  select private.review_school(school, seen_submitted_at, decision, message, reasons, checks, private_note);
$$;
revoke execute on function public.review_school(uuid, timestamptz, text, text, text[], text[], text) from public, anon;
grant execute on function public.review_school(uuid, timestamptz, text, text, text[], text[], text) to authenticated;

create function public.school_owner_email(school uuid) returns text
language sql stable security invoker set search_path = '' as $$
  select private.school_owner_email(school);
$$;
revoke execute on function public.school_owner_email(uuid) from public, anon;
grant execute on function public.school_owner_email(uuid) to authenticated;

-- Access ---------------------------------------------------------------------------------------

alter table public.admins enable row level security;
alter table public.school_reviews enable row level security;

revoke all on public.admins, public.school_reviews from anon, authenticated;
grant all on public.admins, public.school_reviews to service_role;
grant select on public.admins, public.school_reviews to authenticated;
grant update (emailed_at) on public.school_reviews to authenticated;

-- Works before the authenticator step, so the console knows whether to ask for it.
create policy "See if you are an admin" on public.admins
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "Admins read reviews" on public.school_reviews
  for select to authenticated using ((select private.is_admin()));
create policy "Admins note that an email went out" on public.school_reviews
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "Admins read profiles" on public.profiles
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read schools" on public.schools
  for select to authenticated using ((select private.is_admin()));

-- Papers and ID photos only while the team has a reason to look: never before they were sent, and
-- not while the owner is changing them.
create policy "Admins read papers that were sent" on public.school_documents
  for select to authenticated
  using (
    (select private.is_admin())
    and school_id in (select id from public.schools where status in ('in_review', 'approved', 'declined'))
  );
create policy "Admins read school files that were sent" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'school-documents'
    and (select private.is_admin())
    and exists (
      select 1 from public.school_documents d
      join public.schools s on s.id = d.school_id
      where d.path = objects.name and s.status in ('in_review', 'approved', 'declined')
    )
  );
