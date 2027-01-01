import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Note } from '@/components/ui/notice';
import { Stars } from '@/components/ui/stars';
import { Text } from '@/components/ui/text';
import { ANSWERS, QUESTIONS, tagWords, type Review } from '@/lib/on-shift';

/** What the other side wrote. Until it shows, one line says when. Of one our team took off, nothing is left to read. */
export function ReviewCard({ mine, theirs, who }: { mine: Review | null; theirs: Review | null; who: string }) {
  if (theirs?.removed) return null;
  if (!theirs) return mine ? <Note icon="heart">Your review is in. Both show once they answer, or after 7 days.</Note> : null;
  const { stars, answers } = theirs;
  const tags = tagWords(theirs.tags ?? []);
  return (
    <Card style={styles.card}>
      <Text type="strong" accessibilityRole="header">{`From ${who}`}</Text>
      {!!stars && <Stars count={stars} size={24} />}
      {tags.length > 0 && <Text type="lead">{tags.join(' · ')}</Text>}
      {answers &&
        QUESTIONS.map(({ value, label }) => (
          <View key={value} style={styles.row} accessible>
            <Text type="lead" style={styles.fill}>
              {label}
            </Text>
            <Text type="strong">{ANSWERS.find((one) => one.value === answers[value])?.label}</Text>
          </View>
        ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 7 },
  row: { flexDirection: 'row', gap: 12 },
  fill: { flex: 1 },
});
