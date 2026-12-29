import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';

import { waterReaches } from '@/components/profile/week-water';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import type { Sub } from '@/lib/account';
import { agesWords, EXPERIENCE, inLine, labelsOf, publicName, TRAINING } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';
import { DAYS, weekWords, type Day, type Week } from '@/lib/week';

type SubCardProps = {
  name: string | null;
  sub: Sub;
  /** The free days get their checks one after another, once. */
  reveal?: boolean;
};

/** How a school will see a sub: first name, rate, the week they are free, and what they can do. */
export function SubCard({ name, sub, reveal = false }: SubCardProps) {
  const largeText = useLargeText();
  const shown = publicName(name);
  const week: Week = { mornings: sub.free_mornings as Day[], afternoons: sub.free_afternoons as Day[] };
  const experience = labelsOf(EXPERIENCE, sub.experience).map((label) => (label === 'Other' ? 'Other work with kids' : label));
  // "None yet" is nothing to show a school.
  const training = labelsOf(TRAINING, sub.training.filter((one) => one !== 'none'));
  const ages = agesWords(sub.age_groups);

  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <View style={styles.face}>
          <Text type="big" style={styles.initial} maxFontSizeMultiplier={1.1}>
            {shown.charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.fill}>
          <Text type="strong">{shown}</Text>
          <Text type="note">${sub.hourly_rate} an hour</Text>
        </View>
      </View>
      {!largeText && <FreeWeek week={week} reveal={reveal} />}
      <View style={styles.facts}>
        {largeText && <Fact icon="calendar">{weekWords(week)}</Fact>}
        {experience.length > 0 && <Fact icon="book">{inLine(experience)}</Fact>}
        {ages && <Fact icon="smile">{ages}</Fact>}
        {sub.miles && <Fact icon="far">{`Up to ${sub.miles} miles away`}</Fact>}
        {training.length > 0 && <Fact icon="heart">{inLine(training)}</Fact>}
      </View>
    </Card>
  );
}

const HALVES = [
  { half: 'mornings', label: 'Mornings' },
  { half: 'afternoons', label: 'Afternoons' },
] as const;

type FreeWeekProps = {
  week: Week;
  reveal: boolean;
  plain?: boolean;
  /** Goes up each time the watering can passes. The checks dip and stand up again as it does. */
  watered?: number;
};

/** The same rows and checks as the grid they filled in, only smaller and not for tapping. */
export function FreeWeek({ week, reveal, plain, watered = 0 }: FreeWeekProps) {
  return (
    <View style={[styles.week, plain && styles.plainWeek]} accessible accessibilityLabel={weekWords(week) ?? undefined}>
      <View style={styles.row}>
        <View style={styles.rowName} />
        {DAYS.map(({ value, short }) => (
          <Text key={value} type="smallHeavy" style={styles.day} maxFontSizeMultiplier={1.2}>
            {short}
          </Text>
        ))}
      </View>
      {HALVES.map(({ half, label }, row) => (
        <View key={half} style={styles.row}>
          <Text type="small" style={styles.rowName} maxFontSizeMultiplier={1.2}>
            {label}
          </Text>
          {DAYS.map(({ value }, i) => (
            <View key={value} style={styles.slot}>
              {week[half].includes(value) ? (
                <Free delay={reveal ? 350 + i * 110 + row * 60 : null} watered={watered} after={waterReaches(i) + row * 70} />
              ) : (
                <View style={styles.dash} />
              )}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function Free({ delay, watered, after }: { delay: number | null; watered: number; /** When the water reaches it. */ after: number }) {
  const still = useReducedMotion();
  const grown = useSharedValue(delay === null || still ? 1 : 0);
  useEffect(() => {
    if (delay !== null) grown.set(withDelay(delay, withTiming(1, { duration: 380, easing: Easing.out(Easing.back(1.8)) })));
  }, [grown, delay]);
  useEffect(() => {
    if (watered === 0 || still) return;
    grown.set(withDelay(after, withSequence(withTiming(0.55, { duration: 110 }), withTiming(1, { duration: 420, easing: Easing.out(Easing.back(2.6)) }))));
  }, [grown, watered, after, still]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: grown.get() }] }));
  return (
    <Animated.View style={[styles.free, style]}>
      <Icon name="check" size={16} strokeWidth={3.4} color={Colors.white} />
    </Animated.View>
  );
}

function Fact({ icon, children }: { icon: IconName; children: string | null }) {
  return (
    <View style={styles.fact}>
      <Icon name={icon} size={20} color={Colors.leaf} />
      <Text type="bodyBold" style={styles.fill}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { gap: 14 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  face: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 26, backgroundColor: Colors.sun },
  // Baloo sits high in its line, so this brings the letter to the middle.
  initial: { paddingTop: 5 },
  week: { gap: 7, paddingVertical: 12, borderTopWidth: 1.5, borderBottomWidth: 1.5, borderColor: Colors.lineSoft },
  // Inside something that already has edges.
  plainWeek: { paddingVertical: 0, borderTopWidth: 0, borderBottomWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowName: { width: 84 },
  day: { flex: 1, textAlign: 'center' },
  slot: { flex: 1, height: 28, alignItems: 'center', justifyContent: 'center' },
  free: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: Colors.leaf },
  dash: { width: 10, height: 3, borderRadius: 2, backgroundColor: Colors.secondaryLine },
  facts: { gap: 9 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 11 },
});
