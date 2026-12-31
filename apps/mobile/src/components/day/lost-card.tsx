import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { lostWords } from '@/lib/safety';
import { useDays } from '@/lib/days';
import type { SchoolDay } from '@/lib/shifts';
import { soft } from '@/lib/soft';

/** A day that lost its sub: our team paused them, or their check does not reach it. It says what we can, and what happens now is under it. */
export function LostCard({ day }: { day: SchoolDay }) {
  const { lost } = day;
  const { schoolDays } = useDays();
  if (!lost || lost.back) return null;
  const rest = schoolDays?.find(({ id }) => id === day.rest) ?? null;
  const { title, line } = lostWords(lost, rest);
  const stop = lost.how === 'stop';
  // Only the school knows this one, and can fix it.
  const check = lost.how === 'check';
  return (
    <Animated.View entering={soft(FadeInDown.duration(240))}>
      <Card style={styles.card}>
        <View accessible accessibilityLiveRegion="polite" style={styles.words}>
          <Text type="big">{title}</Text>
          <Text type="lead">{line}</Text>
          {!check && <Text type="note">{"We can't share why. It is private for everyone."}</Text>}
        </View>
        {stop && rest && <Button label={rest.status === 'asking' ? 'See who we are asking' : 'See the rest of the day'} onPress={() => router.push({ pathname: '/day/[id]', params: { id: rest.id } })} />}
        {check && lost.match_id && <TextLink icon="shield" label="Add the new check" onPress={() => router.push({ pathname: '/bench/[id]/check', params: { id: lost.match_id! } })} />}
        {!check && lost.match_id && <TextLink icon="chat" label="Tell us something" onPress={() => router.push({ pathname: '/chat/[id]/report', params: { id: lost.match_id!, shift: day.id } })} />}
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8, paddingBottom: 6, borderColor: Colors.sunSoftEdge, backgroundColor: Colors.sunSoft, boxShadow: `0 3px 0 ${Colors.sunSoftEdge}` },
  words: { gap: 3 },
});
