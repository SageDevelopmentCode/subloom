import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming, ZoomIn, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { Flower } from '@/components/bench/flowers';
import { Opened } from '@/components/match/hire-path';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { move } from '@/lib/bench';
import { haptics } from '@/lib/haptics';

export type OrderRow = { id: string; name: string; note: string; flower: Flower };

type OrderListProps = {
  rows: readonly OrderRow[];
  onChange: (ids: string[]) => void;
  /** Saved: every number turns into its flower, first to last. */
  bloom: boolean;
  disabled: boolean;
};

const GAP = 10;
const SPRING = { damping: 24, stiffness: 260, mass: 0.7 };
/** One flower after another, quick enough to read as one wave. */
const EACH = 90;
/** How long until the last of them is open. */
export const waveLength = (rows: number) => 640 + Math.min(rows, 6) * EACH;

/** The first one is asked first. Drag a row by its handle, or tap the arrow to move it up by one. */
export function OrderList({ rows, onChange, bloom, disabled }: OrderListProps) {
  // Every row is as tall as the tallest, so a drag knows where each one is. It grows with the size of the words.
  const [height, setHeight] = useState(72);
  const ids = rows.map(({ id }) => id);
  const key = ids.join();
  /** Where each one is, kept beside the list so a drag never waits for React. */
  const places = useSharedValue<Record<string, number>>(Object.fromEntries(ids.map((id, i) => [id, i])));
  const held = useSharedValue<string | null>(null);
  /** Whoever was moved last stays above the others, also while it lands. */
  const top = useSharedValue<string | null>(null);
  const at = useSharedValue(0);
  useEffect(() => {
    places.set(Object.fromEntries(key.split(',').map((id, i) => [id, i])));
  }, [places, key]);

  function put(id: string, to: number) {
    const from = ids.indexOf(id);
    if (from < 0 || to < 0 || to >= ids.length || from === to) return;
    haptics.select();
    onChange(move(ids, from, to));
  }

  return (
    <View style={{ height: rows.length * (height + GAP) - GAP }}>
      {rows.map((row, i) => (
        <Row
          key={row.id}
          row={row}
          place={i}
          count={rows.length}
          height={height}
          onHeight={(own) => setHeight((most) => Math.max(most, Math.ceil(own)))}
          places={places}
          held={held}
          top={top}
          at={at}
          put={put}
          bloom={bloom}
          disabled={disabled}
        />
      ))}
    </View>
  );
}

type RowProps = {
  row: OrderRow;
  place: number;
  count: number;
  height: number;
  onHeight: (height: number) => void;
  places: SharedValue<Record<string, number>>;
  held: SharedValue<string | null>;
  top: SharedValue<string | null>;
  at: SharedValue<number>;
  put: (id: string, to: number) => void;
  bloom: boolean;
  disabled: boolean;
};

