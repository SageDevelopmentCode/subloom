import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';

export const Pencil = () => <Icon name="pencil" size={16} strokeWidth={2.4} color={Colors.leafBright} />;

/** Between two answers. */
export const AnswerLine = () => <View style={styles.line} />;

type AnswerRowProps = {
  icon: IconName;
  title: string;
  line: string;
  /** What a screen reader says, when "line: title" would sound odd. */
  spoken?: string;
  to?: Href;
};

/** One answer, before it is sent. A tap opens its question again. Without `to` it is only there to read. */
export function AnswerRow({ icon, title, line, spoken, to }: AnswerRowProps) {
  const content = (
    <>
      <View style={styles.badge}>
        <Icon name={icon} size={22} color={Colors.leaf} />
      </View>
      <View style={styles.fill}>
        <Text type="strong">{title}</Text>
        <Text type="body" color="muted">
          {line}
        </Text>
      </View>
      {to && <Pencil />}
    </>
  );
  if (!to) {
    return (
      <View accessible accessibilityLabel={`${title}. ${line}`} style={styles.row}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={() => router.dismissTo(to)}
      accessibilityRole="button"
      accessibilityLabel={spoken ?? `${line}: ${title}`}
      accessibilityHint="Opens it so you can change it"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 18 },
  pressed: { backgroundColor: Colors.selected },
  badge: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: Colors.selected },
  line: { height: 1.5, marginHorizontal: 10, backgroundColor: Colors.lineSoft },
});
