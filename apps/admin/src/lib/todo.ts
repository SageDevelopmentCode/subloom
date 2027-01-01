import 'server-only';

import type { WaitingDispute } from '@/lib/days';
import type { WaitingEmail } from '@/lib/lost';
import type { WaitingPay } from '@/lib/pay';
import { requireAdmin } from '@/lib/require-admin';
import type { WaitingReport } from '@/lib/reports';
import { ASKS, DISPUTES, PAY_PROBLEMS, reasonOf, VOUCHES } from '@/lib/review';
import type { WaitingReview } from '@/lib/reviews';
import type { WaitingPerson } from '@/lib/safety';
import { dueWords, isLate, type Due } from '@/lib/format';
import type { IconName } from '@mobile/components/ui/icon-paths';
import { credentialName } from '@mobile/lib/profile-options';

export type Waiting = {
  /** One sub can have a credential and an answer waiting at once. */
  key: string;
  id: string;
  icon: IconName;
  href: string;
  name: string;
  about: string;
  since: string;
  byVideo: boolean;
  /** They were answered before and sent it back. */
  again: boolean;
  /** Goes first, however short the wait. */
  urgent?: string;
  /** What we promised, instead of how long they wait. */
  due?: Due;
};

const DAY = 24 * 60 * 60 * 1000;

/** Goes on top: someone may not be safe, or a promise runs out. */
export const isFirst = (one: Waiting) => !!one.urgent || (one.due ? dueWords(one.due).soon : isLate(one.since));

