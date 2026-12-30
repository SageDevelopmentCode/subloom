import type { Metadata } from 'next';
import Form from 'next/form';
import Link from 'next/link';

import list from '@/components/list/list.module.css';
import { ButtonLink, SubmitButton } from '@/components/ui/button';
import { Badge } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { LinkSpinner } from '@/components/ui/spinner';
import { listActivity } from '@/lib/activity';
import { activityLink, byDay, clockWords, howItWent, iconOf, readActivityQuery, SHOWS, SIDES, type ActivityLine, type Side } from '@/lib/activity-text';
import { count } from '@/lib/format';
import { PAGE_SIZE } from '@/lib/list';
import { requireAdmin } from '@/lib/require-admin';

import styles from './activity.module.css';
import { KeepFresh } from './keep-fresh';

export const metadata: Metadata = { title: 'Activity' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ActivityPage({ searchParams }: Props) {
  await requireAdmin();
  const query = readActivityQuery(await searchParams);
  const { total, lines, about } = await listActivity(query);
  const { show, side, search, page } = query;
  const narrowed = !!search || !!query.about || !!side;

  return (
    <>
      <header className={list.head}>
        <h1>Activity</h1>
        <Form action="/activity" role="search" className={list.search} key={search}>
          <Icon name="search" />
          <input type="search" name="q" defaultValue={search} placeholder="School or sub" aria-label="Search activity by name" />
          {show !== 'all' && <input type="hidden" name="show" value={show} />}
          {side && <input type="hidden" name="side" value={side} />}
          <SubmitButton busyLabel="Searching">Search</SubmitButton>
        </Form>
      </header>

      <div className={styles.filters}>
        <nav aria-label="What to show" className={list.tabs}>
          {SHOWS.map(({ value, label }) => (
            <Link key={value} href={activityLink(query, { show: value })} aria-current={value === show ? 'page' : undefined}>
              {label} <LinkSpinner size={14} />
            </Link>
          ))}
        </nav>
        {!query.about && (
          <nav aria-label="Who to show" className={list.tabs}>
            {SIDES.map(({ value, label }) => (
              <Link key={label} href={activityLink(query, { side: value })} aria-current={value === side ? 'page' : undefined}>
                {label} <LinkSpinner size={14} />
              </Link>
            ))}
          </nav>
        )}
      </div>

      {query.about && (
        <p className={list.found}>
          Only {about ?? 'one that is gone'}. <Link href={activityLink(query, { about: null })}>Show everyone</Link>
        </p>
      )}
      {search && (
        <p className={list.found}>
          {count(total, 'line')} found for “{search}”. <Link href={activityLink(query, { search: '' })}>Clear search</Link>
        </p>
      )}

      {lines.length === 0 ? (
        <p className={list.empty}>{narrowed || page > 1 ? 'Nothing here.' : SHOWS.find(({ value }) => value === show)!.empty}</p>
      ) : (
        byDay(lines).map((day) => (
          <section key={day.title} className={styles.day}>
            <h2>{day.title}</h2>
            <ol className={styles.lines}>
              {day.lines.map((line) => (
                <Line key={line.id} line={line} />
              ))}
            </ol>
          </section>
        ))
      )}

      {total > PAGE_SIZE && (
        <nav aria-label="Pages" className={list.pages}>
          {page > 1 && <ButtonLink href={activityLink(query, { page: page - 1 })}>Newer</ButtonLink>}
          <span className="muted">
            Page {page} of {Math.ceil(total / PAGE_SIZE)}
          </span>
          {page * PAGE_SIZE < total && <ButtonLink href={activityLink(query, { page: page + 1 })}>Older</ButtonLink>}
        </nav>
      )}
      <p className={`muted ${styles.note}`}>Kept for 90 days. Times are Central. Sent does not mean seen.</p>
      {page === 1 && <KeepFresh />}
    </>
  );
}

const GOT = { sent: 'got', waiting: 'will get', failed: 'did not get' };

function Line({ line }: { line: ActivityLine }) {
  const went = howItWent(line);
  const got = line.what === 'got';
  const [before, after] = line.words.split('{other}');
  return (
    <li className={styles.line}>
      <span className={[styles.icon, line.state === 'failed' ? styles.bad : got && styles.got].filter(Boolean).join(' ')}>
        <Icon name={iconOf(line)} size={19} />
      </span>
      <p className={styles.words}>
        {line.name && <Name name={line.name} side={line.side} id={line.page_id} />}
        {line.name && (got ? <span className="muted"> {GOT[line.state ?? 'sent']} </span> : ' ')}
        {got && '“'}
        {before}
        {after !== undefined && line.other && <Name name={line.other.name} side={line.other.side} id={line.other.page_id} />}
        {after}
        {got && '”'}
        {after === undefined && line.other && (
          <span className={styles.about}>
            <span className="muted"> · </span>
            <Name name={line.other.name} side={line.other.side} id={line.other.page_id} />
          </span>
        )}
      </p>
      {went && <Badge tone={went.tone}>{went.label}</Badge>}
      <span className={`muted ${styles.time}`}>
        {line.side && (line.side === 'school' ? 'School · ' : 'Sub · ')}
        <time dateTime={line.at}>{clockWords(line.at)}</time>
      </span>
    </li>
  );
}

/** Opens their page. */
function Name({ name, side, id }: { name: string; side: Side | null; id: string | null }) {
  if (!side || !id) return <strong>{name}</strong>;
  return (
    <Link href={`/${side}s/${id}`} prefetch={false}>
      {name}
    </Link>
  );
}
