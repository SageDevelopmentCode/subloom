import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { WateringScene } from '@/components/art/watering-scene';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Problem } from '@/components/ui/notice';
import { ProgressDots } from '@/components/ui/progress-dots';
import { Hero, Screen } from '@/components/ui/screen';
import { NotReadySheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { explain } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { landing } from '@/lib/next-route';
import { useSession } from '@/lib/session';
import { stateName } from '@/lib/us-states';
import { land } from '@/lib/land';

type Topic = { title: string; body: string };

const SOON = 'This part is not ready yet. Your place is saved, so check back soon.';
const TILES: { label: string; icon: IconName; bg: string; edge: string; ink: string }[] = [
  { label: 'Add 3 subs you know', icon: 'addPerson', bg: Colors.mint, edge: Colors.mintEdge, ink: '#245A3C' },
  { label: 'Make a day plan', icon: 'calendar', bg: Colors.sky, edge: Colors.skyEdge, ink: '#1F4E7D' },
  { label: 'Ask for cover', icon: 'bell', bg: Colors.sun, edge: Colors.sunEdge, ink: '#614300' },
];

export default function ReviewScreen() {
  const { account, refresh } = useSession();
  const [refreshing, setRefreshing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [topic, setTopic] = useState<Topic | null>(null);
  const waitlisted = account?.school?.status === 'waitlist';

  /** The answer can arrive while they are away, so look again and move on when it has. */
  const check = useCallback(
    async (loud: boolean) => {
      try {
        const latest = await refresh();
        setProblem(null);
        const paths = landing(latest);
        if (paths[0] !== '/school/review') {
          haptics.success();
          land(paths);
        }
      } catch (error) {
        if (loud) setProblem(explain(error));
      }
    },
    [refresh]
  );

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') check(false);
    });
    return () => listener.remove();
  }, [check]);

  return (
    <Screen
      hero={<Hero scene={WateringScene} ratio={402 / 150} />}
      gap={22}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={Colors.leaf}
          colors={[Colors.leaf]}
          onRefresh={async () => {
            setRefreshing(true);
            await check(true);
            setRefreshing(false);
          }}
        />
      }
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button label="Set up my bench" onPress={() => setTopic({ title: 'Your bench opens soon', body: SOON })} />
        </>
      }>
      <View style={styles.heading}>
        <Text type="title" style={styles.center}>
          {waitlisted ? 'You are on the waitlist' : 'We are checking your school'}
        </Text>
        <Text type="lead" color="muted" style={styles.center}>
          {waitlisted
            ? `We are not in ${stateName(account?.school?.state) ?? 'your state'} yet. Your answers are saved.`
            : 'Usually 1 day. We will email you the answer.'}
        </Text>
      </View>

      <Card style={styles.progress}>
        <ProgressDots
          stops={[
            { label: 'You', icon: 'person', state: 'done' },
            { label: waitlisted ? 'Your state' : 'School', icon: 'school', state: 'now' },
            { label: 'Ready', icon: 'check', state: 'later' },
          ]}
        />
      </Card>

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
      <TextLink label="See my answers" onPress={() => router.push('/school/checklist')} />

      <NotReadySheet topic={topic} onClose={() => setTopic(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  heading: { gap: 6 },
  progress: { paddingVertical: 20, paddingHorizontal: 10 },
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
