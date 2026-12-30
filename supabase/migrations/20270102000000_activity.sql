-- Everything people get and do, in one list for our team: on the website, and in Discord once a minute.
--
-- Triggers write it, so nothing that already works has to know about it. A line says who and what happened.
-- It never has an email address, a phone number, what someone wrote, why, or an amount of money.

create table private.activity (
  id bigint generated always as identity primary key,
  at timestamptz not null,
  -- 'got': an alert or an email went to them. 'did': they did it, or it happened to them.
  what text not null check (what in ('got', 'did')),
  -- Picks the picture.
  kind text not null,
  side text check (side in ('school', 'sub')),
  -- Names are looked up when they are shown. A deleted account takes its lines along, also those about others.
  person uuid references public.profiles (id) on delete cascade,
  other uuid references public.profiles (id) on delete cascade,
  -- The first name of someone who gets an email and has no account.
  guest text,
  -- Goes after the name. '{other}' stands for the other one.
  words text not null,
  alert_id uuid unique references public.alerts (id) on delete set null,
  -- Only for what they got. 'failed' means it never went out.
  how text check (how in ('push', 'email')),
  state text check (state in ('waiting', 'sent', 'failed')),
  noted_at timestamptz not null default now(),
  -- The post in Discord it is in, until Discord says yes. Then, or after too many tries, it is done.
  request bigint,
  requested_at timestamptz,
  tries smallint not null default 0,
  done_at timestamptz,
  constraint activity_got_has_state check ((what = 'got') = (state is not null))
);
comment on table private.activity is 'What schools and subs get and do. Written by triggers, read by list_activity() and post_activity(). Rows go after 90 days.';
create index activity_at_idx on private.activity (at desc, id desc);
create index activity_person_idx on private.activity (person, at desc);
create index activity_other_idx on private.activity (other, at desc);
create index activity_to_post_idx on private.activity (id) where done_at is null;
create index activity_waiting_idx on private.activity (alert_id) where state = 'waiting';

alter table private.activity enable row level security;
revoke all on private.activity from public, anon, authenticated;

-- Small helpers -----------------------------------------------------------------------------------

create function private.owner_of(school uuid) returns uuid
language sql stable security definer set search_path = '' as $$ select h.owner_id from public.schools h where h.id = school; $$;

create function private.user_of(sub uuid) returns uuid
language sql stable security definer set search_path = '' as $$ select s.user_id from public.subs s where s.id = sub; $$;

-- "Wed, Jan 6". Never "today": the list is read later.
create function private.day_name(day date) returns text
language sql immutable set search_path = '' as $$ select to_char(day, 'Dy, Mon FMDD'); $$;

-- Someone who is deleting their account is gone already when their days are, and gets no line. A line that
-- needs the name of someone who is gone is left out too.
create function private.note(side text, person uuid, other uuid, kind text, words text, how text default null, guest text default null) returns void
language sql security definer set search_path = '' as $$
  insert into private.activity (at, what, kind, side, person, other, guest, words, how, state)
  select private.clock(), case when how is null then 'did' else 'got' end, kind, side, person, o.id, guest, words, how, case when how is not null then 'sent' end
  from (select 1) as once left join public.profiles o on o.id = other
  where (exists (select 1 from public.profiles p where p.id = person) or (person is null and (guest is not null or side is null)))
    and (o.id is not null or position('{other}' in words) = 0);
$$;

