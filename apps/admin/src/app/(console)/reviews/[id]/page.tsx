import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Facts } from '@/components/review/facts';
import styles from '@/components/review/review.module.css';
import { Badge, Card, Notice } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { count, dueWords, formatTime } from '@/lib/format';
import { requireAdmin } from '@/lib/require-admin';
import { canBeWrong, factRows, FOUND, SAYS, starsAfter, TAGS, WHYS } from '@/lib/review-facts';
import { getReviewAsk, type ReviewAsk } from '@/lib/reviews';
import { formatPhone } from '@mobile/lib/validate';

import { Decide } from './decide';

export const metadata: Metadata = { title: 'A review that may be wrong' };

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const found = await getReviewAsk((await params).id);
  if (!found) notFound();

  const { review, facts, school, sub } = found;
  const open = !found.ended_at;
  const due = dueWords({ what: 'Decide', by: found.decide_by });
  const day = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(found.day));
  const names = { school: school?.name ?? found.with_name, sub: sub.name ?? 'The sub' };

  return (
    <>
      <Link href="/" className={styles.back}>
        <Icon name="back" size={20} /> To do
      </Link>
      <header className={styles.head}>
        <h1>{names.sub} says a review is wrong</h1>
        {open && <Badge tone={due.tone}>{due.label}</Badge>}
      </header>

      <div className={styles.facts} style={{ marginBottom: 18 }}>
        <Card>
          <h2>The review</h2>
          <Facts
            rows={[
              ['From', names.school],
              ['Day', day],
              ...(review
                ? ([
                    ['Stars', `${review.stars} of 5`],
                    ['Says', review.tags.map((tag) => TAGS[tag]).join(', ') || 'Nothing more'],
                    ['Written', formatTime(review.at)],
                  ] as [string, string][])
                : ([['Now', 'Gone, because the school left']] as [string, string][])),
            ]}
          />
        </Card>
        <Card>
          <h2>What {names.sub} says</h2>
          <Facts
            rows={[
              ['Wrong', found.wrong.map((fact) => SAYS[fact]).join(', ')],
              ['In words', found.words ?? <span className="muted">No words</span>],
              ['Sent', formatTime(found.asked_at)],
              ['Asked before', found.asked > 1 ? `${count(found.asked - 1, 'other time')}. We took ${found.removed} off` : 'Never'],
            ]}
          />
        </Card>
      </div>

      {review && facts && (
        <div className={styles.review}>
          <Card className={styles.section}>
            <h2>What we can check</h2>
            <table className={styles.compare}>
              <thead>
                <tr>
                  <th scope="col">It says</th>
                  <th scope="col">What we know</th>
                  <th scope="col">Does that prove it?</th>
                </tr>
              </thead>
              <tbody>
                {factRows(review.tags, review.stars, facts).map(({ says, know, shows, proof }) => (
                  <tr key={says}>
                    <td>{says}</td>
                    <td>{know.length > 0 ? know.join('\n') : <span className="muted">Nothing</span>}</td>
                    <td>
                      <Badge tone={shows === 'wrong' ? 'fix' : shows === 'right' ? 'done' : 'idle'}>{shows === 'wrong' ? 'Does not match' : shows === 'right' ? 'Matches' : 'Can not tell'}</Badge>
                      <p className="muted" style={{ marginTop: 6 }}>
                        {proof}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      <div className={styles.review}>
        <Card className={styles.section}>
          <h2>{open ? 'What do you decide?' : 'What we decided'}</h2>
          {open && review ? (
            <>
              <Notice icon="phone">{`Not sure? Call both. Do not tell ${names.school} that ${names.sub} asked. Say you check the times of that day.`}</Notice>
              <Decide id={found.id} sub={names.sub} school={names.school} options={canBeWrong(review.tags)} stars={starsAfter(found.rating)} />
            </>
          ) : (
            <Result found={found} names={names} />
          )}
        </Card>
      </div>

      <div className={styles.facts} style={{ marginBottom: 26 }}>
        <Card>
          <h2>Who to call</h2>
          <Facts
            rows={[
              ['Sub', <Link key="sub" href={`/subs/${sub.id}`}>{names.sub}</Link>],
              ['Call them', sub.phone && <a key="sub-call" href={`tel:${sub.phone}`}>{formatPhone(sub.phone)}</a>],
              ...(school
                ? ([
                    ['School', <Link key="school" href={`/schools/${school.id}`}>{names.school}</Link>],
                    ['Person', school.person],
                    ['Call', school.phone && <a key="call" href={`tel:${school.phone}`}>{formatPhone(school.phone)}</a>],
                  ] as [string, React.ReactNode][])
                : []),
            ]}
          />
        </Card>
      </div>
    </>
  );
}

function Result({ found: { answer, found, why, ended_at }, names }: { found: ReviewAsk; names: { school: string; sub: string } }) {
  const when = <span className="muted">{formatTime(ended_at!)}</span>;
  if (answer === 'gone') {
    return (
      <p>
        {names.school} left before we answered, and the review went with them. {when}
      </p>
    );
  }
  return (
    <p>
      {answer === 'removed' ? `We took it off: ${(found ?? []).map((fact) => FOUND[fact]).join(', ')}.` : `It stays: ${WHYS.find(({ value }) => value === why)?.label.toLowerCase()}.`} {when}
    </p>
  );
}
