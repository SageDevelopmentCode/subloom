import { Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { useToAnswer } from '@/lib/days';
import { haptics } from '@/lib/haptics';
import { useMatches } from '@/lib/matches';
import { useIsHeld } from '@/lib/use-held';
import { usePayToDo } from '@/lib/pays';
import { useSession } from '@/lib/session';

/** A school looks for subs and a sub looks for schools, so each has a tab the other never sees. */
export default function TabsLayout() {
  const { account } = useSession();
  const { matches } = useMatches();
  const days = useToAnswer();
  const pay = usePayToDo();
  const insets = useSafeAreaInsets();
  // Someone who is paused only comes here for what they are owed, and goes straight back.
  const held = useIsHeld();
  const school = account?.profile.role === 'school';
  const news = matches?.filter(({ unseen }) => unseen).length ?? 0;

  return (
    <Tabs
      backBehavior={held ? 'none' : 'firstRoute'}
      screenListeners={{ tabPress: haptics.select }}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: Colors.cream },
        // Room for the words on a phone with a home button too.
        tabBarStyle: held ? styles.gone : [styles.bar, { height: BAR + insets.bottom, paddingBottom: insets.bottom }],
        tabBarItemStyle: styles.item,
      }}>
      <Tabs.Screen name="home" options={school ? tab('Bench', 'leaf') : tab('Profile', 'person')} />
      <Tabs.Screen name="days" options={tab('Days', 'calendar', days)} />
      <Tabs.Screen name="find" options={school ? tab('Find subs', 'search') : { href: null }} />
      <Tabs.Screen name="schools" options={school ? { href: null } : tab('Schools', 'school')} />
      <Tabs.Screen name="chat" options={tab('Chat', 'chat', news)} />
      <Tabs.Screen name="pay" options={tab('Pay', 'cash', pay)} />
    </Tabs>
  );
}

function tab(label: string, icon: IconName, news = 0) {
  return {
    title: label,
    tabBarAccessibilityLabel: news > 0 ? `${label}, ${news} new` : label,
    tabBarIcon: ({ focused }: { focused: boolean }) => (
      <View style={[styles.icon, focused && styles.on]}>
        <Icon name={icon} size={23} strokeWidth={focused ? 2.6 : 2.2} color={focused ? Colors.leafDark : Colors.muted} />
        {news > 0 && <View style={styles.dot} />}
      </View>
    ),
    tabBarLabel: ({ focused }: { focused: boolean }) => (
      <Text type="smallHeavy" style={[styles.label, { color: focused ? Colors.leafDark : Colors.muted }]} numberOfLines={1} maxFontSizeMultiplier={1.25}>
        {label}
      </Text>
    ),
  };
}

const BAR = 62;

const styles = StyleSheet.create({
  bar: { backgroundColor: Colors.white, borderTopWidth: 1.5, borderTopColor: Colors.line, elevation: 0, shadowOpacity: 0 },
  gone: { display: 'none' },
  item: { paddingTop: 5 },
  icon: { width: 58, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill },
  on: { backgroundColor: Colors.mint },
  dot: {
    position: 'absolute',
    top: 0,
    right: 13,
    width: 13,
    height: 13,
    borderWidth: 2,
    borderColor: Colors.white,
    borderRadius: 7,
    backgroundColor: Colors.danger,
  },
  label: { fontSize: 12, lineHeight: 16, paddingTop: 2 },
});
