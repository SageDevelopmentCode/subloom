import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { FullBloom } from '@/components/full-bloom';
import { Checks } from '@/components/profile/checks';
import { ProfileGarden } from '@/components/profile/garden';
import { MyWeek } from '@/components/profile/my-week';
import { NewsCard } from '@/components/profile/news-card';
import { NextStepCard } from '@/components/profile/next-step';
import { StandOut } from '@/components/profile/stand-out';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { Screen, type ScreenHandle } from '@/components/ui/screen';
import { Sheet } from '@/components/ui/sheet';
import { Tabs } from '@/components/ui/tabs';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import type { Account } from '@/lib/account';
import { explain } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import type { Moment } from '@/lib/moments';
import { dayOf } from '@/lib/month';
import { markWelcomed, welcomed } from '@/lib/opening-seen';
import { nextStep, partsDone, scoreOf, type Part } from '@/lib/profile';
import { credentialState } from '@/lib/profile-options';
import { report } from '@/lib/report';
import { firstName } from '@/lib/sub-options';
import { useMoments } from '@/lib/use-moments';
import { useSignOut } from '@/lib/use-sign-out';
import { useWatch } from '@/lib/use-watch';

type Tab = 'stand-out' | 'week' | 'checks';

/** An approved sub's own page: how far along they are, the one next thing, and three tabs for the rest. */
export function MyProfile({ account }: { account: Account }) {
  // Someone can vouch and the team can check a card while the app is closed.
  const look = useWatch('/home');
  const screen = useRef<ScreenHandle>(null);
  const [tab, setTab] = useState<Tab>('stand-out');
  // The first tab is simply there. The others fade in when they are picked.
  const [moved, setMoved] = useState(false);
  // The tallest tab so far. A shorter one keeps that room, so the page never jumps under their finger.
  const [tallest, setTallest] = useState(0);
  const [asking, setAsking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { profile, references, credentials } = account;
  const sub = account.sub!;

  // The welcome is for the first look. Once they have been somewhere else this is just their profile.
  // Someone who already filled it in only has a new phone.
  const [firstTime, setFirstTime] = useState(() => !welcomed(profile.id) && partsDone(account).length === 1);
  useFocusEffect(useCallback(() => () => setFirstTime(false), []));
  useEffect(() => {
    markWelcomed(profile.id);
    if (firstTime) haptics.success();
  }, [firstTime, profile.id]);

  const { waiting, playing, biggest, finish } = useMoments(account);
  const held = waiting.flatMap((moment) => (moment.kind === 'part' ? moment.part : []));
  const done = partsDone(account);
  const open = done.filter((part) => !held.includes(part));
  const news = playing.filter((moment) => moment.kind === 'vouched' || moment.kind === 'checked');

  // Everything worth celebrating happens at the top.
  const celebrating = waiting.length > 0;
  useFocusEffect(
    useCallback(() => {
      if (celebrating) screen.current?.scrollToTop();
    }, [celebrating])
  );

  const today = dayOf(new Date());
  const toFix = credentials.filter((one) => ['not_confirmed', 'expired'].includes(credentialState(one, today))).length;
  const step = nextStep(account, today);
  const name = firstName(profile.full_name);

  function pick(next: Tab) {
    if (next === tab) return;
    setMoved(true);
    setTab(next);
  }

  function openPart(part: Part) {
    if (part === 'basics') pick('week');
    else router.push(`/profile/${part}`);
  }

  /** For pulling down. They asked, so say so when it doesn't work. */
  async function pull() {
    setRefreshing(true);
    try {
      await look();
      setProblem(null);
    } catch (error) {
      report(error, 'looking for news on their profile');
      setProblem(explain(error));
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <View style={styles.fill}>
      <Screen
        ref={screen}
        gap={16}
        hero={
          <ProfileGarden
            title={firstTime ? `You are in, ${name}!` : `Hi, ${name}`}
            score={scoreOf(open)}
            open={open}
            cheering={biggest?.kind === 'strong'}
            onPart={openPart}
            onAccount={() => setAsking(true)}
          />
        }
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={Colors.leaf} colors={[Colors.leaf]} onRefresh={pull} />}>
        <NextStepCard step={step} praise={biggest?.kind === 'strong' ? `Strong profile, ${name}!` : undefined} />
        {problem && <Problem>{problem}</Problem>}
        {news.map((moment) => (
          <News key={moment.key} moment={moment} moving={moment === biggest} />
        ))}
        <Tabs<Tab>
          tabs={[
            { value: 'stand-out', label: 'Stand out', alert: toFix > 0 ? `${toFix} to fix` : null },
            { value: 'week', label: 'My week' },
            { value: 'checks', label: 'Checks' },
          ]}
          selected={tab}
          onSelect={pick}
        />
        <Animated.View
          key={tab}
          entering={moved ? FadeIn.duration(180) : undefined}
          onLayout={(e) => setTallest(Math.max(tallest, Math.floor(e.nativeEvent.layout.height)))}
          style={[styles.tab, { minHeight: tallest }]}>
          {tab === 'stand-out' && <StandOut account={account} done={done} toFix={toFix} preview={step.kind !== 'done'} />}
          {tab === 'week' && <MyWeek sub={sub} />}
          {tab === 'checks' && <Checks references={references} />}
        </Animated.View>
      </Screen>
      <AccountSheet open={asking} name={profile.full_name} onClose={() => setAsking(false)} />
      {biggest?.kind === 'standout' && (
        <FullBloom title="Standout!" line={`Every part of your profile is in bloom, ${name}.`} onEnd={finish} />
      )}
    </View>
  );
}

function AccountSheet({ open, name, onClose }: { open: boolean; name: string | null; onClose: () => void }) {
  const { leaving, leave } = useSignOut();
  return (
    <Sheet open={open} title={name ?? 'My account'} onClose={onClose}>
      <Text type="lead" color="muted">
        You need a code from your email to sign in again.
      </Text>
      <Button kind="secondary" label="Sign out" busyLabel="Signing out" busy={leaving} onPress={leave} />
    </Sheet>
  );
}

function News({ moment, moving }: { moment: Moment; moving: boolean }) {
  if (moment.kind === 'vouched') {
    return (
      <NewsCard mark="bee" title={`${moment.name} vouched for you`} line={moment.title} moving={moving} onPress={() => router.push('/profile/experience')} />
    );
  }
  if (moment.kind === 'checked') {
    return (
      <NewsCard mark="check" title={`${moment.name} is checked`} line="It has a green check now" moving={moving} onPress={() => router.push('/profile/credentials')} />
    );
  }
  return null;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  tab: { gap: 14 },
});
