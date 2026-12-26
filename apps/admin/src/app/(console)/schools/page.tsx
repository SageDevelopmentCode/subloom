import type { Metadata } from 'next';
import Form from 'next/form';
import Link from 'next/link';

import { ButtonLink, SubmitButton } from '@/components/ui/button';
import { Badge } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { LinkSpinner } from '@/components/ui/spinner';
import { count, formatDay, STATUSES, statusOf } from '@/lib/format';
import { requireAdmin } from '@/lib/require-admin';
import { countByStatus, listSchools, PAGE_SIZE } from '@/lib/schools';

import styles from './schools.module.css';

export const metadata: Metadata = { title: 'Schools' };

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';

export default async function SchoolsPage({ searchParams }: { searchParams: Search }) {
  await requireAdmin();
  const params = await searchParams;
  const status = statusOf(one(params.status));
  const search = one(params.q).slice(0, 80);
  const page = Math.max(1, Math.floor(Number(one(params.page))) || 1);

  const [counts, { schools, total }] = await Promise.all([countByStatus(), listSchools({ status: status.value, search, page })]);
  const pageLink = (to: number) => `/schools?${new URLSearchParams({ ...(search ? { q: search } : { status: status.value }), page: String(to) })}`;

  return (
    <>
      <header className={styles.head}>
        <h1>Schools</h1>
        <Form action="/schools" role="search" className={styles.search}>
          <Icon name="search" />
          <input type="search" name="q" defaultValue={search} placeholder="School, city or ZIP" aria-label="Search schools" />
          <SubmitButton busyLabel="Searching">Search</SubmitButton>
        </Form>
      </header>

      <nav aria-label="Status" className={styles.tabs}>
        {STATUSES.map(({ value, label }) => (
          <Link key={value} href={`/schools?status=${value}`} aria-current={!search && value === status.value ? 'page' : undefined}>
            {label}{' '}
            <span>
              <LinkSpinner size={14}>{counts[value]}</LinkSpinner>
            </span>
          </Link>
        ))}
      </nav>

      {search && (
        <p className={styles.found}>
          {count(total, 'school')} found for “{search}”. <Link href="/schools">Clear search</Link>
        </p>
      )}

      {schools.length === 0 ? (
        <p className={styles.empty}>{search ? 'Try part of the name, the city or the ZIP code.' : status.empty}</p>
      ) : (
        <div className={styles.frame}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">School</th>
                <th scope="col">Owner</th>
                <th scope="col">Place</th>
                <th scope="col">Last change</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {schools.map((school) => {
                const { label, tone } = statusOf(school.status);
                return (
                  <tr key={school.id}>
                    <td>
                      <Link href={`/schools/${school.id}`}>
                        {school.name ?? 'No name yet'} <LinkSpinner size={16} />
                      </Link>
                    </td>
                    <td>{school.owner?.full_name ?? 'No name yet'}</td>
                    <td>{[school.city, school.state].filter(Boolean).join(', ') || 'Not yet'}</td>
                    <td className={styles.date}>{formatDay(school.updated_at)}</td>
                    <td>
                      <Badge tone={tone}>{label}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {total > PAGE_SIZE && (
        <nav aria-label="Pages" className={styles.pages}>
          {page > 1 && <ButtonLink href={pageLink(page - 1)}>Back</ButtonLink>}
          <span className="muted">
            Page {page} of {Math.ceil(total / PAGE_SIZE)}
          </span>
          {page * PAGE_SIZE < total && <ButtonLink href={pageLink(page + 1)}>Next</ButtonLink>}
        </nav>
      )}
    </>
  );
}
