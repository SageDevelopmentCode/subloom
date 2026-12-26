import type { Href } from 'expo-router';
import {
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type PropsWithChildren,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { AccessibilityInfo, StyleSheet, View, type RefreshControlProps } from 'react-native';
import {
  KeyboardAwareScrollView,
  KeyboardStickyView,
  useKeyboardState,
  type KeyboardAwareScrollViewRef,
} from 'react-native-keyboard-controller';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SvgProps } from 'react-native-svg';

import { BackButton } from '@/components/ui/button';
import { FieldRegistryContext, type FieldTarget } from '@/components/ui/field';
import { Text } from '@/components/ui/text';
import { Colors, Gutter, MaxFormWidth } from '@/constants/theme';

export type ScreenHandle = {
  /** Brings a field into view, puts the cursor in it if it has one, and reads out the problem. */
  reveal: (field: string, message?: string) => void;
  scrollToEnd: () => void;
};

export type ScreenProps = PropsWithChildren<{
  /** Above the scrolling part. */
  header?: ReactNode;
  /** Stays at the bottom, and rides on top of the keyboard. */
  footer?: ReactNode;
  /** Small print over the footer. It steps aside while someone is typing. */
  smallPrint?: ReactNode;
  /** Under the footer. Also steps aside while typing. */
  belowFooter?: ReactNode;
  gap?: number;
  /** A picture that starts behind the status bar and scrolls with the page. */
  hero?: ReactNode;
  /** False when something above this screen already clears the status bar. */
  topInset?: boolean;
  refreshControl?: ReactElement<RefreshControlProps>;
  ref?: Ref<ScreenHandle>;
}>;

/** Time for a new message to take up its space, so a scroll makes room for it too. */
const SETTLE = 220;

/** Scrolled this far, words reach the clock, so the status bar gets a plain back. */
const HERO_GONE = 130;

export function Screen({ header, footer, smallPrint, belowFooter, gap = 16, hero, topInset = true, refreshControl, ref, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const scroll = useRef<KeyboardAwareScrollViewRef>(null);
  const content = useRef<ComponentRef<typeof View>>(null);
  const [footerHeight, setFooterHeight] = useState(0);
  const [pastHero, setPastHero] = useState(false);
  const typing = useKeyboardState((state) => state.isVisible);
  const bottom = Math.max(insets.bottom, 14);

  const fields = useRef(new Map<string, FieldTarget>());
  const registry = useMemo(
    () => ({
      register(name: string, target: FieldTarget) {
        fields.current.set(name, target);
        return () => void fields.current.delete(name);
      },
    }),
    []
  );

  useImperativeHandle(ref, () => ({
    reveal(name, message) {
      const target = fields.current.get(name);
      if (message) AccessibilityInfo.announceForAccessibility(message);
      // A focused input scrolls itself clear of the keyboard.
      if (target?.focus) return target.focus();
      setTimeout(() => {
        if (!content.current) return;
        target?.view.current?.measureLayout(content.current, (_x, y) =>
          scroll.current?.scrollTo({ y: Math.max(y - 12, 0), animated: true })
        );
      }, SETTLE);
    },
    scrollToEnd: () => void setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), SETTLE),
  }));

  return (
    <FieldRegistryContext value={registry}>
      <View style={[styles.screen, topInset && !hero && { paddingTop: insets.top }]}>
        {header}
        <KeyboardAwareScrollView
          ref={scroll}
          bottomOffset={footerHeight + 20}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
          scrollEventThrottle={32}
          onScroll={hero ? (e) => setPastHero(e.nativeEvent.contentOffset.y > HERO_GONE) : undefined}
          contentContainerStyle={styles.scroll}>
          {hero}
          <View ref={content} collapsable={false} style={[styles.content, { gap }]}>
            {children}
          </View>
        </KeyboardAwareScrollView>
        {pastHero && (
          <Animated.View
            entering={FadeIn.duration(140)}
            exiting={FadeOut.duration(140)}
            pointerEvents="none"
            style={[styles.statusBar, { height: insets.top }]}
          />
        )}
        {footer && (
          <KeyboardStickyView offset={{ closed: 0, opened: bottom - 6 }}>
            <View
              onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height - bottom)}
              style={[styles.footer, { paddingBottom: bottom }]}>
              {!typing && smallPrint}
              {footer}
              {!typing && belowFooter}
            </View>
          </KeyboardStickyView>
        )}
      </View>
    </FieldRegistryContext>
  );
}

type HeroProps = PropsWithChildren<{
  scene: (props: SvgProps) => ReactElement;
  ratio: number;
  /** How much of the scene shows below the status bar. */
  height?: number;
}>;

/** Sky at the top of a screen with a garden along its bottom edge. */
export function Hero({ scene: Scene, ratio, height = 150, children }: HeroProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.hero, { paddingTop: insets.top }]}>
      <Scene width="100%" style={[styles.heroScene, { aspectRatio: ratio }]} />
      {children}
      <View style={{ height }} />
    </View>
  );
}

/** A back button and a heading on one line. */
export function PlainHeader({ title, back }: { title: string; back: Href }) {
  return (
    <View style={styles.plainHeader}>
      <BackButton fallback={back} />
      <Text type="screenTitle" style={styles.plainTitle}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.cream },
  scroll: { flexGrow: 1 },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: MaxFormWidth,
    alignSelf: 'center',
    paddingHorizontal: Gutter,
    paddingTop: 2,
    paddingBottom: 20,
  },
  footer: {
    width: '100%',
    maxWidth: MaxFormWidth,
    alignSelf: 'center',
    gap: 10,
    paddingTop: 8,
    paddingHorizontal: Gutter,
    backgroundColor: Colors.cream,
  },
  hero: {
    overflow: 'hidden',
    marginBottom: 20,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    backgroundColor: Colors.sky,
  },
  statusBar: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: Colors.cream },
  heroScene: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  plainHeader: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: 4, paddingHorizontal: Gutter, paddingBottom: 14 },
  plainTitle: { flex: 1 },
});
