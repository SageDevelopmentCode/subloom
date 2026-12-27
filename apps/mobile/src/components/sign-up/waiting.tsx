import { router } from 'expo-router';
import { useCallback, useEffect, useState, type PropsWithChildren, type ReactNode } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { WateringScene } from '@/components/art/watering-scene';
import { SentMoment } from '@/components/sign-up/sent-moment';
import { TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { IconName } from '@/components/ui/icon';
import { Problem } from '@/components/ui/notice';
import { ProgressDots } from '@/components/ui/progress-dots';
import { Hero, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { signUpOf, type Side } from '@/lib/account';
import { explain } from '@/lib/errors';
import { clearSent, justSent } from '@/lib/just-sent';
import { report } from '@/lib/report';
import { useSession } from '@/lib/session';
import { firstName } from '@/lib/sub-options';
import { useWatch } from '@/lib/use-watch';

type WaitingScreenProps = PropsWithChildren<{
  side: Side;
  title: string;
  lead: string;
  /** What is being checked, between "You" and "Ready". */
  checking: { label: string; icon: IconName };
  /** A main button, when there is something to do. */
  action?: ReactNode;
}>;

/** Between sending and the answer. It moves on by itself once the team has decided. */
export function WaitingScreen({ side, title, lead, checking, action, children }: WaitingScreenProps) {
  const { account } = useSession();
  const look = useWatch(`/${side}/review`);
  const [refreshing, setRefreshing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Read once, then cleared, so it plays for this send only.
  const [celebrating, setCelebrating] = useState(justSent);
  useEffect(clearSent, []);
  const celebrated = useCallback(() => setCelebrating(false), []);
  const waitlisted = signUpOf(account)?.status === 'waitlist';
  const name = firstName(account?.profile.full_name);
  const thanks = name ? `Thank you, ${name}.` : 'Thank you.';

  /** For pulling down. They asked, so say so when it doesn't work. */
  async function pull() {
    setRefreshing(true);
    try {
      await look();
      setProblem(null);
    } catch (error) {
      report(error, 'checking for an answer');
      setProblem(explain(error));
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <View style={styles.fill}>
      <Screen
        hero={<Hero scene={WateringScene} ratio={402 / 150} />}
        gap={22}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={Colors.leaf}
            colors={[Colors.leaf]}
            onRefresh={pull}
          />
        }
        footer={
          (problem || action) && (
            <>
              {problem && <Problem>{problem}</Problem>}
              {action}
            </>
          )
        }>
        <View style={styles.heading}>
          <Text type="title" style={styles.center}>
            {title}
          </Text>
          <Text type="lead" color="muted" style={styles.center}>
            {lead}
          </Text>
        </View>

        <Card style={styles.progress}>
          <ProgressDots
            stops={[
              { label: 'You', icon: 'person', state: 'done' },
              { ...checking, state: 'now' },
              { label: 'Ready', icon: 'check', state: 'later' },
            ]}
          />
        </Card>

        {children}
        <TextLink label="See my answers" onPress={() => router.push(`/${side}/checklist`)} />
      </Screen>
      {celebrating && (
        <SentMoment
          title={waitlisted ? 'You are on the list!' : 'Sent!'}
          line={waitlisted ? thanks : `${thanks} We take it from here.`}
          onEnd={celebrated}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  heading: { gap: 6 },
  progress: { paddingVertical: 20, paddingHorizontal: 10 },
});
