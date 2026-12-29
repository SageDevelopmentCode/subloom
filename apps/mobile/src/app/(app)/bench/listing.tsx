import { Redirect, router, useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { CardGarden } from '@/components/art/card-garden';
import { PetalBurst } from '@/components/art/petals';
import { WelcomeSign } from '@/components/art/welcome-sign';
import { DayChips } from '@/components/find/day-chips';
import { SchoolResult } from '@/components/schools/school-result';
import { EmptyResult } from '@/components/sub-result';
import { Button } from '@/components/ui/button';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Radius } from '@/constants/theme';
import type { School } from '@/lib/account';
import { daysToFill, readyBench } from '@/lib/bench';
import { explainBriefly } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import type { Match } from '@/lib/match';
import { useMatches } from '@/lib/matches';
import { dayOf } from '@/lib/month';
import type { Opening } from '@/lib/schools';
import { saveOpening } from '@/lib/schools-api';
import { useSession } from '@/lib/session';
import { useMatchAction } from '@/lib/use-match-action';
import { DAYS, type Day } from '@/lib/week';

/** Long enough to see the sign come up, short enough not to wait for it. */
const LOOK = 1500;
const CHECK = 420;

/** A school lets subs find it, for the days it needs. */
export default function Listing() {
  const { account } = useSession();
  const { matches, opening, loadError } = useMatches();
  if (account && !account.school) return <Redirect href="/home" />;
  // The days come from the bench, so not before we know it.
  if (!account?.school || !matches) {
    return (
      <Screen header={<PlainHeader title="Let subs find us" back="/home" />}>
        {loadError ? <Problem>{explainBriefly(loadError)}</Problem> : <EmptyResult opacity={1} />}
      </Screen>
    );
  }
  return <Form school={account.school} matches={matches} opening={opening} />;
}

function Form({ school, matches, opening }: { school: School; matches: readonly Match[]; opening: Opening | null }) {
  const { doing, problem, run } = useMatchAction();
  const navigation = useNavigation();
  const [days, setDays] = useState<Day[]>(() => opening?.days ?? daysToFill(readyBench(matches, dayOf(new Date()))));
  const [missing, setMissing] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  // Not what the server says now, so the page doesn't change while the button still says what it did.
  const [wasOn] = useState(!!opening?.is_on);
  const [up, setUp] = useState(wasOn);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(leaving.current), []);
  const changed = opening?.days.join() !== inOrder(days).join();

  async function save(on: boolean) {
    if (on && days.length === 0) {
      setMissing(true);
      haptics.error();
      return AccessibilityInfo.announceForAccessibility('Pick at least one day.');
    }
    const next = { days: on ? inOrder(days) : (opening?.days ?? inOrder(days)), is_on: on };
    if (!(await run(on ? 'on' : 'off', on ? 'letting subs find a school' : 'hiding a school from subs', () => saveOpening(next)))) return;
    const words = !on ? 'Subs can no longer find you' : wasOn ? 'Saved' : 'Subs can find you now';
    setDone(on ? (wasOn ? 'Saved' : 'You are listed') : 'Turned off');
    setUp(on);
    haptics.success();
    AccessibilityInfo.announceForAccessibility(words);
    leaving.current = setTimeout(() => navigation.isFocused() && router.back(), on && !wasOn ? LOOK : CHECK);
  }

  return (
    <Screen
      gap={18}
      header={<PlainHeader title="Let subs find us" back="/home" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          {(!wasOn || changed || done) && (
            <Button label={wasOn ? 'Save' : 'Let subs find us'} busyLabel="One moment" busy={doing === 'on'} done={done} disabled={doing === 'off'} onPress={() => save(true)} />
          )}
          {wasOn && !done && <Button kind="secondary" label="Stop showing us" hint="Requests that are waiting stay" busyLabel="One moment" busy={doing === 'off'} disabled={doing === 'on'} onPress={() => save(false)} />}
        </>
      }>
      <SignScene up={up} move={up && !wasOn} />
      <Text type="lead">Subs near you see that you are looking, and can ask to join your bench. You say yes or no.</Text>
      <View style={styles.part}>
        <Text type="strong" accessibilityRole="header">
          Which days do you need?
        </Text>
        <DayChips
          selected={days}
          onChange={(next) => {
            setMissing(false);
            setDays(next);
          }}
        />
        {missing ? <Problem>Pick at least one day.</Problem> : !opening && days.length > 0 && <Text type="note">We picked the days your bench is short on.</Text>}
      </View>
      <View style={styles.part}>
        <Text type="strong" accessibilityRole="header">
          What subs see
        </Text>
        <SchoolResult
          school={{
            id: school.id,
            name: school.name ?? 'Your school',
            city: school.city,
            miles: null,
            age_min: school.age_min,
            age_max: school.age_max,
            kid_count: school.kid_count,
            teaching_styles: school.teaching_styles,
            needs: inOrder(days),
            ask_again_at: null,
          }}
          week={{ mornings: DAYS.map(({ value }) => value), afternoons: [] }}
          state={{ kind: 'ask', days }}
          now={0}
        />
        <Note icon="lock">Never your address, your name or your number.</Note>
      </View>
    </Screen>
  );
}

/** Always Monday first, however they were tapped. */
const inOrder = (days: readonly Day[]) => DAYS.map(({ value }) => value).filter((day) => days.includes(day));

const SIGN = 118;

/** The sign grows out of the grass once subs can find them. */
function SignScene({ up, move }: { up: boolean; move: boolean }) {
  const still = useReducedMotion();
  const stands = useSharedValue(up ? 1 : 0);
  useEffect(() => {
    const target = up ? 1 : 0;
    if (stands.get() === target) return;
    stands.set(still ? target : withTiming(target, up ? { duration: 640, easing: Easing.out(Easing.back(1.9)) } : { duration: 260, easing: Easing.in(Easing.cubic) }));
  }, [stands, up, still]);
  const sign = useAnimatedStyle(() => ({ opacity: stands.get() < 0.02 ? 0 : 1, transform: [{ scaleX: 0.7 + 0.3 * stands.get() }, { scaleY: Math.max(stands.get(), 0.01) }] }));
  return (
    <View style={styles.sky} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <CardGarden width="100%" height="100%" />
      <Animated.View style={[styles.sign, sign]}>
        <WelcomeSign width={SIGN} />
      </Animated.View>
      {move && <PetalBurst count={10} spread={0.65} from={{ x: 178, y: 78 }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  part: { gap: 11 },
  sky: { height: 168, overflow: 'hidden', borderRadius: Radius.big, backgroundColor: '#C3E4F6' },
  sign: { position: 'absolute', left: '50%', marginLeft: -SIGN / 2, bottom: 18, transformOrigin: 'bottom' },
});
