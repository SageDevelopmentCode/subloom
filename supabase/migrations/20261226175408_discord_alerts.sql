-- Tells the team in Discord when a school is sent, and when something breaks for someone.
--
-- The database does the posting, so the app and the website never hold a webhook URL. Anyone who has
-- one can post to the channel. The URLs come from Vault. The README lists the values to add. Without
-- them nothing is posted, which keeps local development quiet.

-- Posting ---------------------------------------------------------------------------------------

-- Makes something a person typed safe to show: no formatting, no hidden links, not too long.
create function private.discord_text(value text, longest integer default 200) returns text
language sql immutable set search_path = '' as $$
  select coalesce(
    regexp_replace(
      nullif(btrim(left(regexp_replace(value, '\s+', ' ', 'g'), longest)), ''),
      '([\\*_~`|<>#()\[\]])', '\\\1', 'g'
    ),
    'Not given'
  );
$$;
revoke execute on function private.discord_text(text, integer) from public;

-- pg_net sends after the transaction commits and never makes anyone wait. It doesn't try again.
create function private.post_to_discord(secret_name text, payload jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  url text;
begin
  select decrypted_secret into url from vault.decrypted_secrets where name = secret_name;
  if coalesce(url, '') = '' then return; end if;
  perform net.http_post(
    url := url,
    headers := jsonb_build_object('Content-Type', 'application/json'),
    -- Nobody gets pinged, even by a school called "@everyone".
    body := payload || '{"allowed_mentions": {"parse": []}}'
  );
end;
$$;
revoke execute on function private.post_to_discord(text, jsonb) from public;

-- Sign-ups --------------------------------------------------------------------------------------

-- Runs as the definer because the owner sends the school, and owners can't read Vault.
create function private.announce_school() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  owner public.profiles;
  owner_email text;
  site text;
  title text;
begin
  select * into owner from public.profiles where id = new.owner_id;
  select email into owner_email from auth.users where id = new.owner_id;
  select decrypted_secret into site from vault.decrypted_secrets where name = 'admin_url';

  title := case
    when new.status = 'waitlist' then 'New school on the waitlist'
    when exists (select 1 from public.school_reviews where school_id = new.id) then 'School sent again'
    else 'New school to review'
  end;

  perform private.post_to_discord('DISCORD_SIGNUPS_WEBHOOK_URL', jsonb_build_object(
    'embeds', jsonb_build_array(jsonb_build_object(
      'title', title,
      'description', case
        when new.status = 'waitlist' then 'Nothing to review. We are not in their state yet.'
        else rtrim(coalesce(nullif(site, ''), 'http://localhost:3000'), '/') || '/schools/' || new.id
      end,
      'color', case when new.status = 'waitlist' then 14723100 else 3041867 end,
      'timestamp', now(),
      'fields', jsonb_build_array(
        jsonb_build_object('name', 'School', 'value', private.discord_text(new.name), 'inline', true),
        jsonb_build_object('name', 'Where', 'value', private.discord_text(concat_ws(', ', new.city, new.state)), 'inline', true),
        jsonb_build_object('name', 'Video call', 'value', case
          when new.proof_by_video and new.id_by_video then 'Yes, for the school and their ID'
          when new.proof_by_video then 'Yes, for the school'
          when new.id_by_video then 'Yes, for their ID'
          else 'No'
        end, 'inline', true),
        jsonb_build_object('name', 'Owner', 'value', private.discord_text(owner.full_name), 'inline', true),
        jsonb_build_object('name', 'Email', 'value', private.discord_text(owner_email, 254), 'inline', true),
        jsonb_build_object('name', 'Phone', 'value', private.discord_text(owner.phone), 'inline', true)
      )
    ))
  ));
  return null;
exception when others then
  -- A school that can't be announced must still be sent.
  raise warning 'Could not announce school %: %', new.id, sqlerrm;
  return null;
end;
$$;
revoke execute on function private.announce_school() from public, anon, authenticated;

create trigger announce_school after update of status on public.schools
  for each row
  when (new.status in ('in_review', 'waitlist') and new.status is distinct from old.status)
  execute function private.announce_school();

-- Errors ----------------------------------------------------------------------------------------

-- One row for each different error and person. Only reachable with SQL.
create table private.app_errors (
  id bigint generated always as identity primary key,
  fingerprint text not null unique,
  source text not null check (source in ('mobile', 'admin', 'functions')),
  user_id uuid references auth.users (id) on delete cascade,
  place text not null,
  code text,
  message text not null,
  app_version text,
  platform text,
  test_build boolean not null default false,
  seen_count integer not null default 1,
  -- How many of those Discord has been told about.
  posted_count integer not null default 0,
  posted_at timestamptz,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
comment on table private.app_errors is 'What went wrong for people in the app and on the website. Written by report_error. Rows go after 90 days.';
create index app_errors_user_id_idx on private.app_errors (user_id);
create index app_errors_first_seen_at_idx on private.app_errors (first_seen_at);
create index app_errors_posted_at_idx on private.app_errors (posted_at);

alter table private.app_errors enable row level security;
revoke all on private.app_errors from public, anon, authenticated;

-- Runs as the definer because nobody may read or write the log themselves. Works signed out, so a
-- person who can't get a sign-in code is heard too. That also means anyone can call it, so who it
-- happened to comes from their session, and there are limits on how much it keeps and posts.
create function private.report_error(
  error_source text,
  error_place text,
  error_message text,
  error_code text,
  version text,
  device text,
  typed_email text,
  is_test_build boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  person uuid;
  person_name text;
  person_phone text;
  person_email text;
  what text;
  print text;
  seen private.app_errors;
  recent integer;
  times integer;
begin
  -- The account can be gone while its session still works.
  select u.id, u.email, p.full_name, p.phone into person, person_email, person_name, person_phone
  from auth.users u left join public.profiles p on p.id = u.id
  where u.id = (select auth.uid());

  -- Nothing that signs someone in may end up in the log or in Discord.
  what := left(coalesce(error_message, ''), 4000);
  what := regexp_replace(what, 'eyJ[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]*)*', '[token]', 'g');
  what := regexp_replace(what, 'sb_(secret|publishable)_[A-Za-z0-9_-]+', '[key]', 'g');
  what := regexp_replace(what, '(bearer\s+|token=|apikey=)[^\s&"]+', '\1[hidden]', 'gi');
  what := coalesce(nullif(btrim(left(what, 900)), ''), 'No message');
  error_place := coalesce(nullif(btrim(left(error_place, 100)), ''), 'doing something');
  error_code := nullif(btrim(left(error_code, 60)), '');
  typed_email := case when person is null then nullif(lower(btrim(left(typed_email, 254))), '') end;

  -- IDs and numbers change each time, so they don't make it a different error.
  print := md5(concat_ws('|', error_source, person, typed_email, error_place, error_code,
    regexp_replace(what, '[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}|[0-9]+', '#', 'gi')));

  -- One at a time, or a burst could slip past the limits together.
  perform pg_advisory_xact_lock(hashtext('private.report_error'));

  if not exists (select 1 from private.app_errors where fingerprint = print)
    and (select count(*) from private.app_errors where first_seen_at > now() - interval '1 hour') >= 200
  then
    return;
  end if;

  insert into private.app_errors as log
    (fingerprint, source, user_id, place, code, message, app_version, platform, test_build)
  values (
    print, error_source, person, error_place, error_code, what,
    nullif(left(version, 40), ''), nullif(left(device, 80), ''), coalesce(is_test_build, false)
  )
  on conflict (fingerprint) do update set
    seen_count = log.seen_count + 1,
    last_seen_at = now(),
    message = excluded.message,
    app_version = excluded.app_version,
    platform = excluded.platform,
    test_build = excluded.test_build
  returning * into seen;

  if seen.posted_at > now() - interval '15 minutes' then return; end if;
  select count(*) into recent from private.app_errors where posted_at > now() - interval '10 minutes';
  if recent >= 20 then return; end if;

  times := seen.seen_count - seen.posted_count;
  update private.app_errors set posted_at = now(), posted_count = seen_count where id = seen.id;

  perform private.post_to_discord('DISCORD_ERRORS_WEBHOOK_URL', jsonb_build_object(
    'embeds', jsonb_build_array(jsonb_build_object(
      'title', case when seen.test_build then '[Test build] ' else '' end || 'Error while ' || private.discord_text(seen.place),
      -- A code block shows the message exactly. Backticks would end it early.
      'description', E'```\n' || replace(what, '`', '''') || E'\n```'
        || case when times > 1 then E'\nHappened ' || times || ' times since the last alert.' else '' end
        || case when recent = 19 then E'\nThat is a lot of errors, so alerts pause for up to 10 minutes. The rest are in the error log.' else '' end,
      'color', 13189455,
      'timestamp', now(),
      'fields', case
        when error_source = 'admin' then jsonb_build_array(
          jsonb_build_object('name', 'Who', 'value', 'Someone on the team website', 'inline', true))
        when error_source = 'functions' then jsonb_build_array(
          jsonb_build_object('name', 'Who', 'value', 'Nobody. This runs by itself.', 'inline', true))
        when person is null then jsonb_build_array(
          jsonb_build_object('name', 'Who', 'value', 'Signed out', 'inline', true),
          jsonb_build_object('name', 'Email (typed, not confirmed)', 'value', private.discord_text(typed_email, 254), 'inline', true))
        else jsonb_build_array(
          jsonb_build_object('name', 'Who', 'value', private.discord_text(person_name), 'inline', true),
          jsonb_build_object('name', 'Email', 'value', private.discord_text(person_email, 254), 'inline', true),
          jsonb_build_object('name', 'Phone', 'value', private.discord_text(person_phone), 'inline', true),
          jsonb_build_object('name', 'Account ID', 'value', person, 'inline', false))
      end || jsonb_build_array(
        jsonb_build_object('name', 'Where', 'value',
          private.discord_text(concat_ws(' ', error_source, seen.app_version, seen.platform)), 'inline', true),
        jsonb_build_object('name', 'Code', 'value', private.discord_text(coalesce(seen.code, 'None')), 'inline', true))
    ))
  ));
end;
$$;
revoke execute on function private.report_error(text, text, text, text, text, text, text, boolean) from public;
grant execute on function private.report_error(text, text, text, text, text, text, text, boolean) to anon, authenticated, service_role;
-- To reach that one function. Everything else in the schema stays closed to someone signed out.
grant usage on schema private to anon;
revoke execute on function private.first_missing_step(public.schools) from public, anon;

-- The API only reaches the public schema, so this passes the call along with no extra rights.
create function public.report_error(
  source text,
  place text,
  message text,
  code text default null,
  app_version text default null,
  platform text default null,
  typed_email text default null,
  test_build boolean default false
) returns void
language sql security invoker set search_path = '' as $$
  select private.report_error(source, place, message, code, app_version, platform, typed_email, test_build);
$$;
revoke execute on function public.report_error(text, text, text, text, text, text, text, boolean) from public;
grant execute on function public.report_error(text, text, text, text, text, text, text, boolean) to anon, authenticated, service_role;

select cron.schedule('forget-app-errors', '40 9 * * *',
  $$delete from private.app_errors where last_seen_at < now() - interval '90 days'$$);
