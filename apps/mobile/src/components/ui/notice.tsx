import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { soft } from '@/lib/soft';

type NoteProps = PropsWithChildren<{ icon: IconName; color?: string }>;

/** One quiet line of help with an icon. */
export function Note({ icon, color = '#1F4E7D', children }: NoteProps) {
  return (
    <View style={styles.note}>
      <Icon name={icon} size={19} color={color} />
      <Text type="note" style={styles.fill}>
        {children}
      </Text>
    </View>
  );
}

/** A soft green box for something worth stopping to read. */
export function Callout({ icon, children }: NoteProps) {
  return (
    <View style={styles.callout}>
      <Icon name={icon} size={24} color={Colors.leaf} />
      <Text type="bodyBold" style={styles.fill}>
        {children}
      </Text>
    </View>
  );
}

/** The same soft green in one thin line, for just above the buttons. `spoken` is the whole sentence for screen readers. */
export function SlimCallout({ icon, end, spoken, children }: NoteProps & { end?: string | null; spoken: string }) {
  return (
    <View accessible accessibilityLabel={spoken} style={styles.slim}>
      <Icon name={icon} size={19} color={Colors.leaf} />
      <View style={styles.ends}>
        <Text type="bodyBold" style={styles.start}>
          {children}
        </Text>
        {!!end && <Text type="note">{end}</Text>}
      </View>
    </View>
  );
}

/** Something went wrong with the whole screen, not one field. Sits just above the main button. */
export function Problem({ children }: { children: string }) {
  return (
    <Animated.View
      entering={soft(FadeInDown.duration(200))}
      exiting={FadeOut.duration(120)}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={styles.problem}>
      <Icon name="alert" size={22} color={Colors.danger} />
      <Text type="bodyBold" color="danger" style={styles.fill}>
        {children}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  callout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: Radius.tile,
    backgroundColor: Colors.mint,
  },
  slim: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: Radius.tile,
    backgroundColor: Colors.mint,
  },
  // The start pushes the end to the right. When both don't fit, the end goes under it.
  ends: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10 },
  start: { flexGrow: 1 },
  problem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: Radius.tile,
    backgroundColor: Colors.dangerSoft,
  },
});
