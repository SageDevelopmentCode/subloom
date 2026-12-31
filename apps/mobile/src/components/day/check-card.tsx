import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { atRiskWords } from '@/lib/gone-wrong';
import { todayAt, type SchoolDay } from '@/lib/shifts';
import { soft } from '@/lib/soft';

/** Booked days that the background check of this sub does not reach. It is about the date, never about the sub. */
export function CheckCard({ days, now }: { days: readonly SchoolDay[]; now: number }) {
  const risk = days.filter((day) => day.check);
  const [first] = risk;
  if (!first) return null;
  const { title, line } = atRiskWords(risk, todayAt(now, first.offset));
  return (
    <Animated.View entering={soft(FadeInDown.duration(240))}>
      <Card style={styles.card}>
        <View accessible style={styles.words}>
          <Text type="big">{title}</Text>
          <Text type="lead">{line}</Text>
        </View>
        {!first.check!.late && <Button label="Add the new check" onPress={() => router.push({ pathname: '/bench/[id]/check', params: { id: first.match_id! } })} />}
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, borderColor: Colors.sunSoftEdge, backgroundColor: Colors.sunSoft, boxShadow: `0 3px 0 ${Colors.sunSoftEdge}` },
  words: { gap: 3 },
});
