import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Modal, StyleSheet } from 'react-native';

import { BenchScene } from '@/components/art/bench-scene';
import { ContactCard } from '@/components/bench/contact-card';
import { DayBloom } from '@/components/bench/day-bloom';
import { FullBloom } from '@/components/full-bloom';
import { MatchGate } from '@/components/match/match-gate';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Hero, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { freeCounts, onBench, readyBench } from '@/lib/bench';
import { haptics } from '@/lib/haptics';
import { addressOf, profileOf, type Match } from '@/lib/match';
import { BENCH_KEYS, benchKey, benchMoment, type BenchMoment } from '@/lib/match-moments';
import { useMatches } from '@/lib/matches';
import { dayOf } from '@/lib/month';
import { markMomentsSeen, seenMoments } from '@/lib/moments-seen';
import { useSession } from '@/lib/session';
import { firstName } from '@/lib/sub-options';
import { DAYS } from '@/lib/week';

/** Lets the screen finish sliding in first. */
const SETTLE = 420;

/** The end of the road from an invite: the big moment, and then each other's name and number. */
export default function OnTheBench() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <MatchGate id={id}>
      {(match) => (match.status === 'bench' ? <Joined match={match} /> : <Redirect href={{ pathname: '/chat/[id]', params: { id } }} />)}
    </MatchGate>
  );
}

function Joined({ match }: { match: Match }) {
  const { account } = useSession();
  const { matches, see } = useMatches();
  const userId = account?.profile.id ?? '';
  const sub = profileOf(match);
  const school = match.school;
  const benches = onBench(matches ?? []);

  // Someone who is paused or needs a new check doesn't cover a day.
  const counts = sub ? freeCounts(readyBench(matches ?? [], dayOf(new Date()))).map(({ count }) => count) : undefined;
  const days = sub ? DAYS.map(({ value }) => value).filter((day) => sub.mornings.includes(day) || sub.afternoons.includes(day)) : match.days;
  // A gap that only this one filled.
  const filled = !!counts && counts.every((count) => count > 0) && DAYS.some(({ value }, i) => days.includes(value) && counts[i] === 1);

  // Decided once, as it opens. Coming back finds the finished picture.
  const [moment] = useState<BenchMoment | null>(() => {
    const seen = seenMoments(userId);
    return seen.includes(benchKey(match.id)) ? null : benchMoment(benches.length, filled, seen);
  });
  const big = moment === 'first' || moment === 'every_day';
  const [covering, setCovering] = useState(false);
  const name = firstName(sub?.name);
  const title = sub ? `${name} is on your bench` : 'You are on the bench!';

  useFocusEffect(
    useCallback(() => {
      see(match);
    }, [match, see])
  );
  useEffect(() => {
    if (!moment) return;
    const timer = setTimeout(() => {
      markMomentsSeen(userId, [
        { key: benchKey(match.id) },
        // The very first one can cover the whole week too. That is one celebration, not two.
        ...(big ? [{ key: BENCH_KEYS.first }] : []),
        ...(filled ? [{ key: BENCH_KEYS.every_day }] : []),
      ]);
      // The full bloom buzzes and speaks for itself.
      if (big) return setCovering(true);
      haptics.success();
      AccessibilityInfo.announceForAccessibility(title);
    }, SETTLE);
    return () => clearTimeout(timer);
  }, [moment, big, filled, match.id, title, userId]);

  const chat = () => router.dismissTo({ pathname: '/chat/[id]', params: { id: match.id } });
  const endCover = () => setCovering(false);

  return (
    <>
      <Screen
        gap={16}
        hero={<Hero scene={BenchScene} ratio={362 / 212} height={196} />}
        footer={<Button label={sub ? 'See my bench' : 'Go to my profile'} onPress={() => router.dismissTo('/home')} />}>
        <Text type="title" style={styles.title}>
          {title}
        </Text>
        <Card style={styles.week}>
          <Text type="strong" style={styles.center}>
            {sub ? (filled ? 'Every day is covered' : `${name} is free on these days`) : `${school?.name} picked you`}
          </Text>
          {/* Only the biggest moment moves. */}
          <DayBloom days={days} place={sub ? benches.indexOf(match) : 0} counts={counts} move={moment === 'one_more'} />
          <Text type="small" style={styles.center}>
            {sub ? 'How many subs are free each day now.' : 'The days they asked about.'}
          </Text>
        </Card>
        {sub ? (
          <ContactCard name={sub.name} phone={sub.phone} line="You can see each other's full name and number now." onMessage={chat} />
        ) : (
          <ContactCard
            name={school!.person}
            phone={school!.phone}
            address={addressOf(school!)}
            line={`When ${school!.name} needs someone, they call or write you. You can see each other's full name and number now.`}
            onMessage={chat}
          />
        )}
      </Screen>
      {covering && (
        <Modal transparent visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={endCover}>
          <FullBloom
            title={!sub ? 'You are on the bench!' : moment === 'first' ? 'Your first sub!' : 'Every day is covered!'}
            line={!sub ? `${school?.name} picked you.` : moment === 'first' ? `${name} is on your bench.` : `${name} filled the last gap.`}
            onEnd={endCover}
          />
        </Modal>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  title: { textAlign: 'center', fontSize: 32, lineHeight: 40 },
  center: { textAlign: 'center' },
  week: { gap: 12, zIndex: 1 },
});
