import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { checkState, renewBy } from '@/lib/bench';
import { haptics } from '@/lib/haptics';
import type { Match } from '@/lib/match';
import { soft } from '@/lib/soft';
import { firstName } from '@/lib/sub-options';

/** Whose background check needs a new one. The whole card opens the place to add it. */
export function RenewCards({ matches, today, why = false }: { matches: readonly Match[]; today: string; /** Also says what it means that a check ran out. */ why?: boolean }) {
  if (matches.length === 0) return null;
  return (
    <View style={styles.list}>
      {matches.map((match) => {
        const name = firstName(match.sub!.name);
        const out = checkState(match, today) === 'ran_out';
        const words = out ? `${name}'s check ran out${why ? `, so ${name} doesn't count for any day` : ''}` : `${name}: renew check by ${renewBy(match.check!.finished_on!, today)}`;
        return (
          <Animated.View key={match.id} exiting={FadeOut.duration(160)} entering={soft(FadeIn.duration(200))} layout={LinearTransition.duration(220)}>
            <Pressable
              onPressIn={haptics.press}
              onPress={() => router.push({ pathname: '/bench/[id]/check', params: { id: match.id } })}
              accessibilityRole="button"
              accessibilityLabel={words}
              accessibilityHint="Opens the place to add a new one"
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
              <Icon name={out ? 'shield' : 'clock'} size={22} color={Colors.waitInk} />
              <Text type="label" style={styles.words}>
                {words}
              </Text>
              <View style={styles.pill}>
                <Text type="label" maxFontSizeMultiplier={1.4}>
                  Renew
                </Text>
              </View>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 9 },
  card: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 8, paddingLeft: 15, paddingRight: 8, borderRadius: Radius.card, backgroundColor: Colors.sunSoft },
  pressed: { backgroundColor: Colors.sun },
  words: { flex: 1, color: Colors.waitInk },
  pill: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 16, borderRadius: Radius.pill, backgroundColor: Colors.white },
});
