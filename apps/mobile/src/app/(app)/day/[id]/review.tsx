import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ConfirmSheet } from '@/components/day/confirm-sheet';
import { DayGate } from '@/components/day/day-gate';
import { canPay, usePayOf } from '@/components/pay/day-pay-row';
import { Button } from '@/components/ui/button';
import { ChoiceChips, Segmented } from '@/components/ui/choices';
import { Problem, SlimCallout } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { PickStars } from '@/components/ui/stars';
import { Text } from '@/components/ui/text';
import { pauseSub } from '@/lib/bench-api';
import { useDayAction, useDays, useDaysNow } from '@/lib/days';
import { rateSchool, rateSub } from '@/lib/days-api';
import { haptics } from '@/lib/haptics';
import { useMatches } from '@/lib/matches';
import { ANSWERS, isLow, QUESTIONS, WENT_WELL, WENT_WRONG, type SchoolAnswer, type SchoolQuestion, type SubTag } from '@/lib/on-shift';
import { useSession } from '@/lib/session';
import { dayInside, hoursWords, todayAt, type SchoolDay, type SubDay } from '@/lib/shifts';
import { soft } from '@/lib/soft';
import { firstName } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';

/** How the day was, from either side. It takes ten seconds, and both show at the same time. */
export default function ReviewDay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { account } = useSession();
  const { schoolDays, subDays } = useDays();
  // Sending it closes the day's reviews, while this page still has something to say.
  const [sent, setSent] = useState(false);
  const back = <Redirect href={{ pathname: '/day/[id]', params: { id } }} />;
  if (account?.profile.role === 'school') {
    return <DayGate list={schoolDays} id={id}>{(day) => (sent || (day.can_review && !day.review) ? <OfSub day={day} onSent={() => setSent(true)} /> : back)}</DayGate>;
  }
  return <DayGate list={subDays} id={id}>{(day) => (sent || (day.can_review && !day.review) ? <OfSchool day={day} onSent={() => setSent(true)} /> : back)}</DayGate>;
}

const AGAIN = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'Not again' },
] as const;
type Again = (typeof AGAIN)[number]['value'];

const toDay = (id: string) => router.dismissTo({ pathname: '/day/[id]', params: { id } });
/** Long enough to read "Thank you". */
const THANKS = 620;

/** At the end of the page when the text is large, as it would fill the space above the button. */
function WhenItShows() {
  return (
    <SlimCallout icon="heart" end="Or in 7 days" spoken="Reviews show once both are in, or after 7 days.">
      Shows once both are in
    </SlimCallout>
  );
}

function Footer({ problem, busy, done, ready, onPost }: { problem: string | null; busy: boolean; done: boolean; ready: boolean; onPost: () => void }) {
  const largeText = useLargeText();
  return (
    <>
      {problem && <Problem>{problem}</Problem>}
      {!largeText && <WhenItShows />}
      <Button label="Post" busyLabel="Posting" busy={busy} done={done ? 'Thank you' : null} disabled={!ready} onPress={onPost} />
    </>
  );
}