-- Who else an alert is about, from the page it opens.
create function private.other_in(href text, person uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  with page as (select substring(href from '^/(day/ask|day/mark|day|pay/problem|pay/got)/[0-9a-f-]{36}') as name, substring(href from '[0-9a-f-]{36}')::uuid as id),
  pair as (
    select c.school_id, a.sub_id from page, public.asks a join public.covers c on c.id = a.cover_id where page.name = 'day/ask' and a.id = page.id
    union all select m.school_id, m.sub_id from page, public.shift_marks m where page.name = 'day/mark' and m.id = page.id
    union all select x.school_id, x.sub_id from page, public.shifts x where page.name = 'day' and x.id = page.id
    union all select d.school_id, d.sub_id from page, public.day_pay d where page.name = 'pay/problem' and d.id = page.id
    union all (select d.school_id, d.sub_id from page, public.day_payments p join public.day_pay d on d.id = p.pay_id where page.name = 'pay/got' and p.batch = page.id and d.sub_id is not null limit 1)
  )
  select case when h.owner_id = other_in.person then s.user_id else h.owner_id end
  from pair left join public.schools h on h.id = pair.school_id left join public.subs s on s.id = pair.sub_id
  limit 1;
$$;

-- What they got ------------------------------------------------------------------------------------

create function private.note_alert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.activity (at, what, kind, side, person, other, words, alert_id, state)
  select new.created_at, 'got', new.kind, case when exists (select 1 from public.schools h where h.owner_id = new.user_id) then 'school' else 'sub' end,
    new.user_id, (select o.id from public.profiles o where o.id = private.other_in(new.href, new.user_id)), new.title, new.id, 'waiting';
  return null;
exception when others then
  raise warning 'Could not note alert %: %', new.id, sqlerrm;
  return null;
end;
$$;
create trigger note_alert after insert on public.alerts for each row execute function private.note_alert();

-- As before, and how it went. Only a push comes back with tickets.
create or replace function public.alerts_sent(ids uuid[], tickets jsonb default '[]') returns void
language sql security definer set search_path = '' as $$
  update public.alerts set sent_at = private.clock() where id = any (ids);
  update private.activity set state = 'sent', how = case when jsonb_array_length(tickets) > 0 then 'push' else 'email' end where alert_id = any (ids);
  insert into private.push_tickets (id, token)
  select t ->> 'id', t ->> 'token' from jsonb_array_elements(tickets) as t on conflict do nothing;
$$;

-- What they did, and the other emails ----------------------------------------------------------------

-- Every table below calls this one. It never stops what someone is doing.
create function private.note_activity() returns trigger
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
    perform private.note(null, null, null, 'problem', 'A chat was reported');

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

  when 'shift_reviews' then
    owner := private.owner_of(new.school_id);
    person := private.user_of(new.sub_id);
    if new.side = 'school' then
      perform private.note('school', owner, person, 'review', 'reviewed {other}');
    else
      perform private.note('sub', person, owner, 'review', 'reviewed {other}');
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

create trigger note_activity after insert or delete on public.schools for each row execute function private.note_activity();
create trigger note_activity_change after update of status on public.schools for each row when (new.status is distinct from old.status) execute function private.note_activity();
create trigger note_activity after insert or delete on public.subs for each row execute function private.note_activity();
create trigger note_activity_change after update of status, paused_at on public.subs for each row execute function private.note_activity();
create trigger note_activity after update of emailed_at on public.school_reviews for each row when (new.emailed_at is not null and old.emailed_at is null) execute function private.note_activity();
create trigger note_activity after update of emailed_at on public.sub_reviews for each row when (new.emailed_at is not null and old.emailed_at is null) execute function private.note_activity();
create trigger note_activity after insert or update of status on public.sub_credentials for each row execute function private.note_activity();
create trigger note_activity after update of sent_at, reminded_at on public.sub_vouches for each row
  when ((new.sent_at is not null and old.sent_at is null) or (new.reminded_at is not null and old.reminded_at is null)) execute function private.note_activity();
create trigger note_activity after insert on public.sub_vouch_answers for each row execute function private.note_activity();
create trigger note_activity after update of emailed_at, reminded_at on public.known_invites for each row
  when ((new.emailed_at is not null and old.emailed_at is null) or (new.reminded_at is not null and old.reminded_at is null)) execute function private.note_activity();
create trigger note_activity after insert or update of status, paused_at, invite_emailed_at, answer_emailed_at, sub_news_emailed_at, school_news_emailed_at on public.matches
  for each row execute function private.note_activity();
create trigger note_activity after insert on public.match_messages for each row execute function private.note_activity();
create trigger note_activity after insert on public.match_reports for each row execute function private.note_activity();
create trigger note_activity after insert or update of status, emailed_at, answer_emailed_at on public.bench_requests for each row execute function private.note_activity();
create trigger note_activity after insert or update of status on public.shifts for each row execute function private.note_activity();
create trigger note_activity after update of status on public.asks for each row
  when (new.status in ('passed', 'no_answer') and old.status is distinct from new.status) execute function private.note_activity();
create trigger note_activity after update of sure_at, on_way, in_at, out_at, went, state on public.shift_times for each row execute function private.note_activity();
create trigger note_activity after insert on public.shift_reviews for each row execute function private.note_activity();
create trigger note_activity after insert on public.shift_marks for each row execute function private.note_activity();
create trigger note_activity after insert or update of status on public.day_payments for each row execute function private.note_activity();
create trigger note_activity after insert on public.pay_problems for each row execute function private.note_activity();
create trigger note_activity_end after update of ended_at on public.pay_problems for each row when (new.ended_at is not null and old.ended_at is null) execute function private.note_activity();

-- Showing it ----------------------------------------------------------------------------------------

-- With the names as they are now.
create view private.activity_lines as
select v.*,
  case
    when v.guest is not null then v.guest
    when v.person is not null then coalesce(nullif(btrim(h.name), ''), nullif(btrim(p.full_name), ''), 'Someone new')
  end as name,
  case when v.side = 'school' then h.id when v.side = 'sub' then s.id end as page_id,
  coalesce(nullif(btrim(oh.name), ''), nullif(btrim(op.full_name), ''), 'someone') as other_name,
  case when oh.id is not null then 'school' when os.id is not null then 'sub' end as other_side,
  coalesce(oh.id, os.id) as other_page_id
from private.activity v
left join public.profiles p on p.id = v.person
left join public.schools h on h.owner_id = v.person and v.side = 'school'
left join public.subs s on s.user_id = v.person and v.side = 'sub'
left join public.profiles op on op.id = v.other
left join public.schools oh on oh.owner_id = v.other
left join public.subs os on os.user_id = v.other and oh.id is null;
revoke all on private.activity_lines from public, anon, authenticated;

-- One page of it for the website, newest first. `about` is a school or a sub.
create function private.list_activity(show text, side text, search text, about uuid, page integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  who uuid := coalesce(private.owner_of(about), private.user_of(about));
  -- What is typed is looked for as it is.
  wanted text := '%' || regexp_replace(btrim(coalesce(search, '')), '([\\%_])', '\\\1', 'g') || '%';
begin
  if not private.is_admin() then
    raise exception 'Only the team can do that.' using errcode = '42501';
  end if;
  return (
    with found as (
      select l.* from private.activity_lines l
      where (show = 'all' or (show = 'failed' and l.state = 'failed') or l.what = show)
        and (side is null or l.side = side)
        and (about is null or who in (l.person, l.other))
        and (wanted = '%%' or l.name ilike wanted or (l.other is not null and l.other_name ilike wanted))
    )
    select jsonb_build_object(
      'total', (select count(*) from found),
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', f.id, 'at', f.at, 'what', f.what, 'kind', f.kind, 'side', f.side, 'name', f.name, 'page_id', f.page_id, 'words', f.words, 'how', f.how, 'state', f.state,
          'other', case when f.other is not null then jsonb_build_object('name', f.other_name, 'side', f.other_side, 'page_id', f.other_page_id) end
        ) order by f.at desc, f.id desc)
        from (select * from found order by at desc, id desc limit 50 offset 50 * (greatest(page, 1) - 1)) as f
      ), '[]'),
      'about', case when about is not null then coalesce((select h.name from public.schools h where h.id = about), (select p.full_name from public.profiles p where p.id = who)) end
    )
  );
