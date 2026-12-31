import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { Facts } from '@/components/review/facts';
import { History } from '@/components/review/history';
import { Result } from '@/components/review/result';
import styles from '@/components/review/review.module.css';
import { SafetyCard } from '@/components/safety/safety-card';
import { Badge, Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { formatDay, formatTime, howLong, KNOWN_BY, PAPERS, statusOf } from '@/lib/format';
import { requireAdmin } from '@/lib/require-admin';
import { getSafety } from '@/lib/safety';
import { getSub, type SubDetail } from '@/lib/subs';
import { nextWaiting } from '@/lib/todo';
import { credentialName, credentialState, GREAT_AT, VOUCH_QUESTIONS, yearsWords } from '@mobile/lib/profile-options';
import { AGE_GROUPS, EXPERIENCE, labelsOf, RELATIONSHIPS, TRAINING } from '@mobile/lib/sub-options';
import { dayOf, monthWords } from '@mobile/lib/month';
import { stateName } from '@mobile/lib/us-states';
import { formatPhone } from '@mobile/lib/validate';
import { phoneOf } from '@/lib/phone';
import { weekWords, type Day } from '@mobile/lib/week';

import { sendAgain } from './actions';
import { CredentialCard } from './credentials';
import { ReferenceCard } from './references';
import { ReviewForm } from './review-form';
import { VouchCard } from './vouches';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> };

export const metadata: Metadata = { title: 'Sub' };

export default async function SubPage({ params, searchParams }: Props) {
  await requireAdmin();
  const { id } = await params;
  const sub = await getSub(id);
  if (!sub) notFound();
  const safety = await getSafety(id);
  const paused = !!safety.pause && !safety.pause.ended_at;

  const status = statusOf(sub.status);
  const justDone = !!(await searchParams).done && sub.reviews[0]?.decision === sub.status;
  const next = justDone ? await nextWaiting(sub.id) : null;
  const toDo = justDone || sub.status === 'in_review';
  const answered = sub.status === 'in_review' || sub.status === 'approved' || sub.status === 'declined';

  return (
    <>
      <Link href={toDo ? '/' : `/subs?status=${sub.status}`} className={styles.back}>
        <Icon name="back" size={20} /> {toDo ? 'To do' : 'Subs'}
      </Link>
      <header className={styles.head}>
        <h1>{sub.person?.full_name ?? 'No name yet'}</h1>
        <Badge tone={status.tone}>{status.label}</Badge>
        {paused && <Badge tone="fix">Paused by us</Badge>}
        {sub.status === 'in_review' && <span className="muted">Waiting {howLong(sub.submitted_at!)}</span>}
        <Link href={`/activity?about=${sub.id}`} className={styles.more}>
          See activity
        </Link>
      </header>

      <Result signUp={sub} justDone={justDone} next={next} sendAgain={sendAgain} />

      <SafetyCard about={sub.id} name={sub.person?.full_name?.split(' ')[0] ?? 'this sub'} status={sub.status} phone={phoneOf(sub.person?.phone)} safety={safety} />
      <Vouches sub={sub} />
      <Credentials sub={sub} />

      {answered ? (
        // A new submission starts with nothing ticked.
        <ReviewForm key={`${sub.status}-${sub.submitted_at}`} sub={forReview(sub)}>
          <References sub={sub} editable />
        </ReviewForm>
      ) : (
        sub.references.length > 0 && (
          <div className={styles.review}>
            <References sub={sub} editable={false} />
          </div>
        )
      )}

      <div className={styles.facts}>
        <Card>
          <h2>Work</h2>
          <Facts
            rows={[
              ['With kids', labelsOf(EXPERIENCE, sub.experience).join(', ')],
              ['Ages', labelsOf(AGE_GROUPS, sub.age_groups).join(', ')],
              ['Training', labelsOf(TRAINING, sub.training).join(', ')],
              ['Free', weekWords({ mornings: sub.free_mornings as Day[], afternoons: sub.free_afternoons as Day[] })],
              ['Will go', sub.miles && `${sub.miles} miles`],
              ['Rate', sub.hourly_rate && `$${sub.hourly_rate} an hour`],
              ...(sub.status === 'approved'
                ? ([
                    ['Past jobs', sub.places.map((job) => `${job.title}, ${job.place_name}, ${yearsWords(job.years)}`).join('\n')],
                    ['Great at', labelsOf(GREAT_AT, sub.great_at).join(', ')],
                    ['Hello', sub.hello],
                  ] as [string, string | null][])
                : []),
              ...(sub.status === 'approved'
                ? ([
                    ['Schools can find them', paused ? 'No, paused by us' : sub.paused_at ? `No, taking a break since ${formatDay(sub.paused_at)}` : 'Yes'],
                    ['Schools they asked', `${sub.requests} waiting for an answer`],
                    ['Days covered', `${sub.days.covered}`],
                    ['Late cancels', `${sub.days.late_cancels}`],
                    ['Did not come', `${sub.days.no_shows}`],
                    ['Reviews', sub.days.reviews > 0 ? `${sub.days.stars} stars from ${sub.days.reviews}` : 'None yet'],
                  ] as [string, string][])
                : []),
              ['Early alerts', sub.early_alerts === null ? null : sub.early_alerts ? 'Yes' : 'No'],
            ]}
          />
        </Card>
        <Card>
          <h2>Person</h2>
          <Facts
            rows={[
              ['Name', sub.person?.full_name],
              ['Mobile', sub.person?.phone && <a href={`tel:${sub.person.phone}`}>{formatPhone(sub.person.phone)}</a>],
              ['Email', sub.email && <a href={`mailto:${sub.email}`}>{sub.email}</a>],
              ['ZIP code', [sub.zip, stateName(sub.state)].filter(Boolean).join(', ')],
              ['Joined', sub.person && formatDay(sub.person.created_at)],
              ['Sent', sub.submitted_at && formatTime(sub.submitted_at)],
              // Most people find us by themselves, so there is nothing to say then.
              ...(sub.inviters.length > 0
                ? [
                    [
                      'Invited by',
                      sub.inviters.map((one) => (
                        <span key={one.id} className={styles.inviter}>
                          <Link href={`/schools/${one.id}`}>{one.name}</Link>
                          <span className="muted"> · {KNOWN_BY[one.knows]}</span>
                        </span>
                      )),
                    ] as [string, ReactNode],
                  ]
                : []),
            ]}
          />
        </Card>
        <Photos sub={sub} />
        <History reviews={sub.reviews} />
      </div>
    </>
  );
}

