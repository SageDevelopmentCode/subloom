import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';

import { EmptyResult } from '@/components/sub-result';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { PickerSheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { Colors, Fonts } from '@/constants/theme';
import { useDays, useTeachers } from '@/lib/days';
import { savePlan } from '@/lib/days-api';
import { haptics } from '@/lib/haptics';
import { nextStepTime, TIMES, timeWords, type Teacher } from '@/lib/shifts';
import { soft } from '@/lib/soft';
import { useAction } from '@/lib/use-action';
import { useLeaveGuard } from '@/lib/use-leave-guard';

/** What a sub needs to teach this room. Written once, used each time. */
export default function EditPlan() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { teachers } = useTeachers();
  const teacher = teachers?.find((one) => one.id === id);
  if (teacher) return <Form key={id} teacher={teacher} />;
  return (
    <Screen header={<PlainHeader title={teachers ? 'Not on your list' : 'Opening'} back="/days" />}>
      {!teachers && <EmptyResult opacity={1} />}
    </Screen>
  );
}

type Row = { key: number; at: string; what: string };
const MOST = 30;

function Form({ teacher }: { teacher: Teacher }) {
  const { refreshTeachers } = useDays();
  const { doing, problem, run } = useAction(refreshTeachers);
  const { plan, kids } = teacher;
  const next = useRef(plan?.steps.length || 1);
  const [rows, setRows] = useState<Row[]>(() => (plan?.steps.length ? plan.steps.map((step, key) => ({ key, ...step })) : [{ key: 0, at: teacher.starts, what: '' }]));
  const [words, setWords] = useState({
    arrive: plan?.arrive ?? '',
    places: plan?.places ?? '',
    emergency: plan?.emergency ?? '',
    allergies: kids?.allergies ?? '',
    pickup: kids?.pickup ?? '',
  });
  const [picking, setPicking] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);
  const [done, setDone] = useState(false);
  const [fresh, setFresh] = useState<number | null>(null);
  useLeaveGuard(touched && !done && !doing);

  const write = (field: keyof typeof words) => ({
    value: words[field],
    onChangeText: (text: string) => {
      setTouched(true);
      setWords((all) => ({ ...all, [field]: text }));
    },
  });
  const change = (key: number, part: Partial<Row>) => {
    setTouched(true);
    setRows((all) => all.map((row) => (row.key === key ? { ...row, ...part } : row)));
  };

  function add() {
    const key = next.current++;
    haptics.select();
    setRows((all) => [...all, { key, at: nextStepTime(all, teacher.starts), what: '' }]);
    setFresh(key);
  }

  async function save() {
    const steps = rows.filter(({ what }) => what.trim()).map(({ at, what }) => ({ at, what: what.trim() }));
    const { allergies, pickup, ...rest } = words;
    if (!(await run('save', 'saving a day plan', () => savePlan(teacher.id, { steps, ...rest }, { allergies, pickup })))) return;
    setDone(true);
    haptics.success();
    setTimeout(() => router.back(), 420);
  }

  return (
    <Screen
      gap={14}
      header={<PlainHeader title={`${teacher.room ?? teacher.name} plan`} back="/days" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button label="Save" busyLabel="Saving" busy={doing === 'save'} done={done ? 'Saved' : null} onPress={save} />
        </>
      }>
      <Card style={styles.steps}>
        {rows.map(({ key, at, what }, i) => (
          <Animated.View key={key} layout={LinearTransition.duration(200)} entering={key === fresh ? soft(FadeInDown.duration(180)) : undefined} exiting={FadeOut.duration(120)} style={[styles.step, i > 0 && styles.line]}>
            <Pressable
              onPressIn={haptics.select}
              onPress={() => setPicking(key)}
              accessibilityRole="button"
              accessibilityLabel={`Step ${i + 1} at ${timeWords(at)}`}
              accessibilityHint="Changes the time"
              style={({ pressed }) => [styles.time, pressed && { backgroundColor: Colors.mint }]}>
              <Text type="label" color="leaf" maxFontSizeMultiplier={1.3}>
                {timeWords(at, true)}
              </Text>
            </Pressable>
            <TextInput
              value={what}
              onChangeText={(text) => change(key, { what: text })}
              autoFocus={key === fresh}
              placeholder={i === 0 ? 'Circle time' : 'What happens'}
              placeholderTextColor={Colors.placeholder}
              selectionColor={Colors.leaf}
              accessibilityLabel={`Step ${i + 1}, what happens`}
              maxLength={120}
              maxFontSizeMultiplier={1.6}
              returnKeyType={i === rows.length - 1 && what.trim() && rows.length < MOST ? 'next' : 'done'}
              submitBehavior="blurAndSubmit"
              onSubmitEditing={() => i === rows.length - 1 && what.trim() && rows.length < MOST && add()}
              style={styles.what}
            />
            {rows.length > 1 && (
              <Pressable
                onPress={() => {
                  haptics.select();
                  setTouched(true);
                  setRows((all) => all.filter((row) => row.key !== key));
                }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${what || `step ${i + 1}`}`}
                style={({ pressed }) => [styles.remove, pressed && { opacity: 0.5 }]}>
                <Icon name="close" size={16} strokeWidth={2.6} color={Colors.field} />
              </Pressable>
            )}
          </Animated.View>
        ))}
        {rows.length < MOST && <TextLink icon="plus" label="Add a step" onPress={add} />}
      </Card>
      <TextField name="arrive" label="Where to come in" placeholder="Side lot. Blue door. Ask for Kim." maxLength={200} {...write('arrive')} />
      <TextField name="places" label="Where things are" placeholder="Keys, bathroom, first aid kit" multiline maxLength={500} {...write('places')} />
      <TextField name="emergency" label="In an emergency" placeholder="Exits, and who to call" multiline maxLength={500} {...write('emergency')} />
      <Text type="big" accessibilityRole="header" style={styles.kids}>
        Kids to know
      </Text>
      <Note icon="lock">Only opens for the sub once they are at your door. Never in an email.</Note>
      <TextField name="allergies" label="Allergies" placeholder="Leo: peanuts, pen in the red bag" multiline maxLength={1000} autoCorrect={false} {...write('allergies')} />
      <TextField name="pickup" label="Who picks up" placeholder="Leo: Grandma Rosa" multiline maxLength={2000} autoCorrect={false} {...write('pickup')} />
      <PickerSheet
        open={picking !== null}
        title="What time?"
        options={TIMES}
        selected={rows.find(({ key }) => key === picking)?.at ?? null}
        onPick={(at) => {
          if (picking !== null) change(picking, { at });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  steps: { gap: 0, paddingVertical: 6, paddingHorizontal: 12 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, backgroundColor: Colors.white },
  line: { borderTopWidth: 1, borderTopColor: Colors.lineSoft },
  time: { minWidth: 62, minHeight: 38, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, borderRadius: 13, backgroundColor: Colors.selected },
  what: { flex: 1, minHeight: 48, paddingVertical: 8, fontFamily: Fonts.bold, fontSize: 16, color: Colors.ink },
  remove: { width: 38, height: 44, alignItems: 'center', justifyContent: 'center' },
  kids: { paddingTop: 8, marginBottom: -8 },
});