/** Everything waiting for the team: sign-ups, credentials, worrying answers, reports, lost emails, reviews that may be wrong, days two people see differently, and pay. Urgent first, then the longest wait. */
export async function listWaiting(): Promise<Waiting[]> {
  const { supabase } = await requireAdmin();
  const [schools, subs, credentials, answers, reports, days, pay, people, emails, unfair] = await Promise.all([
    supabase
      .from('schools')
      .select('id, name, city, state, submitted_at, proof_by_video, id_by_video, owner:profiles(full_name), reviews:school_reviews(id)')
      .eq('status', 'in_review'),
    supabase
      .from('subs')
      .select('id, zip, submitted_at, id_by_video, person:profiles(full_name), reviews:sub_reviews(id)')
      .eq('status', 'in_review'),
    supabase
      .from('sub_credentials')
      .select('id, kind, title, created_at, sub:subs!inner(id, status, person:profiles(full_name))')
      .eq('status', 'waiting')
      .eq('sub.status', 'approved')
      .order('created_at'),
    supabase
      .from('sub_vouch_answers')
      .select('id, outcome, person_name, created_at, sub:subs!inner(id, person:profiles(full_name))')
      .neq('outcome', 'vouched')
      .is('handled_at', null),
    supabase.rpc('waiting_reports'),
    supabase.rpc('waiting_disputes'),
    supabase.rpc('waiting_pay_problems'),
    supabase.rpc('waiting_people'),
    supabase.rpc('waiting_lost_emails'),
    supabase.rpc('waiting_review_asks'),
  ]);
  if (schools.error) throw schools.error;
  if (subs.error) throw subs.error;
  if (credentials.error) throw credentials.error;
  if (answers.error) throw answers.error;
  if (reports.error) throw reports.error;
  if (days.error) throw days.error;
  if (pay.error) throw pay.error;
  if (people.error) throw people.error;
  // PGRST202: this database does not have these yet.
  if (emails.error && emails.error.code !== 'PGRST202') throw emails.error;
  if (unfair.error && unfair.error.code !== 'PGRST202') throw unfair.error;

  // One row for each sub, however many cards they added.
  const cards = Map.groupBy(credentials.data, (card) => card.sub.id);

  return [
    ...schools.data.map((school) => ({
      key: school.id,
      id: school.id,
      icon: school.proof_by_video || school.id_by_video ? ('video' as const) : ('school' as const),
      href: `/schools/${school.id}`,
      name: school.name ?? 'No name yet',
      about: [school.owner?.full_name, [school.city, school.state].filter(Boolean).join(', ')].filter(Boolean).join(' · '),
      since: school.submitted_at!,
      byVideo: school.proof_by_video || school.id_by_video,
      again: school.reviews.length > 0,
    })),
    ...subs.data.map((sub) => ({
      key: sub.id,
      id: sub.id,
      icon: sub.id_by_video ? ('video' as const) : ('person' as const),
      href: `/subs/${sub.id}`,
      name: sub.person?.full_name ?? 'No name yet',
      about: ['Sub', sub.zip].filter(Boolean).join(' · '),
      since: sub.submitted_at!,
      byVideo: sub.id_by_video,
      again: sub.reviews.length > 0,
    })),
    ...[...cards].map(([id, waiting]) => ({
      key: `credentials-${id}`,
      id,
      icon: 'award' as const,
      href: `/subs/${id}#credentials`,
      name: waiting[0].sub.person?.full_name ?? 'No name yet',
      about: `Check: ${waiting.map(credentialName).join(', ')}`,
      since: waiting[0].created_at,
      byVideo: false,
      again: false,
    })),
    ...answers.data.map((answer) => ({
      key: answer.id,
      id: answer.sub.id,
      icon: 'chat' as const,
      href: `/subs/${answer.sub.id}#vouches`,
      name: answer.sub.person?.full_name ?? 'No name yet',
      about: `Read what ${answer.person_name} said`,
      since: answer.created_at,
      byVideo: false,
      again: false,
      urgent: answer.outcome === 'concern' ? VOUCHES.concern.label : undefined,
    })),
    ...((reports.data ?? []) as WaitingReport[]).map((one) => {
      const reason = reasonOf(one.reason);
      const [told, about] = one.side === 'school' ? [one.school, one.sub] : [one.sub, one.school];
      return {
        key: one.id,
        id: one.id,
        icon: 'flag' as const,
        href: `/reports/${one.id}`,
        name: about ?? 'No name yet',
        about: `Reported by ${told ?? 'someone'}: ${reason.label.toLowerCase()}`,
        since: one.created_at,
        byVideo: false,
        again: false,
        urgent: one.pauses ? 'Paused now' : reason.urgent || one.danger ? 'Safety report' : undefined,
        due: one.read_at ? { what: 'Decide', by: one.decide_by } : { what: 'Read', by: new Date(Date.parse(one.created_at) + DAY).toISOString() },
      };
    }),
    ...((people.data ?? []) as WaitingPerson[]).map((one) => ({
      key: `${one.kind}-${one.page_id}`,
      id: one.page_id,
      icon: one.kind === 'pause' ? ('pause' as const) : one.kind === 'call' ? ('phone' as const) : ('eye' as const),
      href: `/${one.side === 'school' ? 'schools' : 'subs'}/${one.page_id}#safety`,
      name: one.name ?? 'No name yet',
      about: one.kind === 'pause' ? 'Paused by us. Decide what happens next' : ASKS[one.kind],
      since: one.since,
      byVideo: false,
      again: false,
      due: one.decide_by ? { what: 'Decide', by: one.decide_by } : undefined,
    })),
    ...((days.data ?? []) as WaitingDispute[]).map((one) => ({
      key: one.id,
      id: one.id,
      icon: 'calendar' as const,
      href: `/days/${one.id}`,
      name: one.sub ?? 'No name yet',
      about: `${DISPUTES[one.kind]} at ${one.school ?? 'a school'}`,
      since: one.since,
      byVideo: false,
      again: false,
    })),
    ...((pay.data ?? []) as WaitingPay[]).map((one) => ({
      key: one.id,
      id: one.id,
      icon: 'cash' as const,
      href: `/pay/${one.id}`,
      name: one.sub,
      about: `Pay from ${one.school}: ${PAY_PROBLEMS[one.kind].toLowerCase()}${one.answer === 'team' ? '. The school asks us to decide' : ''}`,
      since: one.since,
      byVideo: false,
      again: false,
    })),
    ...((unfair.data ?? []) as WaitingReview[]).map((one) => ({
      key: one.id,
      id: one.id,
      icon: 'heart' as const,
      href: `/reviews/${one.id}`,
      name: one.name ?? 'No name yet',
      about: `Says the review from ${one.about} is wrong`,
      since: one.since,
      byVideo: false,
      again: false,
      due: { what: 'Decide', by: one.decide_by },
    })),
    ...((emails.data ?? []) as WaitingEmail[]).map((one) =>
      one.kind === 'lost'
        ? {
            key: one.id,
            id: one.id,
            icon: 'mail' as const,
            href: `/lost/${one.id}`,
            name: one.name ?? 'Someone',
            about: one.unreached ? 'Lost their email. We could not reach them yet' : 'Lost their email. Compare the ID, then call',
            since: one.since,
            byVideo: false,
            again: false,
            // At work, or about to be.
            urgent: one.booked ? 'Booked soon' : undefined,
            due: { what: 'Decide', by: one.decide_by },
          }
        : {
            key: one.id,
            id: one.id,
            icon: 'alert' as const,
            href: `/not-me/${one.id}`,
            name: one.name,
            about: `Says a new email was not them. ${one.changed ? 'Nobody can sign in until you call' : 'The change is stopped'}`,
            since: one.since,
            byVideo: false,
            again: false,
            urgent: 'Call now',
          }
    ),
  ].sort((a: Waiting, b: Waiting) => Number(isFirst(b)) - Number(isFirst(a)) || Number(!!b.urgent) - Number(!!a.urgent) || Date.parse(a.since) - Date.parse(b.since));
}

/** Where to go after answering this one. */
export async function nextWaiting(after: string): Promise<string | null> {
  const waiting = await listWaiting();
  return waiting.find((one) => one.id !== after)?.href ?? null;
}
