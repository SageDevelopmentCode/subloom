import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Facts } from '@/components/review/facts';
import { History } from '@/components/review/history';
import { Result } from '@/components/review/result';
import styles from '@/components/review/review.module.css';
import { SafetyCard } from '@/components/safety/safety-card';
import { Badge, Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import {
  ACCREDITED,
  addressLines,
  capitalize,
  formatDay,
  formatTime,
  howLong,
  KIDS,
  PAPERS,
  ROLES,
  statusOf,
} from '@/lib/format';
import { requireAdmin } from '@/lib/require-admin';
import { getSafety } from '@/lib/safety';
import { getSchool, type SchoolDetail } from '@/lib/schools';
import { nextWaiting } from '@/lib/todo';
import { proofName } from '@mobile/lib/proofs';
import { daysWords, type Day } from '@mobile/lib/week';
import { stateName } from '@mobile/lib/us-states';
import { formatPhone } from '@mobile/lib/validate';
import { phoneOf } from '@/lib/phone';

import { sendAgain } from './actions';
import { ReviewForm } from './review-form';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> };

export const metadata: Metadata = { title: 'School' };

export default async function SchoolPage({ params, searchParams }: Props) {
  await requireAdmin();
  const { id } = await params;
  const school = await getSchool(id);
  if (!school) notFound();
  const safety = await getSafety(id);

  const status = statusOf(school.status);
  const justDone = !!(await searchParams).done && school.reviews[0]?.decision === school.status;
  const next = justDone ? await nextWaiting(school.id) : null;
  const toDo = justDone || school.status === 'in_review';
  const canDecide = school.status === 'in_review' || school.status === 'approved' || school.status === 'declined';

  return (
    <>
      <Link href={toDo ? '/' : `/schools?status=${school.status}`} className={styles.back}>
        <Icon name="back" size={20} /> {toDo ? 'To do' : 'Schools'}
      </Link>
      <header className={styles.head}>
        <h1>{school.name ?? 'No name yet'}</h1>
        <Badge tone={status.tone}>{status.label}</Badge>
        {safety.pause && !safety.pause.ended_at && <Badge tone="fix">Paused by us</Badge>}
        {school.status === 'in_review' && <span className="muted">Waiting {howLong(school.submitted_at!)}</span>}
        <Link href={`/activity?about=${school.id}`} className={styles.more}>
          See activity
        </Link>
      </header>

      <Result signUp={school} justDone={justDone} next={next} sendAgain={sendAgain} />

      <SafetyCard about={school.id} name={school.name ?? 'this school'} status={school.status} phone={phoneOf(school.owner?.phone)} safety={safety} />

      {canDecide && (
        // A new submission starts with nothing ticked.
        <ReviewForm key={`${school.status}-${school.submitted_at}`} school={forReview(school)} />
      )}

      <div className={styles.facts}>
        <Card>
          <h2>School details</h2>
          <Facts
            rows={[
              ['Address', addressLines(school).join('\n')],
              ['Kids', school.kid_count && KIDS[school.kid_count]],
              ['Ages', school.age_min && (school.age_min === school.age_max ? `${school.age_min}` : `${school.age_min} to ${school.age_max}`)],
              ['Teaching style', school.teaching_styles.map(capitalize).join(', ')],
              ['Accredited', school.accreditation && ACCREDITED[school.accreditation]],
              ['State', stateName(school.state)],
            ]}
          />
        </Card>
        <Card>
          <h2>Owner</h2>
          <Facts
            rows={[
              ['Name', school.owner?.full_name],
              ['Role', school.owner_role && ROLES[school.owner_role]],
              ['Mobile', school.owner?.phone && <a href={`tel:${school.owner.phone}`}>{formatPhone(school.owner.phone)}</a>],
              ['Email', school.email && <a href={`mailto:${school.email}`}>{school.email}</a>],
              ['Joined', school.owner && formatDay(school.owner.created_at)],
              ['Sent', school.submitted_at && formatTime(school.submitted_at)],
            ]}
          />
        </Card>
        {school.status === 'approved' && <Bench bench={school.bench} />}
        {school.status === 'approved' && <Days days={school.days} />}
        <Files school={school} />
        <History reviews={school.reviews} />
      </div>
    </>
  );
}

/** Only what the form needs. Everything passed to it ends up in the browser. */
function forReview(school: SchoolDetail) {
  const files = school.documents
    .filter((file) => file.path)
    .map((file) => ({ id: file.id, kind: file.kind, isPdf: file.content_type === 'application/pdf' }));
  return {
    id: school.id,
    status: school.status,
    submittedAt: school.submitted_at!,
    proof_by_video: school.proof_by_video,
    id_by_video: school.id_by_video,
    paperName: proofName(school.proof_type) ?? 'Paper',
    ownerFirstName: school.owner?.full_name?.split(' ')[0] ?? 'the owner',
    phone: school.owner?.phone ? { href: `tel:${school.owner.phone}`, text: formatPhone(school.owner.phone) } : null,
    typed: {
      name: school.name ?? '',
      address: addressLines(school).join('\n'),
      owner: [school.owner?.full_name, school.owner_role && ROLES[school.owner_role]].filter(Boolean).join(' · '),
      date: `Today is ${formatDay(new Date())}`,
    } as Record<string, string>,
    files,
  };
}
export type ReviewSchool = ReturnType<typeof forReview>;

/** Only numbers. Who is on a bench is between the school and the sub. */
function Bench({ bench }: { bench: SchoolDetail['bench'] }) {
  return (
    <Card>
      <h2>Bench</h2>
      <Facts
        rows={[
          ['Subs', `${bench.subs}`],
          ['Checks that ran out', `${bench.ran_out}`],
          ['On their way', `${bench.on_their_way}`],
          ['Open invites', `${bench.invites}`],
          ['Subs can find it', bench.listed_days ? `Yes, for ${daysWords(bench.listed_days as Day[])}` : 'No'],
          ['Subs asking to join', `${bench.requests}`],
        ]}
      />
    </Card>
  );
}

/** How its booked days went. A cancel or a no-show counts once the sub had two days to answer. */
function Days({ days }: { days: SchoolDetail['days'] }) {
  return (
    <Card>
      <h2>Days</h2>
      <Facts
        rows={[
          ['Covered', `${days.covered}`],
          ['Late cancels by subs', `${days.late_cancels}`],
          ['Subs who did not come', `${days.no_shows}`],
          ['Late cancels by the school', `${days.cancelled_late}`],
          ['Days it was closed', `${days.closed_days}`],
          ['Reviews from subs', `${days.reviews}`],
        ]}
      />
    </Card>
  );
}

function Files({ school }: { school: SchoolDetail }) {
  const hidden = school.status === 'draft' || school.status === 'needs_more' || school.status === 'waitlist';
  return (
    <Card>
      <h2>Files</h2>
      {hidden ? (
        <p className={`muted ${styles.line}`}>{school.status === 'needs_more' ? 'Files show here again once they send it back.' : 'Papers and ID photos show here once they are sent for review.'}</p>
      ) : school.documents.length === 0 ? (
        <p className={`muted ${styles.line}`}>Nothing was uploaded.</p>
      ) : (
        <Facts
          rows={school.documents.map((file) => [
            file.kind === 'proof' ? (proofName(school.proof_type) ?? PAPERS.proof) : PAPERS[file.kind],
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
