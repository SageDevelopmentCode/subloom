import type { Metadata } from 'next';

import { readQuery, SignUpList } from '@/components/list/sign-up-list';
import { formatDay } from '@/lib/format';
import { requireAdmin } from '@/lib/require-admin';
import { countSubs, listSubs } from '@/lib/subs';

export const metadata: Metadata = { title: 'Subs' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function SubsPage({ searchParams }: Props) {
  await requireAdmin();
  const query = readQuery(await searchParams);
  const [counts, { subs, total }] = await Promise.all([countSubs(), listSubs(query)]);

  return (
    <SignUpList
      title="Subs"
      path="/subs"
      thing="sub"
      searchHint="Name or ZIP"
      searchHelp="Try part of the name, or the ZIP code."
      query={query}
      counts={counts}
      total={total}
      columns={['Sub', 'ZIP code', 'Rate', 'Last change']}
      rows={subs.map((sub) => ({
        id: sub.id,
        status: sub.status,
        cells: [
          sub.person?.full_name ?? 'No name yet',
          [sub.zip, sub.state].filter(Boolean).join(' ') || 'Not yet',
          sub.hourly_rate ? `$${sub.hourly_rate} an hour` : 'Not yet',
          formatDay(sub.updated_at),
        ],
      }))}
    />
  );
}
