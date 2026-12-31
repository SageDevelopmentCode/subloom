import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Basket, PayHills } from '@/components/art/basket';
import { BackButton } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Colors, Gutter } from '@/constants/theme';
import type { Beat } from '@/lib/opening';

type Fruit = { fruit: number; clock?: SharedValue<number>; beats?: readonly Beat[] };

/** The top of the Pay tab: its name, and a basket with a fruit for each day paid this month. `back` when there are no tabs under it. */
export function PayTop({ title, above, fruit, back = false }: { title: string; above: string; fruit: number; back?: boolean }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return (
    <View style={[styles.sun, { paddingTop: insets.top }]}>
      <PayHills width={width} height={58} />
      <View style={styles.top}>
        {back && (
          <View style={styles.back}>
            <BackButton fallback="/home" />
          </View>
        )}
        <View style={styles.words}>
          <Text type="bodyBold">{above}</Text>
          <Text type="title" style={styles.title}>
            {title}
          </Text>
        </View>
        <View style={styles.small}>
          <Basket width={74} fruit={fruit} />
        </View>
      </View>
    </View>
  );
}

/** Over one payment, with the basket in the middle. */
export function PaidTop({ children, ...basket }: Fruit & { children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return (
    <View style={[styles.sun, { paddingTop: insets.top }]}>
      <PayHills width={width} height={74} />
      {children}
      <View style={styles.big}>
        <Basket width={118} {...basket} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sun: { overflow: 'hidden', marginBottom: 14, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, backgroundColor: Colors.sun },
  top: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingTop: 8, paddingHorizontal: Gutter },
  back: { paddingBottom: 33 },
  words: { flex: 1, paddingBottom: 30 },
  title: { fontSize: 31, lineHeight: 38 },
  small: { marginRight: 8, marginBottom: 7 },
  big: { alignItems: 'center', paddingTop: 14, paddingBottom: 9 },
});
