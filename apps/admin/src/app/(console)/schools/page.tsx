import type { Metadata } from 'next';

import { readQuery, SignUpList } from '@/components/list/sign-up-list';
import { formatDay } from '@/lib/format';
import { requireAdmin } from '@/lib/require-admin';
import { countSchools, listSchools } from '@/lib/schools';

export const metadata: Metadata = { title: 'Schools' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function SchoolsPage({ searchParams }: Props) {
  await requireAdmin();
  const query = readQuery(await searchParams);
  const [counts, { schools, total }] = await Promise.all([countSchools(), listSchools(query)]);

  return (
    <SignUpList
      title="Schools"
      path="/schools"
      thing="school"
      searchHint="School, city or ZIP"
      searchHelp="Try part of the name, the city or the ZIP code."
      query={query}
      counts={counts}
      total={total}
      columns={['School', 'Owner', 'Place', 'Last change']}
      rows={schools.map((school) => ({
        id: school.id,
        status: school.status,
        cells: [
          school.name ?? 'No name yet',
          school.owner?.full_name ?? 'No name yet',
          [school.city, school.state].filter(Boolean).join(', ') || 'Not yet',
          formatDay(school.updated_at),
        ],
      }))}
    />
  );
}