/** Only what the form needs. Everything passed to it ends up in the browser. */
function forReview(sub: SubDetail) {
  return {
    id: sub.id,
    status: sub.status,
    submittedAt: sub.submitted_at!,
    id_by_video: sub.id_by_video,
    name: sub.person?.full_name ?? '',
    firstName: sub.person?.full_name?.split(' ')[0] ?? 'them',
    zip: sub.zip ?? '',
    phone: sub.person?.phone ? { href: `tel:${sub.person.phone}`, text: formatPhone(sub.person.phone) } : null,
    today: formatDay(new Date()),
    files: sub.documents.filter((file) => file.path).map((file) => ({ id: file.id, kind: file.kind, isPdf: false })),
  };
}
export type ReviewSub = ReturnType<typeof forReview>;

function References({ sub, editable }: { sub: SubDetail; editable: boolean }) {
  return (
    <Card className={styles.section}>
      <div>
        <h2>What do their references say?</h2>
        <p className="muted">You can approve before they answer. The sub only sees that an answer came in.</p>
      </div>
      <div className={styles.people}>
        {sub.references.map((one) => (
          <ReferenceCard
            // Someone new in the same place starts empty.
            key={`${one.id}-${one.email}`}
            reference={{
              id: one.id,
              name: one.name,
              email: one.email,
              relationship: labelsOf(RELATIONSHIPS, [one.relationship])[0] ?? one.relationship,
              answer: one.answer && { outcome: one.answer.outcome, note: one.answer.note, recorded_at: one.answer.recorded_at },
            }}
            subName={sub.person?.full_name ?? 'This sub'}
            editable={editable}
          />
        ))}
      </div>
    </Card>
  );
}

