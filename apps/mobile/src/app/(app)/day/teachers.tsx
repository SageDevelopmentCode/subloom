import { router } from 'expo-router';

import { ProfileRow, RowGroup } from '@/components/profile/row';
import { EmptyResult } from '@/components/sub-result';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useTeachers } from '@/lib/days';
import { explainBriefly } from '@/lib/errors';
import { timeWords } from '@/lib/shifts';

/** Everyone who can be out, with their room and hours. */
export default function Teachers() {
  const { teachers, error, refresh } = useTeachers();
  return (
    <Screen
      gap={14}
      header={<PlainHeader title="My teachers" back="/days" />}
      footer={teachers ? <Button kind={teachers.length ? 'secondary' : 'primary'} label="Add a teacher" onPress={() => router.push('/day/teacher')} /> : undefined}>
      {teachers && teachers.length > 0 && (
        <RowGroup>
          {teachers.map(({ id, name, room, starts, ends, plan }, i) => (
            <ProfileRow
              key={id}
              first={i === 0}
              name={`teacher:${id}`}
              icon="person"
              tint={i}
              label={name}
              note={[room, `${timeWords(starts, true)} to ${timeWords(ends, true)}`, plan ? 'plan ready' : 'no plan yet'].filter(Boolean).join(' · ')}
              hint="Opens it so you can change it"
              onPress={() => router.push({ pathname: '/day/teacher', params: { id } })}
            />
          ))}
        </RowGroup>
      )}
      {teachers?.length === 0 && <Text type="lead">Add a teacher once. After that, a sick day is a few taps.</Text>}
      {!teachers && !error && <EmptyResult opacity={1} />}
      {!teachers && !!error && (
        <>
          <Problem>{explainBriefly(error)}</Problem>
          {/* eslint-disable-next-line no-restricted-syntax -- it is reported there, and the problem above stays. */}
          <Button kind="secondary" label="Try again" onPress={() => void refresh().catch(() => {})} />
        </>
      )}
    </Screen>
  );
}
