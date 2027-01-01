-- Every moment of "I cannot open my email", to try it yourself. Run cover-a-day.sql first. Only for the database on
-- your own computer:
--
--   docker exec -i supabase_db_subloom psql -U postgres -v try=start < supabase/samples/lost-email.sql
--
-- Run `start`. Then sign out on a phone, tap "Sign in", "I cannot open my email", and send it to our team. Emails are at
-- http://127.0.0.1:55324. Your request waits in "To do today" on the website, where you can answer it yourself.
-- Or let this file do it. `try` is one of these:
--
--   start      as if nobody ever asked. Sam, Kim and Lou have their own email again
--   sent       our team did not look yet
--   late       the same, and we are later than we promised
--   unreached  we called, and nobody answered
--   yes        it is them, and they answered the phone. The email changes now
--   tomorrow   it is them, after a video call. The email changes in 24 hours
--   arrived    those 24 hours are over
--   no         we could not confirm it
--   not_me     the old email said "This was not me" after the change. Nobody can sign in, and our team has to call
--   back       our team put the old email back
--
-- All but `start` are about the newest request a phone sent, and each can follow any other.
\if :{?try} \else \set try start \endif
begin;
select set_config('try.what', :'try', true) \g /dev/null

do $$
declare
  what text := current_setting('try.what');
  whats text[] := array['start', 'sent', 'late', 'unreached', 'yes', 'tomorrow', 'arrived', 'no', 'not_me', 'back'];
  clock timestamptz := private.clock();
  ana uuid := (select user_id from public.admins order by created_at limit 1);
  request public.lost_emails;
  who uuid;
  change uuid;
  one record;
begin
  if exists (select 1 from auth.users where email !~ '(\.test|@example\.com)$') then
    raise exception 'There are real people in this database. Nothing was changed.';
  end if;
  if what <> all (whats) then raise exception 'There is nothing called "%". Try one of: %', what, array_to_string(whats, ', '); end if;

  if what <> 'start' then
    select * into request from public.lost_emails l where l.sent_at is not null order by l.sent_at desc limit 1;
    if request.id is null then raise exception 'Nobody asked yet. Sign out on a phone, tap "I cannot open my email", and send it.'; end if;
    who := coalesce(request.person, private.lost_match(request));
    if who is null and what not in ('sent', 'late', 'no', 'unreached') then raise exception 'We did not find an account for it. Pick one on the website first.'; end if;
  end if;

  -- Everyone has the email back that they had before all this.
  for one in
    select distinct on (c.person) c.person, c.old_email from public.email_changes c
    where c.changed_at is not null and (what = 'start' or c.lost_id = request.id) order by c.person, c.made_at
  loop
    delete from auth.users u where lower(u.email) = one.old_email and u.id <> one.person and not exists (select 1 from public.profiles p where p.id = u.id);
    update auth.users u set email = one.old_email, banned_until = null where u.id = one.person;
    update auth.identities i set identity_data = i.identity_data || jsonb_build_object('email', one.old_email) where i.user_id = one.person and i.provider = 'email';
  end loop;

  if what = 'start' then
    delete from public.email_changes;
    delete from public.lost_emails;
    delete from private.email_notes;
    delete from private.email_codes;
    delete from private.email_swaps;
    -- Where the function is on this computer. It turns all of this on.
    if not exists (select 1 from vault.secrets v where v.name = 'lost_email_url') then
      perform vault.create_secret('http://supabase_kong_subloom:8000/functions/v1/lost-email', 'lost_email_url');
      perform vault.create_secret('on-this-computer', 'lost_email_secret');
    end if;
    return;
  end if;

  -- As if our team did not look yet.
  delete from public.email_changes c where c.lost_id = request.id;
  delete from private.email_notes n where n.lost_id = request.id;
  update public.lost_emails l set person = who, unreached_at = null, decided_at = null, decided_by = null, answer = null, how = null, checks = '{}', warned_at = null,
    sent_at = case when what = 'late' then clock - interval '30 hours' else clock end, decide_by = case when what = 'late' then clock - interval '6 hours' else clock + interval '1 day' end
  where l.id = request.id;
  update public.lost_email_photos f set delete_after = null where f.lost_id = request.id;
  if what in ('sent', 'late') then return; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', ana, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  if what in ('no', 'unreached') then
    perform public.decide_lost_email(request.id, who, what);
    return;
  end if;
  delete from private.phone_changes p where p.person = who;
  perform public.decide_lost_email(request.id, who, 'yes', case when what in ('tomorrow', 'arrived') then 'video' else 'phone' end, array['name', 'selfie', 'talked']);
  if what = 'arrived' then update public.email_changes c set change_at = clock where c.lost_id = request.id; end if;
end;
$$;
commit;

-- The email itself changes in the lost-email function, a few seconds later. The last two moments wait for it.
select :'try' in ('arrived') as arrives, :'try' in ('not_me', 'back') as says_no, :'try' = 'back' as goes_back \gset
\if :arrives
select private.call_lost_email() \g /dev/null
\endif
\if :says_no
\echo 'Waiting for the email to change...'
do $$
begin
  for i in 1..30 loop
    exit when exists (select 1 from public.email_changes c join public.lost_emails l on l.id = c.lost_id where c.changed_at is not null and c.settled_at is null and l.decided_at = (select max(x.decided_at) from public.lost_emails x));
    perform pg_sleep(1);
    commit;
  end loop;
end;
$$;
-- As the button behind the link in the warning.
do $$
declare
  done uuid := (select c.id from public.email_changes c join public.lost_emails l on l.id = c.lost_id where c.changed_at is not null and c.settled_at is null order by l.decided_at desc limit 1);
begin
  if done is null then raise exception 'The email did not change. Is `supabase functions serve` running, with lost_email_url in Vault?'; end if;
  perform public.save_warning_key(done, 'try-' || done);
  perform private.not_me('try-' || done);
end;
$$;
\endif
\if :goes_back
begin;
select set_config('request.jwt.claims', json_build_object('sub', (select user_id from public.admins order by created_at limit 1), 'role', 'authenticated', 'aal', 'aal2')::text, true) \g /dev/null
select public.settle_not_me((select c.id from public.email_changes c where c.not_me_at is not null and c.settled_at is null order by c.not_me_at desc limit 1), 'back') \g /dev/null
commit;
\endif
