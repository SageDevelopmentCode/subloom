import { Pressable, StyleSheet, View } from 'react-native';

import { PetalBurst } from '@/components/art/petals';
import { DaySpots, spotWords } from '@/components/schools/day-spots';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Radius, Tints } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { timeLeft } from '@/lib/match';
import { shortDay } from '@/lib/month';
import { againWords } from '@/lib/on-shift';
import { aboutWords, agesOf, milesWords, needsWords, type AskState, type SchoolCard } from '@/lib/schools';
import type { Week } from '@/lib/week';

type SchoolResultProps = {
  school: SchoolCard;
  week: Week;
  state: AskState;
  now: number;
  /** They asked a moment ago. */
  fresh?: boolean;
  /** Left out where it is only an example. */
  onPress?: () => void;
};

/** One school that is looking: enough to choose which to open. */
export function SchoolResult({ school, week, state, now, fresh = false, onPress }: SchoolResultProps) {
  const { name, miles, needs } = school;
  // Its own color, so it is still the same one after the list has moved.
  const tint = Tints[parseInt(school.id.slice(-4), 16) % Tints.length || 0];
  // Two short lines of their own, so none of them starts with a dot.
  const about = [
    [miles !== null && milesWords(miles), agesOf(school)].filter(Boolean).join(' · '),
    aboutWords({ ...school, age_min: null }),
    school.rating && againWords(school.rating),
  ].filter((line) => !!line);
  const note = noteOf(state, now);
  return (
    <View style={fresh && styles.over}>
      <Pressable
        disabled={!onPress}
        onPressIn={haptics.press}
        onPress={onPress}
        accessibilityRole={onPress ? 'button' : 'text'}
        accessibilityLabel={[name, note?.mark, ...about, onPress ? spotWords(needs, week) : needsWords(needs), state.kind !== 'no_days' && note?.line].filter(Boolean).join('. ')}
        accessibilityHint={onPress && 'Opens what it is like and what you can do'}>
        {({ pressed }) => (
          <Card style={[styles.card, pressed && styles.pressed]}>
            <View style={styles.top}>
              <View style={[styles.badge, { backgroundColor: tint.bg }]}>
                <Icon name="school" size={25} color={tint.ink} />
              </View>
              <View style={styles.fill}>
                <Text type="strong" numberOfLines={2}>
                  {name}
                </Text>
                {about.map((line) => (
                  <Text key={line} type="body" color="muted">
                    {line}
                  </Text>
                ))}
              </View>
            </View>
            <View style={styles.bottom}>
              <DaySpots needs={needs} week={week} />
              {note?.mark ? (
                <View style={[styles.mark, state.kind === 'asked' && styles.asked]}>
                  {state.kind === 'asked' && <Icon name="check" size={15} strokeWidth={3.4} color={Colors.doneInk} />}
                  <Text type="label" style={{ color: state.kind === 'asked' ? Colors.doneInk : Colors.muted }} maxFontSizeMultiplier={1.4}>
                    {note.mark}
                  </Text>
                </View>
              ) : onPress && (
                <View style={styles.see}>
                  <Text type="label" color="leaf" maxFontSizeMultiplier={1.4}>
                    See it
                  </Text>
                  <Icon name="forward" size={18} color={Colors.leaf} />
                </View>
              )}
            </View>
            {note?.line && (
              <Text type="note" style={styles.line}>
                {note.line}
              </Text>
            )}
          </Card>
        )}
      </Pressable>
      {fresh && <PetalBurst count={9} spread={0.55} from={{ x: 270, y: 92 }} />}
    </View>
  );
}

/** Never red, and never a reason to feel bad: a no is about their bench. */
function noteOf(state: AskState, now: number): { mark?: string; line: string } | null {
  if (state.kind === 'asked') return { mark: 'Asked', line: timeLeft(state.request, now) };
  if (state.kind === 'no_days') return { line: 'You are not free on these days' };
  if (state.kind !== 'later') return null;
  const again = `You can ask again on ${shortDay(new Date(state.on))}`;
  return { mark: 'Not now', line: state.why === 'no' ? `Not adding subs right now. ${again}` : state.why === 'silence' ? `They did not answer. ${again}` : again };
}

const styles = StyleSheet.create({
  fill: { flex: 1, gap: 1 },
  // The petals pass over the card below.
  over: { zIndex: 1 },
  card: { gap: 12 },
  pressed: { transform: [{ translateY: 3 }], boxShadow: 'none' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  badge: { width: 50, height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 25 },
  bottom: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  see: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  mark: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 13, borderRadius: Radius.pill, backgroundColor: Colors.idle },
  asked: { backgroundColor: Colors.done },
  line: { marginTop: -3 },
});
