import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { WaitingScreen } from '@/components/sign-up/waiting';
import { Button } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { NotReadySheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { useSession } from '@/lib/session';
import { stateName } from '@/lib/us-states';

type Topic = { title: string; body: string };

const SOON = 'This part is not ready yet. Your place is saved, so check back soon.';
const TILES: { label: string; icon: IconName; bg: string; edge: string; ink: string }[] = [
  { label: 'Add 3 subs you know', icon: 'addPerson', bg: Colors.mint, edge: Colors.mintEdge, ink: '#245A3C' },
  { label: 'Make a day plan', icon: 'calendar', bg: Colors.sky, edge: Colors.skyEdge, ink: '#1F4E7D' },
  { label: 'Ask for cover', icon: 'bell', bg: Colors.sun, edge: Colors.sunEdge, ink: '#614300' },
];

export default function SchoolReview() {
  const { account } = useSession();
  const [topic, setTopic] = useState<Topic | null>(null);
  const waitlisted = account?.school?.status === 'waitlist';

  return (
    <WaitingScreen
      side="school"
      title={waitlisted ? 'You are on the waitlist' : 'We are checking your school'}
      lead={
        waitlisted
          ? `We are not in ${stateName(account?.school?.state) ?? 'your state'} yet. Your answers are saved.`
          : 'Usually 1 day. We will email you the answer.'
      }
      checking={{ label: waitlisted ? 'Your state' : 'School', icon: 'school' }}
      action={<Button label="Set up my bench" onPress={() => setTopic({ title: 'Your bench opens soon', body: SOON })} />}>
      <View style={styles.group}>
        <Text type="label">Do this while you wait</Text>
        <View style={styles.tiles}>
          {TILES.map((tile) => (
            <Pressable
              key={tile.label}
              onPressIn={haptics.press}
              onPress={() => setTopic({ title: tile.label, body: SOON })}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.tile,
                { backgroundColor: tile.bg },
                pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 3px 0 ${tile.edge}` },
              ]}>
              <Icon name={tile.icon} size={28} color={tile.ink} />
              <Text type="tile" style={styles.center} maxFontSizeMultiplier={1.4}>
                {tile.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      <NotReadySheet topic={topic} onClose={() => setTopic(null)} />
    </WaitingScreen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  group: { gap: 10 },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: {
    flex: 1,
    minHeight: 118,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 8,
    borderRadius: Radius.card,
  },
});
