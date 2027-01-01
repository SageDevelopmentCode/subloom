import Link from 'next/link';
import type { ReactNode } from 'react';

import { Facts } from '@/components/review/facts';
import { Badge, Card } from '@/components/ui/card';
import { formatDay, formatTime, statusOf } from '@/lib/format';
import type { Account } from '@/lib/lost';
import { formatPhone } from '@mobile/lib/validate';

export const dayAt = ({ starts_at, with: other }: { starts_at: string; with: string }, zone: string) =>
  `${new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(starts_at))}, ${other}`;

/** The account, and the number we call. */
export function AccountCard({ account, children }: { account: Account; children?: ReactNode }) {
  const { name, side, page_id, place, status, email, phone, phone_before, email_before, zone } = account;
  return (
    <Card>
      <h2>
        The account {account.paused && <Badge tone="fix">Paused</Badge>} {account.on_team && <Badge tone="fix">On our team</Badge>}
      </h2>
      <Facts
        rows={[
          ['Name', page_id ? <Link key="name" href={`/${side === 'school' ? 'schools' : 'subs'}/${page_id}`}>{name ?? 'No name yet'}</Link> : (name ?? 'No name yet')],
          [side === 'school' ? 'School' : 'Side', side === 'school' ? place : 'Sub'],
          ['Status', status && statusOf(status).label],
          ['Email now', email],
          ...(email_before ? ([['Email before', `${email_before.email}, changed ${formatDay(email_before.at)}`]] as [string, string][]) : []),
          ['Call', phone && <a key="call" href={`tel:${phone}`}>{formatPhone(phone)}</a>],
          ...(phone_before ? ([['Number before', `${phone_before.phone ? formatPhone(phone_before.phone) : 'None'}, changed ${formatDay(phone_before.at)}`]] as [string, string][]) : []),
          ['Last sign-in', account.last_sign_in && formatTime(account.last_sign_in)],
          ['Next day', account.next_day ? dayAt(account.next_day, zone) : 'None booked'],
        ]}
      />
      {children}
    </Card>
  );
}

/** Things someone else would not know. They answer, and we compare. */
export function AskCard({ account }: { account: Account }) {
  const { side, bench, last_day, zone } = account;
  const school = side === 'school';
  const rows: [string, string][] = [
    ...(bench.length > 0 ? ([[school ? 'Who is on your bench?' : 'Which bench are you on?', bench.join(', ')]] as [string, string][]) : []),
    ...(last_day ? ([[school ? 'Who worked last?' : 'Where did you work last?', dayAt(last_day, zone)]] as [string, string][]) : []),
    ['When did you join?', new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: zone }).format(new Date(account.joined_at))],
  ];
  return (
    <Card>
      <h2>Ask on the call</h2>
      <p className="muted">Let them answer first. Never help, and never read these out.</p>
      <Facts rows={rows} />
    </Card>
  );
}