end;
$$;

create function public.list_activity(show text default 'all', side text default null, search text default null, about uuid default null, page integer default 1) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.list_activity(show, side, search, about, page); $$;

-- Telling Discord -----------------------------------------------------------------------------------

-- "🔔 **Sam Rivera** (sub) got a push: Can you cover Wed, Jan 6? · Little Oak School"
create function private.activity_text(l private.activity_lines) returns text
language sql immutable set search_path = '' as $$
  select case
      when l.state = 'failed' then '⚠️' when l.how = 'push' then '🔔' when l.how = 'email' then '✉️'
      else case l.kind
        when 'joining' then '🌱' when 'credential' then '🌱' when 'vouch' then '🌱' when 'decision' then '📋' when 'invite' then '💌'
        when 'yes' then '✅' when 'bench' then '🌻' when 'no' then '➖' when 'pause' then '⏸️' when 'chat' then '💬'
        when 'ask' then '📣' when 'day' then '📅' when 'clock' then '⏰' when 'hours' then '🤝' when 'review' then '⭐'
        when 'pay' then '💵' when 'problem' then '❗' when 'gone' then '👋' else '•' end
    end || ' '
    || case when l.name is not null then '**' || private.discord_text(l.name, 80) || '**' || coalesce(' (' || l.side || ')', '') || ' ' else '' end
    || case when l.what = 'got' then case when l.state = 'failed' then 'did not get: ' when l.how = 'push' then 'got a push: ' else 'got an email: ' end else '' end
    || replace(private.discord_text(l.words, 160), '{other}', case when l.what = 'did' then '**' || private.discord_text(l.other_name, 80) || '**' else private.discord_text(l.other_name, 80) end)
    || case when l.what = 'got' and l.other is not null and position('{other}' in l.words) = 0 then ' · ' || private.discord_text(l.other_name, 80) else '' end;
$$;

-- Runs each minute. First it looks at what Discord said to the posts before, then it posts what is new.
create function private.post_activity() returns void
language plpgsql security definer set search_path = '' as $$
declare
  hook record;
  site text;
  one record;
  code integer;
  answered boolean;
  busy boolean := false;
  lost integer := 0;
  gone integer;
  last_code integer;
  ids bigint[];
  body text;
  trouble boolean;
  sent bigint;
