import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';

import { DayGate } from '@/components/day/day-gate';
import { Facts, type Fact } from '@/components/day/facts';
import { Button } from '@/components/ui/button';
import { ChoiceRows } from '@/components/ui/choices';
import { Problem, SlimCallout } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { useDayAction, useDays, useDaysNow } from '@/lib/days';
import { answerMark } from '@/lib/days-api';
import { haptics } from '@/lib/haptics';
import { canAnswerMark, markAnswers, type Mark, type MarkAnswer } from '@/lib/on-shift';
import { dayInside, hoursWords, timeLeft, todayAt } from '@/lib/shifts';
import { useLargeText } from '@/lib/use-large-text';

/** A school says they did not come, or cancelled late. Their side comes before it counts. */
export default function YourSide() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { subDays, marks } = useDays();
  const now = useDaysNow();
  return <DayGate list={subDays && marks} id={id}>{(mark) => (canAnswerMark(mark, now) ? <Form mark={mark} now={now} /> : <Said mark={mark} now={now} />)}</DayGate>;
}

const saysWords = ({ kind, school, day, offset }: Mark, now: number) =>
  `${school} says you ${kind === 'no_show' ? 'did not come' : 'cancelled late for'} ${dayInside(day, todayAt(now, offset))}.`;

function Form({ mark, now }: { mark: Mark; now: number }) {
  const { doing, problem, run } = useDayAction();
  const screen = useRef<ScreenHandle>(null);
  const largeText = useLargeText();
  const [answer, setAnswer] = useState<MarkAnswer | null>(null);
  const [words, setWords] = useState('');
  const [tried, setTried] = useState(false);
  const needsWords = !!answer && answer !== 'right';
  const missing = needsWords && !words.trim();
  async function send() {
    setTried(true);
    if (!answer) return;
    if (missing) return screen.current?.reveal('words', 'Say it in a few words.');
    if (await run('send', 'giving their side of a day', () => answerMark(mark.id, answer, words.trim()))) haptics.success();
  }
  const left = timeLeft(mark.answer_by!, now);
  const thin = (
    <SlimCallout icon="clock" end={left} spoken={`It does not count yet. ${left} to answer.`}>
      It does not count yet
    </SlimCallout>
  );
  return (
    <Screen
      ref={screen}
      gap={14}
      header={<PlainHeader title={mark.kind === 'no_show' ? 'Were you there?' : 'What happened?'} back="/days" />}
      smallPrint={!largeText && thin}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button label="Send my side" busyLabel="Sending" busy={doing === 'send'} disabled={!answer} onPress={send} />
        </>
      }>
      <Text type="lead">{`${saysWords(mark, now)} You were booked ${hoursWords(mark)}.`}</Text>
      <ChoiceRows options={markAnswers(mark.kind)} selected={answer} onPress={setAnswer} />
      {needsWords && (
        <TextField
          name="words"
          label="In a few words"
          placeholder={answer === 'was_there' ? 'Who saw you there?' : 'When, and how?'}
          value={words}
          onChangeText={setWords}
          error={tried && missing ? 'Say it in a few words.' : null}
          multiline
          maxLength={500}
        />
      )}
      {largeText && thin}
    </Screen>
  );
}

function Said({ mark, now }: { mark: Mark; now: number }) {
  const fact: Fact = mark.with_team
    ? { icon: 'shield', tint: 2, title: 'Our team is looking at both sides', line: 'We tell you what we find. It does not count until then' }
    : mark.settled === 'sub'
      ? { icon: 'check', tint: 4, title: 'It does not count', line: 'We looked at both sides, and nothing is on your record' }
      : mark.counts
        ? { icon: 'flag', tint: 1, title: 'It is on your record', line: `Only ${mark.school} and our team see it` }
        : { icon: 'check', tint: 4, title: 'It does not count', line: 'There is nothing to do' };
  return (
    <Screen gap={14} header={<PlainHeader title="Your side" back="/days" />}>
      <Text type="lead">{saysWords(mark, now)}</Text>
      <Facts facts={[fact]} />
    </Screen>
  );
}
