import { router } from 'expo-router';

import { ProfileRow, RowGroup } from '@/components/profile/row';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useMatches } from '@/lib/matches';
import { isLate, reportLine } from '@/lib/safety';
import { useDaysNow } from '@/lib/days';

/** Everything they told our team, and where it stands. */
export default function MyReports() {
  const { reports } = useMatches();
  const now = useDaysNow(30_000);
  return (
    <Screen gap={14} header={<PlainHeader title="My reports" back="/settings" />}>
      {reports.length === 0 ? (
        <Text type="lead">Nothing here. You can tell us about a worry from any day or chat.</Text>
      ) : (
        <>
          <Text type="lead">Only you and our team see these.</Text>
          <RowGroup>
            {reports.map((one, i) => (
              <ProfileRow
                key={one.id}
                first={i === 0}
                name={`report:${one.id}`}
                icon={one.told_at ? 'check' : 'shield'}
                tint={one.told_at ? 4 : isLate(one, now) ? 0 : 2}
                label={`About ${one.name}`}
                note={reportLine(one, now)}
                onPress={() => router.push({ pathname: '/reported/[id]', params: { id: one.id } })}
              />
            ))}
          </RowGroup>
        </>
      )}
    </Screen>
  );
}