begin
  if not pg_try_advisory_xact_lock(hashtext('private.post_activity')) then return; end if;

  -- Out of tries, or out of time.
  update private.activity v set state = 'failed'
  where v.state = 'waiting' and not exists (
    -- One that was just taken may still be on its way.
    select 1 from public.alerts a where a.id = v.alert_id and (a.taken_at > private.clock() - interval '2 minutes' or (a.expires_at > private.clock() and a.tries < 5))
  );

  select s.decrypted_secret as url, s.created_at into hook from vault.decrypted_secrets s where s.name = 'DISCORD_ACTIVITY_BOT_WEBHOOK_URL';
  if coalesce(hook.url, '') = '' then return; end if;

  for one in
    select v.request, min(v.requested_at) as asked_at from private.activity v
    where v.done_at is null and v.request is not null group by v.request
  loop
    select r.status_code into code from net._http_response r where r.id = one.request;
    answered := found;
    if code between 200 and 299 then
      update private.activity v set done_at = now() where v.request = one.request and v.done_at is null;
    elsif not answered and one.asked_at > now() - interval '2 minutes' then
      busy := true;
    else
      last_code := code;
      update private.activity v set done_at = now() where v.request = one.request and v.done_at is null and v.tries >= 5;
      get diagnostics gone = row_count;
      lost := lost + gone;
      update private.activity v set request = null where v.request = one.request and v.done_at is null;
    end if;
  end loop;
  if lost > 0 then
    perform private.report_error('functions', 'posting activity to Discord', 'Discord did not take it after 5 tries. It is still on the website.', last_code::text, null, null, null, false);
  end if;
  -- One that is still on its way goes first.
  if busy then return; end if;

  select s.decrypted_secret into site from vault.decrypted_secrets s where s.name = 'admin_url';
  -- One post, so nothing can arrive out of order. Discord takes 4096 letters, about 50 lines. The rest waits a minute.
  select array_agg(t.id), string_agg(t.line, E'\n' order by t.id), bool_or(t.state = 'failed') into ids, body, trouble
  from (
    select n.*, sum(char_length(n.line) + 1) over (order by n.id) as so_far
    from (
      select l.id, l.state, private.activity_text(l) as line from private.activity_lines l
      where l.done_at is null and l.request is null and l.noted_at >= hook.created_at and l.state is distinct from 'waiting'
      order by l.id limit 100
    ) as n
  ) as t where t.so_far <= 3800;
  if ids is null then return; end if;
  select net.http_post(
    url := hook.url,
    headers := '{"Content-Type": "application/json"}',
    timeout_milliseconds := 10000,
    body := jsonb_build_object(
      'embeds', jsonb_build_array(jsonb_build_object(
        'title', to_char(now() at time zone 'America/Chicago', 'FMHH12:MI AM') || ' · ' || case when cardinality(ids) = 1 then '1 thing' else cardinality(ids) || ' things' end,
        'description', body || E'\n\n' || rtrim(coalesce(nullif(site, ''), 'http://localhost:3000'), '/') || '/activity',
        'color', case when trouble then 14723100 else 3041867 end,
        'timestamp', now()
      )),
      'allowed_mentions', '{"parse": []}'::jsonb
    )
  ) into sent;
  update private.activity v set request = sent, requested_at = now(), tries = v.tries + 1 where v.id = any (ids);
exception when others then
  raise warning 'Could not post activity: %', sqlerrm;
  perform private.report_error('functions', 'posting activity to Discord', sqlerrm, sqlstate, null, null, null, false);
end;
$$;

select cron.schedule('post-activity', '* * * * *', 'select private.post_activity()');
select cron.schedule('forget-old-activity', '45 9 * * *', $$delete from private.activity where at < now() - interval '90 days'$$);

-- The alerts we still have, so the list doesn't start empty. Discord never hears about these. How they went out was not kept.
insert into private.activity (at, what, kind, side, person, other, words, alert_id, state, done_at)
select a.created_at, 'got', a.kind, case when exists (select 1 from public.schools h where h.owner_id = a.user_id) then 'school' else 'sub' end,
  a.user_id, (select o.id from public.profiles o where o.id = private.other_in(a.href, a.user_id)), a.title, a.id, case when a.sent_at is null then 'waiting' else 'sent' end, now()
from public.alerts a order by a.created_at;

-- Access ------------------------------------------------------------------------------------------

revoke execute on function
  private.owner_of(uuid), private.user_of(uuid), private.day_name(date), private.note(text, uuid, uuid, text, text, text, text), private.other_in(text, uuid),
  private.note_alert(), private.note_activity(), private.list_activity(text, text, text, uuid, integer), private.activity_text(private.activity_lines), private.post_activity(),
  public.list_activity(text, text, text, uuid, integer)
  from public, anon, authenticated;
-- It works out by itself whether someone is on the team.
grant execute on function private.list_activity(text, text, text, uuid, integer), public.list_activity(text, text, text, uuid, integer) to authenticated;
