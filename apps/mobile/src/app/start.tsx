import { router } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SvgProps } from 'react-native-svg';

import { BenchScene } from '@/components/art/bench-scene';
import { FlowerLogo } from '@/components/art/flower-logo';
import { SchoolScene } from '@/components/art/school-scene';
import { TextLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { NotReadySheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Colors, Gutter, MaxFormWidth, Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { firstUnfinished } from '@/lib/questions';
import { waitingCode } from '@/lib/school-draft';
import { useSession } from '@/lib/session';
import { useSignOut } from '@/lib/use-sign-out';

const SUB_TOPIC = {
  title: 'Subs join soon',
  body: 'We are starting with schools. Sign-up for subs is not ready yet, so check back in a little while.',
};

export default function StartScreen() {
  const { session, account } = useSession();
  const { leaving, leave } = useSignOut();
  const insets = useSafeAreaInsets();
  const [topic, setTopic] = useState<typeof SUB_TOPIC | null>(null);

  function joinAsSchool() {
    if (session) return router.push(firstUnfinished(account)?.route ?? '/school/checklist');
    // They may have left to read the email with their code.
    router.push(waitingCode() ? '/school/account/code' : '/school/account/email');
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 6, paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View style={styles.header}>
        <FlowerLogo width={46} height={46} />
        <Text type="title">Which one are you?</Text>
      </View>
      <PathCard
        title="I run a school"
        scene={SchoolScene}
        color={Colors.sky}
        edge={Colors.skyEdge}
        onPress={joinAsSchool}
      />
      <PathCard
        title="I want to sub"
        scene={BenchScene}
        color={Colors.sunSoft}
        edge={Colors.sunSoftEdge}
        onPress={() => setTopic(SUB_TOPIC)}
      />
      {session ? (
        <View style={styles.signedIn}>
          <Text type="small" numberOfLines={1}>
            {session.user.email}
          </Text>
          <TextLink label="Use another email" busyLabel="One moment" busy={leaving} onPress={leave} />
        </View>
      ) : (
        <TextLink label="Sign in" onPress={() => router.push('/sign-in')} />
      )}
      <NotReadySheet topic={topic} onClose={() => setTopic(null)} />
    </View>
  );
}

type PathCardProps = {
  title: string;
  scene: (props: SvgProps) => ReactElement;
  color: string;
  edge: string;
  onPress: () => void;
};

function PathCard({ title, scene: Scene, color, edge, onPress }: PathCardProps) {
  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: color, borderColor: edge },
        pressed ? { transform: [{ translateY: 4 }] } : { boxShadow: `0 5px 0 ${edge}` },
      ]}>
      <View style={styles.clip}>
        <Scene width="100%" preserveAspectRatio="xMidYMax slice" style={styles.scene} />
        <View style={styles.cardTop}>
          <Text type="title" style={styles.cardTitle}>
            {title}
          </Text>
          <View style={styles.arrow}>
            <Icon name="forward" color={Colors.white} strokeWidth={2.6} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    width: '100%',
    maxWidth: MaxFormWidth,
    alignSelf: 'center',
    gap: 14,
    paddingHorizontal: Gutter,
    backgroundColor: Colors.cream,
  },
  header: { alignItems: 'center', gap: 6 },
  card: { flex: 1, borderWidth: 2, borderRadius: Radius.big },
  clip: { flex: 1, overflow: 'hidden', borderRadius: Radius.big - 2 },
  scene: { position: 'absolute', bottom: 0, width: '100%', aspectRatio: 362 / 212, maxHeight: '78%' },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 16,
    paddingHorizontal: 20,
  },
  cardTitle: { flex: 1 },
  arrow: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    backgroundColor: Colors.leaf,
  },
  signedIn: { alignItems: 'center' },
});
