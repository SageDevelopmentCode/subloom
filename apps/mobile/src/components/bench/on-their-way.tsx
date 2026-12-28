import { router } from 'expo-router';
import { Fragment } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { SmallPath } from '@/components/match/hire-path';
import { TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { isYourTurn, otherName, whereItStands, type Match } from '@/lib/match';
import { stepsDone, stepsOf } from '@/lib/steps';
import { useLargeText } from '@/lib/use-large-text';

/** More than this and the week would be a long way down. */
const MOST = 3;

/** Everyone between an invite and the bench, with the one next thing for each. */
export function OnTheirWay({ matches, now }: { matches: readonly Match[]; now: number }) {
  const largeText = useLargeText();
  return (
    <Card style={styles.card}>
      <Text type="strong" style={styles.title} accessibilityRole="header">
        On their way
      </Text>
      {matches.slice(0, MOST).map((match, i) => {
        const name = otherName(match);
        const yours = isYourTurn(match, now);
        const line = whereItStands(match, now);
        const done = match.status === 'talking' ? stepsDone(match) : 0;
        return (
          <Fragment key={match.id}>
            {i > 0 && <View style={styles.line} />}
            <Pressable
              onPressIn={haptics.press}
              onPress={() => router.push({ pathname: '/chat/[id]', params: { id: match.id } })}
              accessibilityRole="button"
              accessibilityLabel={[name, yours && 'Your turn', line, done > 0 && `${done} of ${stepsOf(match).length} steps done`].filter(Boolean).join(', ')}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
              <View style={styles.face}>
                <Text type="big" style={styles.initial} maxFontSizeMultiplier={1.1}>
                  {name.charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={styles.words}>
                <View style={!largeText && styles.top}>
                  <Text type="strong" numberOfLines={largeText ? 2 : 1} style={!largeText && styles.name}>
                    {name}
                  </Text>
                  {done > 0 && <SmallPath done={done} of={stepsOf(match).length} size={18} />}
                </View>
                <Text type={yours ? 'bodyBold' : 'body'} color={yours ? 'leaf' : 'muted'} numberOfLines={largeText ? 3 : 1}>
                  {line}
                </Text>
              </View>
              <Icon name="forward" size={18} color={Colors.leaf} />
            </Pressable>
          </Fragment>
        );
      })}
      {matches.length > MOST && <TextLink label={`See all ${matches.length}`} onPress={() => router.push('/bench/progress')} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { paddingTop: 13, paddingBottom: 6, paddingHorizontal: 6 },
  title: { paddingHorizontal: 10, paddingBottom: 3 },
  line: { height: 1.5, marginHorizontal: 10, backgroundColor: Colors.lineSoft },
  row: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingHorizontal: 10, borderRadius: 18 },
  pressed: { backgroundColor: Colors.selected },
  face: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: Colors.sun },
  // Baloo sits high in its line, so this brings the letter to the middle.
  initial: { paddingTop: 5 },
  words: { flex: 1, gap: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flex: 1 },
});
