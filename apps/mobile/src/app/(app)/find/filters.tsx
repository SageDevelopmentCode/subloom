import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { DayChips } from '@/components/find/day-chips';
import { AgeRange } from '@/components/ui/age-range';
import { Button, TextLink } from '@/components/ui/button';
import { ChoiceChips } from '@/components/ui/choices';
import { Icon } from '@/components/ui/icon';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Gutter } from '@/constants/theme';
import { AGE_MAX, AGE_MIN } from '@/lib/ages';
import { MUSTS, startFilters, subsWords, WITHIN, type Filters } from '@/lib/find';
import { useCount, useFinding } from '@/lib/finding';
import { haptics } from '@/lib/haptics';
import { RATE_MAX, RATE_MIN } from '@/lib/rate';
import { useSession } from '@/lib/session';
import { toggle } from '@/lib/sub-options';
import { same } from '@/lib/use-edit';

const RATE_START = 30;

/** What the school needs. The button always says how many that would find, so nobody ends up at nothing by surprise. */
export default function FilterScreen() {
  const { account } = useSession();
  const { filters, setFilters } = useFinding();
  const [draft, setDraft] = useState<Filters>(filters);
  const { count, failed } = useCount(draft);
  const start = startFilters(account?.school);
  const change = (patch: Partial<Filters>) => setDraft({ ...draft, ...patch });

  function show() {
    setFilters(draft);
    router.back();
  }

  return (
    <Screen
      gap={26}
      // The sheet starts below the clock on iOS already.
      topInset={Platform.OS !== 'ios'}
      header={
        <View style={styles.header}>
          <Text type="screenTitle" style={styles.fill}>
            What do you need?
          </Text>
          <Pressable
            onPressIn={haptics.press}
            onPress={() => router.back()}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Close without changing"
            style={({ pressed }) => [styles.close, pressed && { transform: [{ translateY: 2 }] }]}>
            <Icon name="close" size={20} strokeWidth={2.6} />
          </Pressable>
        </View>
      }
      footer={
        <Button
          label={failed ? 'Show subs' : count === null ? 'Counting' : count === 0 ? 'See what comes close' : `Show ${subsWords(count)}`}
          onPress={show}
        />
      }
      smallPrint={
        count === 0 ? (
          <Text type="note" style={styles.center} accessibilityLiveRegion="polite">
            Nobody fits all of this yet.
          </Text>
        ) : null
      }>
      <Part title="Days" note="Free on any of these">
        <DayChips selected={draft.days} onChange={(days) => change({ days })} />
      </Part>
      <Part title="Ages">
        <AgeRange value={draft.ages ?? { min: AGE_MIN, max: AGE_MAX }} onChange={(ages) => change({ ages })} />
      </Part>
      <Part title="Must have" note="Only what our team has checked">
        <ChoiceChips options={MUSTS} selected={draft.must} onPress={(value) => change({ must: toggle(draft.must, value) })} />
      </Part>
      <Part title="How far away?">
        <ChoiceChips options={WITHIN} selected={`${draft.within}` as '5' | '10' | '20'} onPress={(value) => change({ within: Number(value) })} />
      </Part>
      <Part title="Top hourly rate">
        <TopRate rate={draft.topRate} onChange={(topRate) => change({ topRate })} />
      </Part>
      {!same(draft, start) && <TextLink label="Start over" onPress={() => setDraft(start)} />}
    </Screen>
  );
}

function Part({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <View style={styles.part}>
      <View>
        <Text type="strong" accessibilityRole="header">
          {title}
        </Text>
        {note && <Text type="note">{note}</Text>}
      </View>
      {children}
    </View>
  );
}

const CHOICES = [
  { value: 'any', label: 'Any rate' },
  { value: 'most', label: 'Set a limit' },
] as const;

/** Any rate until they set a limit. Then it moves a dollar at a time. */
function TopRate({ rate, onChange }: { rate: number | null; onChange: (rate: number | null) => void }) {
  const step = (by: number) => {
    const next = Math.min(RATE_MAX, Math.max(RATE_MIN, (rate ?? RATE_START) + by));
    if (next === rate) return;
    haptics.select();
    onChange(next);
  };
  return (
    <View style={styles.rate}>
      <ChoiceChips options={CHOICES} selected={rate === null ? 'any' : 'most'} onPress={(value) => onChange(value === 'any' ? null : (rate ?? RATE_START))} />
      {rate !== null && (
        <View
          style={styles.stepper}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Top hourly rate"
          accessibilityValue={{ text: `${rate} dollars an hour` }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
          <Step icon="minus" off={rate <= RATE_MIN} onPress={() => step(-1)} />
          <Text type="big" style={styles.dollars}>
            ${rate} an hour
          </Text>
          <Step icon="plus" off={rate >= RATE_MAX} onPress={() => step(1)} />
        </View>
      )}
    </View>
  );
}

function Step({ icon, off, onPress }: { icon: 'minus' | 'plus'; off: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} style={({ pressed }) => [styles.step, off && { opacity: 0.4 }, pressed && { backgroundColor: Colors.selected }]}>
      <Icon name={icon} size={22} strokeWidth={3} color={Colors.leaf} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 16, paddingHorizontal: Gutter, paddingBottom: 14 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: Colors.line, borderRadius: 22, backgroundColor: Colors.white },
  part: { gap: 12 },
  rate: { gap: 14 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  step: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Colors.secondaryLine, borderRadius: 26, backgroundColor: Colors.white },
  dollars: { paddingTop: 4, fontVariant: ['tabular-nums'] },
});
