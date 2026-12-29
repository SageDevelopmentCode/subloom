import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ConfirmSheet } from '@/components/day/confirm-sheet';
import { ProfileRow, RowGroup } from '@/components/profile/row';
import { EmptyResult } from '@/components/sub-result';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { SelectField } from '@/components/ui/select-field';
import { PickerSheet } from '@/components/ui/sheet';
import { TextField } from '@/components/ui/text-field';
import { useDays, useTeachers } from '@/lib/days';
import { removeTeacher, saveTeacher } from '@/lib/days-api';
import { haptics } from '@/lib/haptics';
import { newId } from '@/lib/new-id';
import { TIMES, timeWords, type Teacher } from '@/lib/shifts';
import { useAction } from '@/lib/use-action';
import { useLargeText } from '@/lib/use-large-text';
import { useLeaveGuard } from '@/lib/use-leave-guard';

/** A new teacher, or one to change. */
export default function EditTeacher() {
  const { id, from } = useLocalSearchParams<{ id?: string; from?: string }>();
  const { teachers } = useTeachers();
  const teacher = teachers?.find((one) => one.id === id);
  if (id && !teacher) {
    return (
      <Screen header={<PlainHeader title={teachers ? 'Not on your list' : 'Opening'} back="/day/teachers" />}>
        {!teachers && <EmptyResult opacity={1} />}
      </Screen>
    );
  }
  // The usual hours are most often the same as those of the teacher before.
  const like = teachers?.at(-1);
  return <Form key={id ?? 'new'} teacher={teacher} like={like} fromOut={from === 'out'} />;
}

type FormProps = { teacher?: Teacher; like?: Teacher; fromOut: boolean };

function Form({ teacher, like, fromOut }: FormProps) {
  const { refreshTeachers } = useDays();
  const { doing, problem, run } = useAction(refreshTeachers);
  const [id] = useState(() => teacher?.id ?? newId());
  const [name, setName] = useState(teacher?.name ?? '');
  const [room, setRoom] = useState(teacher?.room ?? '');
  const [starts, setStarts] = useState(teacher?.starts ?? like?.starts ?? '08:00');
  const [ends, setEnds] = useState(teacher?.ends ?? like?.ends ?? '15:00');
  const [picking, setPicking] = useState<'starts' | 'ends' | null>(null);
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState(false);
  const [removing, setRemoving] = useState(false);
  const screen = useRef<ScreenHandle>(null);
  const stacked = useLargeText();

  const changed = name.trim() !== (teacher?.name ?? '') || room.trim() !== (teacher?.room ?? '') || (!!teacher && (starts !== teacher.starts || ends !== teacher.ends));
  useLeaveGuard(changed && !done && !doing);
  const nameError = tried && !name.trim() ? 'Enter their name.' : null;
  const order = Number(ends.replace(':', '')) - Number(starts.replace(':', '')) >= 100;
  const timeError = tried && !order ? 'The end has to be at least an hour after the start.' : null;

  async function save() {
    setTried(true);
    if (!name.trim()) return screen.current?.reveal('name', 'Enter their name.');
    if (!order) return screen.current?.reveal('ends', 'The end has to be at least an hour after the start.');
    if (!(await run('save', 'saving a teacher', () => saveTeacher({ id, name: name.trim(), room: room.trim() || null, starts, ends })))) return;
    setDone(true);
    haptics.success();
    setTimeout(() => (fromOut ? router.dismissTo({ pathname: '/day/out', params: { teacher: id } }) : router.back()), 420);
  }

  async function remove() {
    if (!(await run('remove', 'removing a teacher', () => removeTeacher(id)))) return;
    setRemoving(false);
    setDone(true);
    setTimeout(() => router.back(), 260);
  }

  return (
    <Screen
      ref={screen}
      gap={16}
      header={<PlainHeader title={teacher ? teacher.name : 'Add a teacher'} back="/day/teachers" />}
      footer={
        <>
          {problem && !removing && <Problem>{problem}</Problem>}
          <Button label="Save" busyLabel="Saving" busy={doing === 'save'} done={done ? 'Saved' : null} onPress={save} />
        </>
      }>
      <TextField name="name" label="Name" placeholder="Ms. Rivera" value={name} onChangeText={setName} error={nameError} maxLength={60} autoCapitalize="words" autoFocus={!teacher} returnKeyType="next" />
      <TextField name="room" label="Room (optional)" placeholder="Maple Room" value={room} onChangeText={setRoom} maxLength={60} autoCapitalize="words" />
      <View style={[styles.times, stacked && styles.stacked]}>
        <View style={!stacked && styles.half}>
          <SelectField name="starts" label="Starts" value={timeWords(starts)} placeholder="Pick" onPress={() => setPicking('starts')} />
        </View>
        <View style={!stacked && styles.half}>
          <SelectField name="ends" label="Ends" value={timeWords(ends)} placeholder="Pick" error={timeError} onPress={() => setPicking('ends')} />
        </View>
      </View>
      {teacher && (
        <RowGroup>
          <ProfileRow
            first
            name="plan"
            icon="listing"
            tint={teacher.plan ? 4 : 0}
            label="Day plan"
            note={teacher.plan ? 'Ready' : 'Not written yet'}
            hint="Opens it so you can change it"
            onPress={() => router.push({ pathname: '/day/plan/[id]', params: { id: teacher.id } })}
          />
        </RowGroup>
      )}
      {teacher && <Button kind="secondary" danger label="Remove" disabled={!!doing} onPress={() => setRemoving(true)} />}
      <PickerSheet
        open={!!picking}
        title={picking === 'ends' ? 'When does the day end?' : 'When does the day start?'}
        options={TIMES}
        selected={picking === 'ends' ? ends : starts}
        onPick={(time) => {
          if (picking === 'ends') setEnds(time);
          else setStarts(time);
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
      />
      <ConfirmSheet
        open={removing}
        title={`Remove ${teacher?.name}?`}
        line="Their day plan goes too. Days that are over stay in your list."
        yes="Remove"
        no="Keep"
        busy={doing === 'remove'}
        problem={problem}
        onYes={remove}
        onClose={() => setRemoving(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  times: { flexDirection: 'row', gap: 12 },
  stacked: { flexDirection: 'column' },
  half: { flex: 1 },
});
