import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Facts } from '@/components/review/facts';
import styles from '@/components/review/review.module.css';
import safety from '@/components/safety/safety.module.css';
import { TheirSide } from '@/components/safety/their-side';
import { Badge, Card, Notice } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { dueWords, formatDay, formatTime } from '@/lib/format';
import { getReport, type Report } from '@/lib/reports';
import { requireAdmin } from '@/lib/require-admin';
import { reasonOf, reportChecks } from '@/lib/review';
import { formatPhone } from '@mobile/lib/validate';

import chat from './chat.module.css';
import { Read, Settle } from './settle';

export const metadata: Metadata = { title: 'Report' };

const STATUS: Record<string, string> = { invited: 'Invited', talking: 'Talking', bench: 'On the bench', declined: 'Said no', ended: 'Ended' };

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const report = await getReport((await params).id);
  if (!report) notFound();

  const reason = reasonOf(report.reason);
  const { school, sub, pause, day } = report;
  const names = { school: school.person ?? 'The school', sub: sub.name ?? 'The sub' };
  const told = report.side === 'school' ? `${names.school} at ${school.name ?? 'a school'}` : names.sub;
  const about = report.side === 'school' ? names.sub : (school.name ?? 'A school');
  // What they are called in a sentence, and on a button.
  const short = report.side === 'school' ? names.sub.split(' ')[0] : about;
  const other = report.side === 'school' ? sub : school;
  const messages = [{ id: 'invite', side: 'school' as const, body: report.invite, at: report.invited_at }, ...report.messages];
  const paused = !!pause && !pause.ended_at;
  const due = dueWords(report.read_at ? { what: 'Decide', by: report.decide_by } : { what: 'Read', by: report.read_by });

  return (
    <>
      <Link href="/" className={styles.back}>
        <Icon name="back" size={20} /> To do
      </Link>
      <header className={styles.head}>
        <h1>Report about {about}</h1>
        <Badge tone={reason.urgent ? 'fix' : 'wait'}>{reason.label}</Badge>
        {report.danger && <Badge tone="fix">In danger now</Badge>}
        {paused && <Badge tone="fix">Paused now</Badge>}
        {!report.handled_at && <Badge tone={due.tone}>{due.label}</Badge>}
      </header>
      {!report.handled_at && !report.read_at && <Read id={report.id} />}

      <div className={styles.review}>
        <Card className={styles.section}>
          <div>
            <h2>What {told} told us</h2>
            <p style={{ marginTop: 8, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{report.note ? `“${report.note}”` : 'They wrote nothing more.'}</p>
            <p className="muted">
              {formatTime(report.created_at)}
              {day && ` · On the day of ${formatDay(`${day.day}T18:00:00Z`)}`}
            </p>
            {report.notes.map((note) => (
              <div key={note.id} style={{ marginTop: 12 }}>
                <p style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>“{note.body}”</p>
                <p className="muted">Added {formatTime(note.at)}</p>
              </div>
            ))}
          </div>
          <Notice icon="shield">
            {!report.handled_at && `${reason.next} `}
            {about} does not know who told us. Do not say it, or which day it was.
          </Notice>
          <div className={safety.calls}>
            <Call name={school.person ?? 'the school'} phone={school.phone} />
            <Call name={names.sub} phone={sub.phone} />
          </div>
          {report.others.length > 0 && (
            <div>
              <p className="muted">Other reports. Read them together.</p>
              <ul className={safety.others}>
                {report.others.map((one) => (
                  <li key={one.id}>
                    <Link href={`/reports/${one.id}`}>{reasonOf(one.reason).label}</Link>{' '}
                    <span className="muted">
                      {formatDay(one.at)}, about {one.back ? told : about}
                    </span>{' '}
                    {one.open && <Badge tone="fix">Open</Badge>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        {pause && (
          <Card className={styles.section}>
            <h2>{short === about ? `The side of ${about}` : `${short}’s side`}</h2>
            {pause.here && !pause.ended_at && <Notice icon="alert">{short} is still at work today. Call the school, so someone takes over.</Notice>}
            <TheirSide pause={pause} name={short} phone={other.phone ? { href: `tel:${other.phone}`, text: formatPhone(other.phone) } : null} />
          </Card>
        )}

        <Card className={styles.section}>
          <h2>{report.handled_at ? 'What we decided' : 'What do you decide?'}</h2>
          {report.handled_at ? (
            <div>
              <p>
                {pause?.report_id === report.id && pause.ended_as === 'back' ? `${about} is back.` : other.status === 'declined' ? `${about} is off Subloom.` : 'Closed.'} <span className="muted">{formatDay(report.handled_at)}</span>
              </p>
              {report.checks.length > 0 && (
                <p className="muted">
                  {reportChecks(names.school, names.sub)
                    .filter((check) => report.checks.includes(check.id))
                    .map((check) => check.label)
                    .join(' · ')}
                </p>
              )}
              {report.answer && (
                <p style={{ marginTop: 8 }}>
                  We told {told}: “{report.answer}”
                </p>
              )}
            </div>
          ) : (
            <Settle
              // What can be decided changes with a pause.
              key={`${paused}-${other.status}`}
              id={report.id}
              about={short}
              sender={told}
              school={names.school}
              sub={names.sub}
              paused={paused}
              approved={other.status === 'approved'}
              checked={report.checks}
            />
          )}
        </Card>
      </div>

      <div className={styles.facts} style={{ marginBottom: 26 }}>
        <Side title="School" href={`/schools/${school.id}`} name={school.name} person={school.person} phone={school.phone} told={report.side === 'school'} />
        <Side title="Sub" href={`/subs/${sub.id}`} name={sub.name} phone={sub.phone} told={report.side === 'sub'} />
      </div>

      <Card>
        <h2>Their chat</h2>
        <p className="muted">
          {STATUS[report.status] ?? report.status}
          {report.ended_by && ` by ${report.ended_by === 'team' ? 'the team' : names[report.ended_by]}`}. You can read this because someone reported it.
        </p>
        <div className={chat.chat}>
          {messages.map(({ id, side, body, at }) => (
            <div key={id} className={`${chat.said} ${side === report.side ? chat.told : ''}`}>
              <p className="muted">
                {names[side]} · {formatTime(at)}
              </p>
              <p>{body}</p>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

function Call({ name, phone }: { name: string; phone: string | null }) {
  if (!phone) return null;
  return (
    <a href={`tel:${phone}`} className={safety.call}>
      <Icon name="phone" size={20} /> Call {name.split(' ')[0] === 'the' ? name : name.split(' ')[0]}
    </a>
  );
}

type SideProps = { title: string; href: string; name: string | null; person?: string | null; phone: Report['sub']['phone']; told: boolean };

/** Who to call, and where to take them off Subloom. */
function Side({ title, href, name, person, phone, told }: SideProps) {
  return (
    <Card>
      <h2>
        {title} {told && <Badge tone="idle">Told us</Badge>}
      </h2>
      <Facts
        rows={[
          ['Name', <Link key="name" href={href}>{name ?? 'No name yet'}</Link>],
          ...(person ? ([['Person', person]] as [string, string][]) : []),
          ['Call', phone && <a key="call" href={`tel:${phone}`}>{formatPhone(phone)}</a>],
        ]}
      />
    </Card>
  );
}