function OfSub({ day, onSent }: { day: SchoolDay; onSent: () => void }) {
  const { doing, problem, run } = useDayAction();
  const { refresh, matches } = useMatches();
  const owed = usePayOf(day.id);
  const now = useDaysNow();
  const largeText = useLargeText();
  const [stars, setStars] = useState(0);
  const [picked, setPicked] = useState<Again | null>(null);
  const [tags, setTags] = useState<SubTag[]>([]);
  const [done, setDone] = useState(false);
  const [asking, setAsking] = useState(false);
  const name = firstName(day.name ?? 'your sub');
  const low = isLow(stars);
  // It follows the stars until they say so themselves.
  const again = picked ?? (low ? 'no' : 'yes');
  const match = matches?.find(({ id }) => id === day.match_id);
  const canPause = match?.status === 'bench' && !match.bench?.paused_at;

  function pick(count: number) {
    // The other list has other words.
    if (stars === 0 || isLow(count) !== low) setTags([]);
    setStars(count);
  }
  async function post() {
    onSent();
    if (!(await run('post', 'reviewing a sub', () => rateSub(day.id, stars, again === 'yes', tags)))) return;
    setDone(true);
    // Quiet for a hard day.
    if (low) haptics.press();
    else haptics.success();
    if (again === 'no' && canPause) setAsking(true);
    else setTimeout(onward, THANKS);
  }
  /** The hours are agreed and they said how it was. What is left is paying. */
  const onward = () => (canPay(owed) ? router.replace({ pathname: '/pay/mark', params: { day: owed.id } }) : toDay(day.id));
  async function pause() {
    if (
      await run('pause', 'pausing a sub after a review', async () => {
        await pauseSub(day.match_id!, true);
        await refresh();
      })
    ) {
      setAsking(false);
      onward();
    }
  }

  return (
    <Screen gap={18} header={<PlainHeader title={`How was ${name}?`} back="/days" />} footer={<Footer problem={asking ? null : problem} busy={doing === 'post'} done={done} ready={stars > 0} onPost={post} />}>
      <Text type="lead" color="muted">{`${day.teacher.room ?? day.teacher.name}, ${dayInside(day.day, todayAt(now, day.offset))}`}</Text>
      <PickStars count={stars} onPick={pick} />
      {stars > 0 && (
        <Animated.View entering={soft(FadeInDown.duration(240))} style={styles.more}>
          <View style={styles.part}>
            <Text type="strong">{`Ask ${name} again?`}</Text>
            <Segmented options={AGAIN} selected={again} onPress={setPicked} />
          </View>
          <View style={styles.part}>
            <Text type="strong">{low ? 'What went wrong?' : 'What went well?'}</Text>
            <ChoiceChips options={low ? WENT_WRONG : WENT_WELL} selected={tags} onPress={(tag) => setTags((all) => (all.includes(tag) ? all.filter((one) => one !== tag) : [...all, tag]))} />
          </View>
        </Animated.View>
      )}
      {largeText && <WhenItShows />}
      <ConfirmSheet
        open={asking}
        title={`Pause ${name}?`}
        line="We stop asking them, only for your school. They stay on your bench, and you can undo it there."
        yes={`Pause ${name}`}
        no="Not now"
        busy={doing === 'pause'}
        problem={problem}
        onYes={pause}
        onClose={() => {
          setAsking(false);
          onward();
        }}
      />
    </Screen>
  );
}

function OfSchool({ day, onSent }: { day: SubDay; onSent: () => void }) {
  const { doing, problem, run } = useDayAction();
  const now = useDaysNow();
  const largeText = useLargeText();
  const [answers, setAnswers] = useState<Partial<Record<SchoolQuestion, SchoolAnswer>>>({});
  const [again, setAgain] = useState<Again | null>(null);
  const [done, setDone] = useState(false);
  const all = QUESTIONS.every(({ value }) => answers[value]);
  async function post() {
    onSent();
    if (!(await run('post', 'reviewing a school', () => rateSchool(day.id, answers as Record<SchoolQuestion, SchoolAnswer>, again === 'yes')))) return;
    haptics.success();
    setDone(true);
    setTimeout(() => toDay(day.id), THANKS);
  }
  return (
    <Screen gap={14} header={<PlainHeader title="How was the school?" back="/days" />} footer={<Footer problem={problem} busy={doing === 'post'} done={done} ready={all && !!again} onPost={post} />}>
      <Text type="lead" color="muted">{`${day.school}, ${dayInside(day.day, todayAt(now, day.offset))}, ${hoursWords(day)}`}</Text>
      {QUESTIONS.map(({ value, label }) => (
        <View key={value} style={styles.part}>
          <Text type="strong">{label}</Text>
          <Segmented options={ANSWERS} selected={answers[value] ?? null} onPress={(answer) => setAnswers((before) => ({ ...before, [value]: answer }))} />
        </View>
      ))}
      <View style={styles.part}>
        <Text type="strong">Would you go back?</Text>
        <Segmented options={AGAIN} selected={again} onPress={setAgain} />
      </View>
      {largeText && <WhenItShows />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  more: { gap: 18 },
  part: { gap: 7 },
});