function Row({ row: { id, name, note, flower }, place, count, height, onHeight, places, held, top, at, put, bloom, disabled }: RowProps) {
  const still = useReducedMotion();
  const each = height + GAP;
  const from = useSharedValue(0);
  const last = useSharedValue(place);

  const pan = usePanGesture({
    enabled: !disabled && count > 1,
    // The handle is only for this, so it goes along right away.
    minDistance: 0,
    onActivate: () => {
      from.set(places.get()[id] * each);
      last.set(places.get()[id]);
      at.set(from.get());
      held.set(id);
      top.set(id);
      scheduleOnRN(haptics.press);
    },
    onUpdate: (e) => {
      const y = Math.min(Math.max(from.get() + e.translationY, -each * 0.3), (count - 0.7) * each);
      at.set(y);
      const to = Math.min(Math.max(Math.round(y / each), 0), count - 1);
      if (to === last.get()) return;
      last.set(to);
      scheduleOnRN(put, id, to);
    },
    onFinalize: () => {
      held.set(null);
    },
  });

  const spot = useAnimatedStyle(() => {
    const mine = held.get() === id;
    const to = (places.get()[id] ?? place) * each;
    return {
      zIndex: top.get() === id ? 2 : 1,
      transform: [{ translateY: mine ? at.get() : still ? to : withSpring(to, SPRING) }, { scale: withTiming(mine ? 1.03 : 1, { duration: 120 }) }],
    };
  });
  const lift = useAnimatedStyle(() => ({ opacity: withTiming(held.get() === id ? 1 : 0, { duration: 120 }) }));

  return (
    <Animated.View style={[styles.spot, spot]}>
      <View
        style={[styles.row, { minHeight: height }]}
        onLayout={(e) => onHeight(e.nativeEvent.layout.height)}
        accessible
        accessibilityLabel={`${place + 1}. ${name}. ${note}`}
        accessibilityActions={disabled ? [] : [...(place > 0 ? [{ name: 'up', label: 'Move up' }] : []), ...(place < count - 1 ? [{ name: 'down', label: 'Move down' }] : [])]}
        onAccessibilityAction={(e) => put(id, place + (e.nativeEvent.actionName === 'up' ? -1 : 1))}>
        <Animated.View pointerEvents="none" style={[styles.lifted, lift]} />
        <View style={styles.mark}>
          {bloom ? (
            <Bloom flower={flower} wait={still ? 0 : Math.min(place, 5) * EACH} />
          ) : (
            // A new number is a new badge, so it pops when the place changes.
            <Animated.View key={place} entering={still ? undefined : ZoomIn.duration(160)} exiting={FadeOut.duration(80)} style={[styles.number, place === 0 && styles.first]}>
              <Text type="strong" style={{ color: place === 0 ? Colors.white : Colors.ink }} maxFontSizeMultiplier={1.2}>
                {place + 1}
              </Text>
            </Animated.View>
          )}
        </View>
        <View style={styles.words}>
          <Text type="strong" numberOfLines={2}>
            {name}
          </Text>
          <Text type="body" color="muted" numberOfLines={2}>
            {note}
          </Text>
        </View>
        {count > 1 && (
          <>
            <Pressable
              onPress={() => put(id, place - 1)}
              disabled={disabled || place === 0}
              hitSlop={{ top: 8, bottom: 8 }}
              style={({ pressed }) => [styles.arrow, place === 0 && styles.gone, pressed && styles.pressed]}>
              <Icon name="up" size={20} strokeWidth={2.8} color={Colors.leaf} />
            </Pressable>
            <GestureDetector gesture={pan}>
              <View collapsable={false} style={styles.handle}>
                <Icon name="grip" size={22} color={Colors.field} />
              </View>
            </GestureDetector>
          </>
        )}
      </View>
    </Animated.View>
  );
}

function Bloom({ flower, wait }: { flower: Flower; wait: number }) {
  const [open, setOpen] = useState(wait === 0);
  useEffect(() => {
    const timer = setTimeout(() => setOpen(true), wait);
    return () => clearTimeout(timer);
  }, [wait]);
  return open ? <Opened art={flower.art} move petals={false} size={40} /> : <View style={styles.dot} />;
}

const styles = StyleSheet.create({
  spot: { position: 'absolute', left: 0, right: 0, top: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingLeft: 13,
    borderWidth: 1.5,
    borderColor: Colors.line,
    borderRadius: Radius.card,
    backgroundColor: Colors.white,
    boxShadow: `0 3px 0 ${Colors.lineShade}`,
  },
  lifted: { ...StyleSheet.absoluteFill, borderRadius: Radius.card - 2, backgroundColor: Colors.selected, boxShadow: '0 10px 22px rgba(34, 48, 31, 0.18)' },
  mark: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  number: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: Colors.mint },
  first: { backgroundColor: Colors.leaf },
  dot: { width: 14, height: 14, borderWidth: 3, borderColor: Colors.secondaryLine, borderRadius: 7, backgroundColor: Colors.white },
  words: { flex: 1, gap: 1 },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: Colors.selected },
  pressed: { backgroundColor: Colors.mint },
  gone: { opacity: 0 },
  handle: { width: 50, alignSelf: 'stretch', minHeight: 48, marginLeft: -8, alignItems: 'center', justifyContent: 'center' },
});
