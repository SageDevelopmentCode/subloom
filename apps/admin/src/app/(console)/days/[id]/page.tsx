import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Facts } from '@/components/review/facts';
import styles from '@/components/review/review.module.css';
import { Badge, Card, Notice } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { getDispute, type Dispute } from '@/lib/days';
import { howLong } from '@/lib/format';
import { requireAdmin } from '@/lib/require-admin';
import { DISPUTES } from '@/lib/review';
import { formatPhone } from '@mobile/lib/validate';

import { Settle } from './settle';

export const metadata: Metadata = { title: 'A day two people see differently' };

const REASONS = { sick: 'Sick', family: 'Family', travel: 'Car or travel', other: 'Something else' };
const ANSWERS = { was_there: 'I was there', told_first: 'I told them first', they_cancelled: 'They cancelled', right: 'They are right' };

export default async function DayPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const found = await getDispute((await params).id);
  if (!found) notFound();

  const { kind, school, sub, zone } = found;
  const names = { school: school.name ?? 'The school', sub: sub.name ?? 'The sub' };
  const time = (iso: string | null) => (iso ? new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(new Date(iso)) : 'Nothing');
  const moment = (iso: string) => new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  const span = (from: string | null, to: string | null) => `${time(from)} to ${time(to)}`;
  const day = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(found.day));
  // Without a clock-in, what was booked stands for their side. The database uses the same.
  const theirs = span(found.sub_in ?? found.starts_at, found.sub_out ?? found.ends_at);

  return (
    <>
      <Link href="/" className={styles.back}>
        <Icon name="back" size={20} /> To do
      </Link>
      <header className={styles.head}>
        <h1>{day}</h1>
        <Badge tone="wait">{DISPUTES[kind]}</Badge>
        {found.open && <span className="muted">Waiting {howLong(found.since)}</span>}
      </header>

      <div className={styles.facts} style={{ marginBottom: 26 }}>
        <Card>
          <h2>{names.school} says</h2>
          <Facts
            rows={
              kind === 'hours'
                ? [
                    ['Hours', span(found.said_in, found.said_out)],
                    ['In words', found.school_words],
                  ]
                : [
                    ['What', kind === 'no_show' ? `${names.sub} did not come` : `${names.sub} cancelled late, and it should count`],
                    ['When', found.made_at && moment(found.made_at)],
                  ]
            }
          />
        </Card>
        <Card>
          <h2>{names.sub} says</h2>
          <Facts
            rows={[
              ...(kind === 'hours' ? ([['Hours', theirs]] as [string, string][]) : ([['Answer', found.answer && ANSWERS[found.answer]]] as [string, string | null][])),
              ['In words', found.sub_words],
              ...(found.reason ? ([['Why they cancelled', `${REASONS[found.reason]}. The school does not see this`]] as [string, string][]) : []),
            ]}
          />
        </Card>
      </div>

      <div className={styles.review}>
        <Card className={styles.section}>
          {found.open ? (
            <>
              <Notice icon="phone">Call both before you decide. They both hear what you pick.</Notice>
              <Settle id={found.id} sides={choices(found, names, span(found.said_in, found.said_out), theirs)} />
            </>
          ) : (
            <p className="muted">{found.settled ? `Settled for ${names[found.settled]}` : 'There is nothing to decide here.'}</p>
          )}
        </Card>
      </div>

      <div className={styles.facts} style={{ marginBottom: 26 }}>
        <Card>
          <h2>What we know</h2>
          <Facts
            rows={[
              ['Booked', span(found.starts_at, found.ends_at)],
              ['Clocked in', found.sub_in ? `${time(found.sub_in)}, by the ${found.in_by === 'school' ? 'school' : 'sub'}` : 'No'],
              ['Clocked out', found.sub_out ? time(found.sub_out) : 'No'],
              ['Changed by hand', found.fixed ? 'Yes' : 'No'],
            ]}
          />
        </Card>
        <Card>
          <h2>Who to call</h2>
          <Facts
            rows={[
              ['School', <Link key="school" href={`/schools/${school.id}`}>{names.school}</Link>],
              ['Person', school.person],
              ['Call', school.phone && <a key="call" href={`tel:${school.phone}`}>{formatPhone(school.phone)}</a>],
              ['Sub', <Link key="sub" href={`/subs/${sub.id}`}>{names.sub}</Link>],
              ['Call them', sub.phone && <a key="sub-call" href={`tel:${sub.phone}`}>{formatPhone(sub.phone)}</a>],
            ]}
          />
        </Card>
      </div>
    </>
  );
}

function choices({ kind, sub_in: clockedIn }: Dispute, names: { school: string; sub: string }, said: string, theirs: string) {
  const school = { label: `${names.school} is right`, then: '' };
  const sub = { label: `${names.sub} is right`, then: '' };
  if (kind === 'hours') {
    school.then = `The day counts as ${said}.`;
    sub.then = `The day counts as ${theirs}.`;
  } else {
    school.then = `It stays on ${names.sub}'s record as a ${kind === 'cancel' ? 'late cancel' : 'no-show'}.`;
    sub.then = kind === 'no_show' && clockedIn ? 'Nothing goes on their record, and the day counts as worked.' : 'Nothing goes on their record.';
  }
  return { school, sub };
}