/** Cards and certificates from their profile, the ones to check first. */
function Credentials({ sub }: { sub: SubDetail }) {
  if (sub.credentials.length === 0) return null;
  const today = dayOf(new Date());
  const first = [...sub.credentials].sort((a, b) => Number(b.status === 'waiting') - Number(a.status === 'waiting'));
  return (
    <div className={styles.review} id="credentials">
      <Card className={styles.section}>
        <div>
          <h2>Credentials</h2>
          <p className="muted">Schools see a check once you confirm one. They never see the photo or the number.</p>
        </div>
        <div className={styles.people}>
          {first.map((one) => (
            <CredentialCard
              key={`${one.id}-${one.status}`}
              subName={sub.person?.full_name ?? 'Not known'}
              credential={{
                id: one.id,
                name: credentialName(one),
                title: one.kind === 'other' ? null : one.title,
                number: one.number,
                goodUntil: one.good_until && monthWords(one.good_until),
                sent: formatDay(one.created_at),
                state: credentialState(one, today),
                status: one.status,
                note: one.status_note,
                file: one.path ? { id: one.id, isPdf: one.content_type === 'application/pdf' } : null,
                deleted: one.path ? one.delete_after && `Will be deleted ${formatDay(one.delete_after)}` : one.file_name && 'Deleted',
              }}
            />
          ))}
        </div>
      </Card>
    </div>
  );
}

const SAID: Record<string, string> = { yes: 'Yes', somewhat: 'Somewhat', no: 'No' };

/** What people from past jobs said, anything to deal with first. */
function Vouches({ sub }: { sub: SubDetail }) {
  if (sub.vouches.length === 0) return null;
  const open = (one: SubDetail['vouches'][number]) => one.outcome !== 'vouched' && !one.handled_at;
  const first = [...sub.vouches].sort((a, b) => Number(open(b)) - Number(open(a)));
  return (
    <div className={styles.review} id="vouches">
      <Card className={styles.section}>
        <div>
          <h2>What do past jobs say?</h2>
          <p className="muted">The sub only sees who vouched. They never see an answer, a doubt or a concern.</p>
        </div>
        <div className={styles.people}>
          {first.map((one) => (
            <VouchCard
              key={one.id}
              vouch={{
                id: one.id,
                name: one.person_name,
                job: `${one.title}, ${one.place_name}`,
                email: one.person_email,
                phone: one.phone,
                outcome: one.outcome,
                answers: VOUCH_QUESTIONS.flatMap(({ value, label }) => (one[value] ? [[label, SAID[one[value]] ?? ''] as [string, string]] : [])),
                note: one.note,
                said: formatDay(one.created_at),
                handled: one.handled_at && formatDay(one.handled_at),
              }}
            />
          ))}
        </div>
      </Card>
    </div>
  );
}

function Photos({ sub }: { sub: SubDetail }) {
  const waiting = sub.status === 'draft' || sub.status === 'needs_more';
  return (
    <Card>
      <h2>Photos</h2>
      {waiting ? (
        <p className={`muted ${styles.line}`}>
          {sub.status === 'needs_more' ? 'Photos show here again once they send it back.' : 'Photos show here once they are sent for review.'}
        </p>
      ) : sub.documents.length === 0 ? (
        <p className={`muted ${styles.line}`}>Nothing was uploaded.</p>
      ) : (
        <Facts
          rows={sub.documents.map((file) => [
            PAPERS[file.kind],
            <span key={file.id}>
              {file.path ? (
                <a href={`/files/${file.id}`} target="_blank" rel="noreferrer">
                  Open
                </a>
              ) : (
                'Deleted'
              )}
              <span className="muted"> · Sent {formatDay(file.uploaded_at)}</span>
              {file.path && file.delete_after && <span className="muted"> · Will be deleted {formatDay(file.delete_after)}</span>}
            </span>,
          ])}
        />
      )}
    </Card>
  );
}
