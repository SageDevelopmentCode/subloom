import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Facts } from '@/components/review/facts';
import styles from '@/components/review/review.module.css';
import { Badge, Card, Notice } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { clockAt, howLong } from '@/lib/format';
import { getPayQuestion, type PayQuestion } from '@/lib/pay';
import { requireAdmin } from '@/lib/require-admin';
import { PAY_ENDS, PAY_PROBLEMS } from '@/lib/review';
import { moneyWords } from '@mobile/lib/rate';
import { formatPhone } from '@mobile/lib/validate';

import { Settle, type Choice } from './settle';

export const metadata: Metadata = { title: 'A pay problem' };

const ANSWERS = { paid: 'It was paid', reply: 'Wrote back', team: 'Asks us to decide' };
const HOWS = { cash: 'cash', check: 'check', app: 'payment app', payroll: 'payroll' };
const STATES = { marked: 'the sub has not answered', got: 'the sub got it', closed: 'closed without an answer', missing: 'the sub says it did not arrive', undone: 'the school took it back' };

export default async function PayPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const found = await getPayQuestion((await params).id);
  if (!found) notFound();

  const { kind, school, sub, zone } = found;
  const time = (iso: string) => new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  const span = (from: string, to: string) => `${time(from)} to ${time(to)}`;
  const date = (day: string, weekday?: 'long') => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday, month: weekday ? 'long' : 'short', day: 'numeric' }).format(new Date(day));
  const open = !found.ended_at;
  const short = found.why === 'short_notice';
  const owed = Math.max(found.cents - found.paid_cents, 0);

  return (
    <>
      <Link href="/" className={styles.back}>
        <Icon name="back" size={20} /> To do
      </Link>
      <header className={styles.head}>
        <h1>{`${short ? 'Short-notice pay' : 'Pay'} for ${date(found.day, 'long')}`}</h1>
        <Badge tone={open ? 'wait' : 'done'}>{PAY_PROBLEMS[kind]}</Badge>
        {open && <span className="muted">Waiting {howLong(found.made_at)}</span>}
      </header>

      <div className={styles.facts} style={{ marginBottom: 26 }}>
        <Card>
          <h2>{sub.name} says</h2>
          <Facts
            rows={[
              ['What', PAY_PROBLEMS[kind]],
              ...(found.real_in && found.real_out ? ([['Real hours', span(found.real_in, found.real_out)]] as [string, string][]) : []),
              ...(found.got_cents ? ([['Got', moneyWords(found.got_cents)]] as [string, string][]) : []),
              ['In words', found.words ?? 'Nothing'],
            ]}
          />
        </Card>
        <Card>
          <h2>{school.name} says</h2>
          <Facts
            rows={[
              ['Answer', found.school_answer && ANSWERS[found.school_answer]],
              ['In words', found.school_words ?? (found.school_answer && 'Nothing')],
            ]}
          />
        </Card>
      </div>

      <div className={styles.review}>
        <Card className={styles.section}>
          {open ? (
            <>
              <Notice icon="phone">{found.school_answer ? 'Call both before you decide. They both hear what you pick.' : 'The school has not answered yet. Give it a day before you decide.'}</Notice>
              {found.checking && <Notice icon="clock">The two are still agreeing on the hours of this day.</Notice>}
              <Settle
                id={found.id}
                choices={choices(found, owed)}
                times={found.has_day ? { day: found.day, zone, rate: found.rate, from: clockAt(found.real_in ?? found.came_in, zone), to: clockAt(found.real_out ?? found.went_out, zone) } : null}
              />
            </>
          ) : (
            <p className="muted">{found.ended_by === 'team' ? (found.settled ? PAY_ENDS[found.settled] : 'We settled this.') : found.ended_by === 'school' ? 'The school used the hours of the sub.' : 'The sub said it is fixed.'}</p>
          )}
        </Card>
      </div>

      <div className={styles.facts} style={{ marginBottom: 26 }}>
        <Card>
          <h2>What we know</h2>
          <Facts
            rows={[
              ...(short ? ([['What it is for', 'The school cancelled less than 24 hours before, and chose to pay']] as [string, string][]) : []),
              [short ? 'Hours it pays' : 'Agreed hours', span(found.came_in, found.went_out)],
              ['Pay', `${moneyWords(found.cents)}, at $${found.rate} an hour`],
              ['Still owed', owed > 0 ? moneyWords(owed) : 'Nothing'],
              ...(found.payments.length === 0
                ? ([['Payments', 'None marked']] as [string, string][])
                : found.payments.map((one): [string, string] => [`Paid ${date(one.paid_on)}`, `${moneyWords(one.said_cents)}${one.how ? ` by ${HOWS[one.how]}` : ''}, ${STATES[one.status]}${one.cents < one.said_cents ? `. ${moneyWords(one.cents)} arrived` : ''}`])),
            ]}
          />
        </Card>
        <Card>
          <h2>Who to call</h2>
          <Facts
            rows={[
              ['School', school.id ? <Link key="school" href={`/schools/${school.id}`}>{school.name}</Link> : `${school.name}, account deleted`],
              ['Person', school.person],
              ['Call', school.phone && <a key="call" href={`tel:${school.phone}`}>{formatPhone(school.phone)}</a>],
              ['Sub', sub.id ? <Link key="sub" href={`/subs/${sub.id}`}>{sub.name}</Link> : `${sub.name}, account deleted`],
              ['Call them', sub.phone && <a key="sub-call" href={`tel:${sub.phone}`}>{formatPhone(sub.phone)}</a>],
            ]}
          />
        </Card>
      </div>
    </>
  );
}

function choices({ cents, school, sub, payments }: PayQuestion, owed: number): Choice[] {
  const waits = payments.some(({ status }) => status === 'marked' || status === 'closed');
  return [
    { answer: 'paid', label: `${sub.name} was paid`, then: `The day counts as paid in full, ${moneyWords(cents)}.` },
    // Without a payment to take back it is owed already.
    { answer: 'owed', label: 'It is still owed', then: waits ? `A payment that did not arrive no longer counts, and ${school.name} is asked to pay.` : `${moneyWords(owed)} stays owed, and ${school.name} is reminded again.` },
    { answer: 'close', label: 'Close it', then: 'Nothing changes. For something that needs no decision.' },
  ];
}
