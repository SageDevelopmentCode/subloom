import { Pressable, StyleSheet, View } from 'react-native';

import { Heart } from '@/components/find/heart';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { dayStates, resultLine, resultTags, type SubView } from '@/lib/school-view';
import { useLargeText } from '@/lib/use-large-text';
import { weekWords } from '@/lib/week';

type SubResultProps = {
  sub: SubView;
  today: string;
  /** Where things stand with this school, such as "Invited". */
  mark?: string;
  onPress: () => void;
  /** Puts a heart in the corner. */
  onHeart?: () => void;
};

/** One sub in a school's search: enough to choose who to open, and nothing more. */
export function SubResult({ sub, today, mark, onPress, onHeart }: SubResultProps) {
  const largeText = useLargeText();
  const { name, rate, saved } = sub;
  const distance = sub.miles === null ? null : `${sub.miles} mi`;
  const line = resultLine(sub.places, sub.experience);
  const tags = resultTags(sub.credentials, sub.places, today);
  const free = weekWords(sub);
  const spoken = [
    [name, mark, `$${rate} an hour`, distance && `${sub.miles} ${sub.miles === 1 ? 'mile' : 'miles'} away`].filter(Boolean).join(', '),
    line,
    tags.map(({ label, kind }) => (kind === 'checked' && label !== 'ID matched' ? `${label} checked` : label)).join(', '),
    free,
  ];

  return (
    <View>
      <Pressable
        onPressIn={haptics.press}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={spoken.filter(Boolean).join('. ')}
        accessibilityHint="Opens the full profile">
        {({ pressed }) => (
          <Card style={[styles.card, pressed && styles.pressed]}>
            <View style={styles.top}>
              <View style={styles.face}>
                <Text type="big" style={styles.initial} maxFontSizeMultiplier={1.1}>
                  {name.charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={[styles.fill, onHeart && styles.besideHeart]}>
                <View style={!largeText && styles.who}>
                  <Text type="strong" style={styles.name} numberOfLines={largeText ? 2 : 1}>
                    {name}
                  </Text>
                  <Text type="strong">
                    {!largeText && ' · '}${rate}/h{distance && ` · ${distance}`}
                  </Text>
                </View>
                <Text type="body" color="muted" numberOfLines={largeText ? 3 : 2}>
                  {line}
                </Text>
              </View>
            </View>

            <View style={styles.tags}>
              {mark && (
                <View style={[styles.tag, styles.mark]}>
                  <Text type="smallHeavy" color="white" numberOfLines={1}>
                    {mark}
                  </Text>
                </View>
              )}
              {tags.map(({ label, kind }) => (
                <View key={label} style={[styles.tag, kind !== 'new' && styles.marked, kind === 'checked' && styles.checked]}>
                  {kind === 'checked' && <Icon name="check" size={13} strokeWidth={3.6} color={Colors.doneInk} />}
                  {kind === 'vouched' && <Icon name="thumb" size={14} color={Colors.waitInk} />}
                  <Text type="smallHeavy" style={[styles.shrink, { color: kind === 'checked' ? Colors.doneInk : Colors.waitInk }]} numberOfLines={1}>
                    {label}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.bottom}>
              {largeText ? (
                <Text type="body" style={styles.fill}>
                  {free}
                </Text>
              ) : (
                <View style={styles.days}>
                  {dayStates(sub).map(({ day, letter, free: much }) => (
                    <View key={day} style={[styles.day, styles[much]]}>
                      <Text type="smallHeavy" style={{ color: INKS[much] }} maxFontSizeMultiplier={1.1}>
                        {letter}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
              <View style={styles.view}>
                {!largeText && (
                  <Text type="label" color="leaf">
                    View
                  </Text>
                )}
                <Icon name="forward" size={18} color={Colors.leaf} />
              </View>
            </View>
          </Card>
        )}
      </Pressable>
      {onHeart && (
        <View style={styles.heart}>
          <Heart on={saved} name={name} onPress={onHeart} />
        </View>
      )}
    </View>
  );
}

/** Where another sub would be in the list. It is only a shape, so nobody made up is shown. */
export function EmptyResult({ opacity }: { opacity: number }) {
  return (
    <View style={[styles.empty, { opacity }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.top}>
        <View style={[styles.face, styles.shape]} />
        <View style={[styles.fill, styles.bars]}>
          <View style={[styles.bar, { width: '52%' }]} />
          <View style={[styles.bar, { width: '76%' }]} />
        </View>
      </View>
      <View style={styles.tags}>
        {[92, 58, 78].map((width) => (
          <View key={width} style={[styles.pill, { width }]} />
        ))}
      </View>
    </View>
  );
}

const INKS = { all: Colors.white, half: Colors.doneInk, none: Colors.muted };

const FACE = 50;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  card: { gap: 12 },
  pressed: { transform: [{ translateY: 3 }], boxShadow: 'none' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  face: { width: FACE, height: FACE, alignItems: 'center', justifyContent: 'center', borderRadius: FACE / 2, backgroundColor: Colors.sun },
  // Baloo sits high in its line, so this brings the letter to the middle.
  initial: { paddingTop: 5 },
  who: { flexDirection: 'row' },
  heart: { position: 'absolute', top: 8, right: 8 },
  besideHeart: { paddingRight: 34 },
  // The pay always shows whole. A long name gives way.
  name: { flexShrink: 1 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '100%',
    paddingVertical: 4,
    paddingHorizontal: 11,
    borderRadius: Radius.pill,
    backgroundColor: Colors.sunSoft,
  },
  mark: { backgroundColor: Colors.leaf },
  // An icon needs less room beside it than a letter does.
  marked: { paddingLeft: 9 },
  checked: { backgroundColor: Colors.done },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  days: { flex: 1, flexDirection: 'row', gap: 6 },
  day: { width: 29, height: 29, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  all: { backgroundColor: Colors.leaf },
  half: { backgroundColor: Colors.done },
  none: { backgroundColor: Colors.idle },
  view: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  empty: { gap: 13, paddingVertical: 14, paddingHorizontal: 16, borderWidth: 1.5, borderColor: Colors.line, borderRadius: Radius.card },
  shape: { backgroundColor: Colors.sand },
  bars: { gap: 9 },
  bar: { height: 11, borderRadius: 6, backgroundColor: Colors.sand },
  pill: { height: 24, borderRadius: 12, backgroundColor: Colors.sand },
});
