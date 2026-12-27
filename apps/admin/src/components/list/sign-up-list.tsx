import Form from 'next/form';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { ButtonLink, SubmitButton } from '@/components/ui/button';
import { Badge } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { LinkSpinner } from '@/components/ui/spinner';
import { count, STATUSES, statusOf, type Status } from '@/lib/format';
import { PAGE_SIZE } from '@/lib/list';

import styles from './list.module.css';

export type ListQuery = { status: Status; search: string; page: number };
type Params = Record<string, string | string[] | undefined>;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';

/** What the address asks for, with anything odd put right. */
export function readQuery(params: Params): ListQuery {
  return {
    status: statusOf(one(params.status)).value,
    search: one(params.q).slice(0, 80),
    page: Math.max(1, Math.floor(Number(one(params.page))) || 1),
  };
}

type SignUpListProps = {
  title: string;
  path: '/schools' | '/subs';
  thing: string;
  searchHint: string;
  /** What to try when a search finds nothing. */
  searchHelp: string;
  query: ListQuery;
  counts: Record<Status, number>;
  total: number;
  /** The names of the columns before the status. The first one links to the sign-up. */
  columns: string[];
  rows: { id: string; status: string; cells: ReactNode[] }[];
};

/** Everyone who signed up, by status, with a search. */
export function SignUpList({ title, path, thing, searchHint, searchHelp, query, counts, total, columns, rows }: SignUpListProps) {
  const { search, page } = query;
  const status = statusOf(query.status);
  const pageLink = (to: number) => `${path}?${new URLSearchParams({ ...(search ? { q: search } : { status: status.value }), page: String(to) })}`;

  return (
    <>
      <header className={styles.head}>
        <h1>{title}</h1>
        <Form action={path} role="search" className={styles.search}>
          <Icon name="search" />
          <input type="search" name="q" defaultValue={search} placeholder={searchHint} aria-label={`Search ${title.toLowerCase()}`} />
          <SubmitButton busyLabel="Searching">Search</SubmitButton>
        </Form>
      </header>

      <nav aria-label="Status" className={styles.tabs}>
        {STATUSES.map(({ value, label }) => (
          <Link key={value} href={`${path}?status=${value}`} aria-current={!search && value === status.value ? 'page' : undefined}>
            {label}{' '}
            <span>
              <LinkSpinner size={14}>{counts[value]}</LinkSpinner>
            </span>
          </Link>
        ))}
      </nav>

      {search && (
        <p className={styles.found}>
          {count(total, thing)} found for “{search}”. <Link href={path}>Clear search</Link>
        </p>
      )}

      {rows.length === 0 ? (
        <p className={styles.empty}>{search ? searchHelp : status.empty}</p>
      ) : (
        <div className={styles.frame}>
          <table className={styles.table}>
            <thead>
              <tr>
                {[...columns, 'Status'].map((column) => (
                  <th key={column} scope="col">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ id, status: value, cells: [name, ...cells] }) => {
                const { label, tone } = statusOf(value);
                return (
                  <tr key={id}>
                    <td>
                      <Link href={`${path}/${id}`}>
                        {name} <LinkSpinner size={16} />
                      </Link>
                    </td>
                    {cells.map((cell, index) => (
                      <td key={columns[index + 1]} className={columns[index + 1] === 'Last change' ? styles.date : undefined}>
                        {cell}
                      </td>
                    ))}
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
