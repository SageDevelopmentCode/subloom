import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AccountCard, AskCard } from '@/components/lost/account-card';
import { Facts } from '@/components/review/facts';
import styles from '@/components/review/review.module.css';
import { Badge, Card, Notice } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { formatTime, howLong } from '@/lib/format';
import { getNotMe, type NotMe } from '@/lib/lost';
import { requireAdmin } from '@/lib/require-admin';

import { Settle } from './settle';

export const metadata: Metadata = { title: 'This was not me' };

/** Someone at the old email pressed "This was not me". */
export default async function NotMePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const found = await getNotMe((await params).id);
  if (!found) notFound();

  const { account, changed_at, not_me_at } = found;
  const open = !!not_me_at && !found.settled_at && !found.back_at;
  const name = account.name ?? 'Someone';
  return (
    <>
      <Link href="/" className={styles.back}>
        <Icon name="back" size={20} /> To do
      </Link>
      <header className={styles.head}>
        <h1>{name}: “This was not me”</h1>
        {open && <Badge tone="fix">Waiting {howLong(not_me_at)}</Badge>}
        {open && changed_at && <Badge tone="fix">Account closed</Badge>}
      </header>

      {open && (
        <div className={styles.review}>
          <Notice icon="alert">
            {changed_at ? 'Nobody can sign in until you decide. Booked days stay booked.' : 'The change is stopped. Nothing moves until you decide.'} Call {account.phone_before?.phone ? 'the number before, since the new one may not be theirs' : 'the number on the account'}.
          </Notice>
        </div>
      )}

      <div className={styles.facts} style={{ marginBottom: 18 }}>
        <Card>
          <h2>The change</h2>
          <Facts
            rows={[
              ['Old email', found.old_email],
              ['New email', found.new_email],
              ['Asked', `${formatTime(found.made_at)}, ${found.lost_id ? 'with an ID' : 'in the settings of the app'}`],
              ['Changed', changed_at ? formatTime(changed_at) : 'Not changed'],
              ...(not_me_at ? ([['They said no', formatTime(not_me_at)]] as [string, string][]) : []),
              ...(found.lost_id ? ([['Request', <Link key="request" href={`/lost/${found.lost_id}`}>See the ID and our checks</Link>]] as [string, React.ReactNode][]) : []),
            ]}
          />
        </Card>
        <AccountCard account={account} />
      </div>

      {open && (
        <div className={styles.review}>
          <AskCard account={account} />
        </div>
      )}

      <div className={styles.review}>
        <Card className={styles.section}>
          <h2>{open ? 'What do you decide?' : 'What we decided'}</h2>
          {open ? <Settle id={found.id} old={found.old_email} next={found.new_email} changed={!!changed_at} /> : <p>{ended(found)}</p>}
        </Card>
      </div>
    </>
  );
}

function ended({ settled_as, settled_at, back_at }: NotMe): string {
  if (settled_as === 'stopped') return `We stopped the change. ${formatTime(settled_at!)}`;
  if (settled_as === 'back') return `The old email is back. ${formatTime(settled_at!)}`;
  if (back_at) return 'The old email is being put back. This takes a minute at most.';
  return 'It was them after all. The new email stays.';
}
