import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Facts } from '@/components/review/facts';
import styles from '@/components/review/review.module.css';
import { Badge, Card, Notice } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { formatDay, formatTime, howLong } from '@/lib/format';
import { getReport, type Report } from '@/lib/reports';
import { requireAdmin } from '@/lib/require-admin';
import { reasonOf } from '@/lib/review';
import { formatPhone } from '@mobile/lib/validate';

import chat from './chat.module.css';
import { Settle } from './settle';

export const metadata: Metadata = { title: 'Report' };

const STATUS: Record<string, string> = { invited: 'Invited', talking: 'Talking', bench: 'On the bench', declined: 'Said no', ended: 'Ended' };

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const report = await getReport((await params).id);
  if (!report) notFound();

  const reason = reasonOf(report.reason);
  const { school, sub } = report;
  const names = { school: school.person ?? 'The school', sub: sub.name ?? 'The sub' };
  const told = report.side === 'school' ? `${names.school} at ${school.name ?? 'a school'}` : names.sub;
  const about = report.side === 'school' ? names.sub : (school.name ?? 'A school');
  const messages = [{ id: 'invite', side: 'school' as const, body: report.invite, at: report.invited_at }, ...report.messages];

  return (
    <>
      <Link href="/" className={styles.back}>
        <Icon name="back" size={20} /> To do
      </Link>
      <header className={styles.head}>
        <h1>Report about {about}</h1>
        <Badge tone={reason.urgent ? 'fix' : 'wait'}>{reason.label}</Badge>
        {!report.handled_at && <span className="muted">Waiting {howLong(report.created_at)}</span>}
      </header>

      <div className={styles.review}>
        <Card className={styles.section}>
          <div>
            <h2>What {told} told us</h2>
            <p style={{ marginTop: 8, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{report.note ? `“${report.note}”` : 'They wrote nothing more.'}</p>
            <p className="muted">{formatTime(report.created_at)}</p>
          </div>
          {report.handled_at ? (
            <p className="muted">Dealt with {formatDay(report.handled_at)}</p>
          ) : (
            <>
              <Notice icon="shield">
                {reason.next} {about} does not know about this report.
              </Notice>
              <Settle id={report.id} />
            </>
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
