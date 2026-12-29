import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, RefreshControl, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { AccountSheet } from '@/components/account-sheet';
import { FullBloom } from '@/components/full-bloom';
import { Checks } from '@/components/profile/checks';
import { ProfileGarden } from '@/components/profile/garden';
import { MyWeek } from '@/components/profile/my-week';
import { NewsCard } from '@/components/profile/news-card';
import { NextStepButton } from '@/components/profile/next-step';
import { PausedCard } from '@/components/profile/pause-part';
import { StandOut } from '@/components/profile/stand-out';
import { WeekQuestion } from '@/components/profile/still-right';
import { Problem } from '@/components/ui/notice';
import { Screen, type ScreenHandle } from '@/components/ui/screen';
import { Tabs } from '@/components/ui/tabs';
import { Colors } from '@/constants/theme';
import type { Account } from '@/lib/account';
import { explain } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { useMatches } from '@/lib/matches';
import { newsOf } from '@/lib/moments';
import { dayOf } from '@/lib/month';
import { markWelcomed, welcomed } from '@/lib/opening-seen';
import { nextStep, partsDone, scoreOf, type Part } from '@/lib/profile';
import { credentialState } from '@/lib/profile-options';
import { report } from '@/lib/report';
import { weekIsFresh } from '@/lib/schools';
import { firstName } from '@/lib/sub-options';
import { useMatchNews } from '@/lib/use-match-news';
import { useMoments } from '@/lib/use-moments';
import { useNow } from '@/lib/use-now';
import { useWatch } from '@/lib/use-watch';

type Tab = 'stand-out' | 'week' | 'checks';

/** Long enough for a sheet to leave and the page to be back at the top. */
const GARDEN_IN_VIEW = 550;

/** An approved sub's own page: how far along they are, the one next thing, and three tabs for the rest. */
export function MyProfile({ account }: { account: Account }) {
  // Someone can vouch and the team can check a card while the app is closed.
  const look = useWatch('/home');
  const { refresh: lookForInvites } = useMatches();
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
  const news = newsOf(playing);
  const invites = useMatchNews(profile.id);

  // Everything worth celebrating happens at the top.
  const celebrating = waiting.length > 0;
  useFocusEffect(
    useCallback(() => {
      if (celebrating) screen.current?.scrollToTop();
    }, [celebrating])
  );

  // The garden closes for a break and opens after it. They tapped further down, so they are brought to it first.
  const paused = !!sub.paused_at;
  const [shut, setShut] = useState(paused);
  useEffect(() => {
    if (shut === paused) return;
    screen.current?.scrollToTop();
    const timer = setTimeout(() => setShut(paused), GARDEN_IN_VIEW);
    return () => clearTimeout(timer);
  }, [shut, paused]);

  const now = useNow();
  const today = dayOf(new Date(now));
  const toFix = credentials.filter((one) => ['not_confirmed', 'expired'].includes(credentialState(one, today))).length;
  const step = nextStep(account, today);
  const name = firstName(profile.full_name);
  // A flower that is about to open keeps the butterfly until it has.
  const next = held[0] ?? (step.kind === 'part' ? step.part : step.kind === 'fix' ? 'credentials' : null);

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
      await Promise.all([look(), lookForInvites()]);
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
        gap={18}
        hero={
          <ProfileGarden
            title={biggest?.kind === 'strong' ? `Strong profile, ${name}!` : firstTime ? `You are in, ${name}!` : `Hi, ${name}`}
            score={scoreOf(open)}
            open={open}
            next={next}
            cheering={biggest?.kind === 'strong'}
            closed={shut}
            onPart={openPart}
            onAccount={() => setAsking(true)}
          />
        }
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={Colors.leaf} colors={[Colors.leaf]} onRefresh={pull} />}>
        {/* Someone is waiting for an answer, so this goes before anything they could still add. */}
        {invites.news.length > 0 && <NewsCard news={invites.news} moving={invites.moving} />}
        {/* On a break, coming back is the one next thing. */}
        {paused ? <PausedCard sub={sub} /> : <NextStepButton step={step} />}
        {problem && <Problem>{problem}</Problem>}
        {!paused && !weekIsFresh(sub, now) && tab !== 'week' && <WeekQuestion sub={sub} />}
        {news.length > 0 && <NewsCard news={news} moving={invites.moving ? null : (news.find(({ kind }) => kind === biggest?.kind)?.key ?? null)} />}
        <Tabs<Tab>
          tabs={[
            { value: 'stand-out', label: 'Stand out' },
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
          {tab === 'stand-out' && <StandOut account={account} done={done} toFix={toFix} step={step} />}
          {tab === 'week' && <MyWeek account={account} />}
          {tab === 'checks' && <Checks references={references} />}
        </Animated.View>
      </Screen>
      <AccountSheet open={asking} title={profile.full_name ?? 'My account'} onClose={() => setAsking(false)}>
        Your score is {scoreOf(open)} of 100. Only you see this.
      </AccountSheet>
      {biggest?.kind === 'standout' && (
        // Over everything, the tabs too.
        <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={finish}>
          <FullBloom title="Standout!" line={`Every part of your profile is in bloom, ${name}.`} onEnd={finish} />
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  tab: { gap: 14 },
});
