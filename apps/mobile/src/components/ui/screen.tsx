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
import { AccessibilityInfo, Dimensions, StyleSheet, View, type RefreshControlProps } from 'react-native';
import {
  KeyboardAwareScrollView,
  KeyboardController,
  KeyboardEvents,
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
import { soft } from '@/lib/soft';

export type ScreenHandle = {
  /** Brings a field into view, puts the cursor in it if it has one, and reads out the problem. */
  reveal: (field: string, message?: string) => void;
  scrollToEnd: () => void;
  scrollToTop: () => void;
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
  /** Buttons that stay over the hero. Once `title` has scrolled past, they and it get a plain back. */
  bar?: { title: string; back: Href; buttons?: ReactNode };
  /** False when something above this screen already clears the status bar. */
  topInset?: boolean;
  refreshControl?: ReactElement<RefreshControlProps>;
  ref?: Ref<ScreenHandle>;
}>;

/** Time for a new message to take up its space, so a scroll makes room for it too. */
const SETTLE = 220;

/** The keyboard says when it is up. The scroll that came with it needs a moment more, and would undo ours. */
const KEYBOARD_REST = 80;
/** With a real keyboard connected, nothing comes up and nothing says so. */
const NO_KEYBOARD = 900;

/** Kept clear under the line being typed: the rest of its box, and a gap before the footer. */
const CARET_ROOM = 42;

/** Scrolled this far, words reach the clock, so the status bar gets a plain back. */
const HERO_GONE = 130;
/** With a bar it waits a little longer, until the name in the hero is under it. */
const NAME_GONE = 178;
const BAR = 58;

export function Screen({ header, footer, smallPrint, belowFooter, gap = 16, hero, bar, topInset = true, refreshControl, ref, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const scroll = useRef<KeyboardAwareScrollViewRef>(null);
  const content = useRef<ComponentRef<typeof View>>(null);
  const [footerHeight, setFooterHeight] = useState(0);
  const [pastHero, setPastHero] = useState(false);
  const offset = useRef(0);
  /** Where the scrolling part starts, under the header. */
  const top = useRef(0);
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
      if (target?.focus) {
        // The keyboard only makes room for the line being typed. What went wrong is under the box, so make room for that too.
        const makeRoom = () =>
          target.view.current?.measureInWindow((_x, y, _width, height) => {
            const clear = Dimensions.get('window').height - KeyboardController.state().height - footerHeight - 16;
            const hidden = y + height - clear;
            if (hidden > 0) scroll.current?.scrollTo({ y: offset.current + hidden, animated: true });
            // Scrolled past it. Nothing else brings it back down.
            else if (y < top.current + 12) scroll.current?.scrollTo({ y: Math.max(offset.current + y - top.current - 12, 0), animated: true });
          });
        if (KeyboardController.isVisible()) setTimeout(makeRoom, SETTLE);
        else {
          const up = KeyboardEvents.addListener('keyboardDidShow', () => go(KEYBOARD_REST));
          const giveUp = setTimeout(() => go(0), NO_KEYBOARD);
          const go = (wait: number) => {
            up.remove();
            clearTimeout(giveUp);
            setTimeout(makeRoom, wait);
          };
        }
        target.focus();
        return;
      }
      setTimeout(() => {
        if (!content.current) return;
        target?.view.current?.measureLayout(content.current, (_x, y) =>
          scroll.current?.scrollTo({ y: Math.max(y - 12, 0), animated: true })
        );
      }, SETTLE);
    },
    scrollToTop: () => scroll.current?.scrollTo({ y: 0, animated: true }),
    scrollToEnd: () => void setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), SETTLE),
  }));

  return (
    <FieldRegistryContext value={registry}>
      <View style={[styles.screen, topInset && !hero && { paddingTop: insets.top }]}>
        {header}
        <KeyboardAwareScrollView
          ref={scroll}
          bottomOffset={footerHeight + CARET_ROOM}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
          scrollEventThrottle={32}
          onLayout={(e) => {
            top.current = e.nativeEvent.layout.y;
          }}
          onScroll={(e) => {
            offset.current = e.nativeEvent.contentOffset.y;
            if (hero) setPastHero(offset.current > (bar ? NAME_GONE : HERO_GONE));
          }}
          contentContainerStyle={styles.scroll}>
          {hero}
          <View ref={content} collapsable={false} style={[styles.content, { gap }]}>
            {children}
          </View>
        </KeyboardAwareScrollView>
        {pastHero && (
          <Animated.View
            entering={soft(FadeIn.duration(140))}
            exiting={FadeOut.duration(140)}
            pointerEvents="none"
            style={[styles.statusBar, { height: insets.top + (bar ? BAR : 0) }, bar && styles.barBack]}>
            {bar && (
              <Text type="strong" numberOfLines={1} style={styles.barTitle} maxFontSizeMultiplier={1.4}>
                {bar.title}
              </Text>
            )}
          </Animated.View>
        )}
        {bar && (
          <View style={[styles.bar, { top: insets.top + 4 }]} pointerEvents="box-none">
            <BackButton fallback={bar.back} />
            {bar.buttons}
          </View>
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
export function PlainHeader({ title, back, children }: PropsWithChildren<{ /** Left out when the page starts with its own. */ title?: string; back: Href }>) {
  return (
    <View style={styles.plainHeader}>
      <BackButton fallback={back} />
      {title && (
        <Text type="screenTitle" style={styles.plainTitle}>
          {title}
        </Text>
      )}
      {children}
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
  barBack: { justifyContent: 'flex-end', borderBottomWidth: 1.5, borderBottomColor: Colors.line },
  // As high as the buttons on both sides of it.
  barTitle: { marginHorizontal: Gutter + 56, marginBottom: 19, textAlign: 'center' },
  bar: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Gutter },
  heroScene: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  plainHeader: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: 4, paddingHorizontal: Gutter, paddingBottom: 14 },
  plainTitle: { flex: 1 },
});
