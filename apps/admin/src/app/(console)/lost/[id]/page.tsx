import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AccountCard, AskCard, dayAt } from '@/components/lost/account-card';
import { Facts } from '@/components/review/facts';
import { FileView } from '@/components/review/file-view';
import styles from '@/components/review/review.module.css';
import { Badge, Card, Notice } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { dueWords, formatDay, formatTime } from '@/lib/format';
import { getLostEmail, type LostEmail } from '@/lib/lost';
import { requireAdmin } from '@/lib/require-admin';
import { formatPhone } from '@mobile/lib/validate';

import { Decide } from './decide';
import { FindAccount } from './find-account';

export const metadata: Metadata = { title: 'Lost email' };

const ANSWERS = { yes: 'Email changed', no: 'We said no' };

export default async function LostEmailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const found = await getLostEmail((await params).id);
  if (!found) notFound();

  const { account, photos, earlier, new_email } = found;
  const open = !found.decided_at;
  const due = dueWords({ what: 'Decide', by: found.decide_by });
  const photo = (id: string | undefined) => (id ? { id, isPdf: false } : undefined);

  return (
    <>
      <Link href="/" className={styles.back}>
        <Icon name="back" size={20} /> To do
      </Link>
      <header className={styles.head}>
        <h1>{account?.name ?? 'Someone'} lost their email</h1>
        {open && <Badge tone={due.tone}>{due.label}</Badge>}
        {open && found.unreached_at && <Badge tone="wait">Not reached yet</Badge>}
        {open && account?.next_day && <Badge tone={soon(account.next_day.starts_at) ? 'fix' : 'idle'}>Booked {dayAt(account.next_day, account.zone).split(',').slice(0, 2).join(',')}</Badge>}
      </header>

      <div className={styles.review}>
        <Card className={styles.section}>
          <h2>Is this one person?</h2>
          {photos.id_front || photos.selfie ? (
            <div className={styles.photos}>
              <FileView file={photo(photos.id_front)} label="ID" />
              <FileView file={photo(photos.selfie)} label="Selfie" />
            </div>
          ) : (
            <p className="muted">The photos are deleted.</p>
          )}
        </Card>
      </div>

      <div className={styles.facts} style={{ marginBottom: 18 }}>
        <Card>
          <h2>What they sent</h2>
          <Facts
            rows={[
              ['Old email', found.old_email ?? 'They do not remember it'],
              ...(found.old_phone ? ([['Their phone', formatPhone(found.old_phone)]] as [string, string][]) : []),
              ['New email', new_email],
              ['Sent', `${formatTime(found.sent_at)}${found.signed_in ? ', from a phone that is signed in' : ''}`],
              ...(earlier.length > 0
                ? ([[
                    'Before',
                    earlier.map(({ id, at, answer }, i) => (
                      <span key={id}>
                        {i > 0 && '\n'}
                        <Link href={`/lost/${id}`}>{formatDay(at)}</Link>, {answer ? ANSWERS[answer].toLowerCase() : 'still open'}
                      </span>
                    )),
                  ]] as [string, React.ReactNode][])
                : []),
            ]}
          />
        </Card>
        {account ? (
          <AccountCard account={account}>{open && <FindAccount id={found.id} change />}</AccountCard>
        ) : (
          <Card className={styles.section}>
            <h2>No account with that {found.old_email ? 'email' : 'number alone'}</h2>
            <p className="muted">Maybe they typed it wrong. Look for the name on the ID.</p>
            {open && <FindAccount id={found.id} />}
          </Card>
        )}
      </div>

      {open && account && (
        <div className={styles.review}>
          <AskCard account={account} />
        </div>
      )}

      <div className={styles.review}>
        <Card className={styles.section}>
          <h2>{open ? 'What do you decide?' : 'What we decided'}</h2>
          {open ? (
            <>
              {found.unreached_at && (
                <Notice icon="mail">
                  They know we could not reach them. Write to <a href={`mailto:${new_email}?subject=A%20time%20to%20talk%20about%20your%20Subloom%20account`}>{new_email}</a> with a time for a video call.
                </Notice>
              )}
              <Decide
                // Another account means checking again.
                key={`${account?.id}-${found.unreached_at}`}
                id={found.id}
                account={account && { id: account.id, name: account.name ?? 'the name on the account', phone: account.phone ? formatPhone(account.phone) : null, newPhone: !!account.phone_before, onTeam: account.on_team }}
                unreached={!!found.unreached_at}
              />
            </>
          ) : (
            <Result found={found} />
          )}
        </Card>
      </div>
    </>
  );
}

const soon = (starts: string) => Date.parse(starts) < Date.now() + 2 * 24 * 60 * 60 * 1000;

function Result({ found: { answer, how, decided_at, change } }: { found: LostEmail }) {
  if (answer === 'no') {
    return (
      <p>
        We could not confirm it was them. Nothing changed. <span className="muted">{formatTime(decided_at!)}</span>
      </p>
    );
  }
  return (
    <>
      <p>
        {change?.settled_as || change?.not_me_at ? 'We said yes, and the old email said it was not them.' : change?.changed_at ? 'It is them. They sign in with the new email.' : `It is them. The email changes ${formatTime(change!.change_at)}.`}{' '}
        <span className="muted">
          {formatTime(decided_at!)}, {how === 'video' ? 'after a video call' : 'after a phone call'}
        </span>
      </p>
      {change?.not_me_at && (
        <p>
          <Link href={`/not-me/${change.id}`}>See what the old email said</Link>
        </p>
      )}
    </>
  );
}
