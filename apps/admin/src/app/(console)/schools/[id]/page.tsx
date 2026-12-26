import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ButtonLink } from '@/components/ui/button';
import { Badge, Card, Notice } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { emailsOff } from '@/lib/env';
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
import { checkLabel, reasonLabel } from '@/lib/review';
import { getSchool, nextWaiting, type SchoolDetail } from '@/lib/schools';
import { proofName } from '@mobile/lib/proofs';
import { stateName } from '@mobile/lib/us-states';
import { formatPhone } from '@mobile/lib/validate';

import { ReviewForm } from './review-form';
import styles from './review.module.css';
import { SendAgain } from './send-again';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> };

export const metadata: Metadata = { title: 'School' };

export default async function SchoolPage({ params, searchParams }: Props) {
  await requireAdmin();
  const school = await getSchool((await params).id);
  if (!school) notFound();

  const status = statusOf(school.status);
  const justDone = !!(await searchParams).done && school.reviews[0]?.decision === school.status;
  const next = justDone ? await nextWaiting(school.id) : null;
  const toDo = justDone || school.status === 'in_review';
  const canDecide = school.status === 'in_review' || school.status === 'declined';

  return (
    <>
      <Link href={toDo ? '/' : `/schools?status=${school.status}`} className={styles.back}>
        <Icon name="back" size={20} /> {toDo ? 'To do' : 'Schools'}
      </Link>
      <header className={styles.head}>
        <h1>{school.name ?? 'No name yet'}</h1>
        <Badge tone={status.tone}>{status.label}</Badge>
        {school.status === 'in_review' && <span className="muted">Waiting {howLong(school.submitted_at!)}</span>}
      </header>

      <Result school={school} justDone={justDone} next={next} />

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
        <Files school={school} />
        <History school={school} />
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

function Result({ school, justDone, next }: { school: SchoolDetail; justDone: boolean; next: string | null }) {
  const latest = school.reviews[0];
  if (!latest || latest.decision !== school.status) return null;
  if (!latest.emailed_at) return <SendAgain schoolId={school.id} off={emailsOff()} />;
  if (!justDone) return null;
  return (
    <div className={styles.result}>
      <Notice icon="check">
        {statusOf(school.status).label === 'Needs them' ? 'Sent.' : `${statusOf(school.status).label}.`} We emailed {school.email}.
      </Notice>
      <ButtonLink kind="primary" href={next ? `/schools/${next}` : '/'}>
        {next ? 'Next one' : 'See the list'}
      </ButtonLink>
    </div>
  );
}

function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className={styles.list}>
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value || <span className="muted">Not yet</span>}</dd>
        </div>
      ))}
    </dl>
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

function History({ school }: { school: SchoolDetail }) {
  return (
    <Card>
      <h2>History</h2>
      {school.reviews.length === 0 ? (
        <p className={`muted ${styles.line}`}>No answers sent yet.</p>
      ) : (
        <ol className={styles.history}>
          {school.reviews.map((review) => {
            const { label, tone } = statusOf(review.decision);
            return (
              <li key={review.id}>
                <p className={styles.when}>
                  <Badge tone={tone}>{review.decision === 'needs_more' ? 'Asked for more' : label}</Badge>
                  <span className="muted">{formatTime(review.created_at)}</span>
                </p>
                {review.message && <p>“{review.message}”</p>}
                {review.reasons.length > 0 && <p className="muted">Why: {review.reasons.map(reasonLabel).join(', ')}</p>}
                {review.checks.length > 0 && <p className="muted">Matched: {review.checks.map(checkLabel).join(', ')}</p>}
                {review.private_note && <p className="muted">Team note: {review.private_note}</p>}
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
