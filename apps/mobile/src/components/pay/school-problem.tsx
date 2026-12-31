import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { spanWords } from '@/lib/on-shift';
import { endedLine, openProblem, owedOf, problemLine, workedWords, type DayPay } from '@/lib/pay';
import { answerPayProblem } from '@/lib/pay-api';
import { usePayAction } from '@/lib/pays';
import { moneyWords, payCents } from '@/lib/rate';
import { dateWords } from '@/lib/shifts';
import { soft } from '@/lib/soft';
import { firstName } from '@/lib/sub-options';

const YOU = { paid: 'You said it was paid', reply: 'You answered', team: 'You asked our team to look' };

/** A sub has a question about a day. What they say, and the ways to put it right. */
export function SchoolAnswers({ day }: { day: DayPay }) {
  const { doing, problem: failed, run } = usePayAction();
  const screen = useRef<ScreenHandle>(null);
  const [writing, setWriting] = useState(false);
  const [words, setWords] = useState('');
  const [tried, setTried] = useState(false);
  const problem = day.problem!;
  const open = openProblem(day);
  const name = firstName(day.name);
  const owed = owedOf(day);
  const { kind, real_in: from, real_out: to, school_answer: answer } = problem;
  const hours = kind === 'hours' && from && to && day.shift_id ? { from, to } : null;
  const payment = day.payments.find(({ id }) => id === problem.payment_id);
  // The school says it was paid after all, unless that is what the sub is looking at right now.
  const canSayPaid = !!payment && payment.status !== 'marked' && owed > 0 && answer !== 'paid';

  async function send(what: 'use_hours' | 'paid' | 'reply' | 'team', place: string) {
    if (what === 'reply' && !words.trim()) {
      setTried(true);
      return screen.current?.reveal('words', 'Write your answer.');
    }
    if (!(await run(what, place, () => answerPayProblem(problem.id, what, words.trim())))) return;
    haptics.success();
    setWriting(false);
    setWords('');
  }

  const footer = !open ? (
    <Button label="Done" onPress={() => router.dismissTo('/pay')} />
  ) : (
    <>
      {failed && <Problem>{failed}</Problem>}
      {writing ? (
        <>
          <Button label={`Send to ${name}`} busyLabel="Sending" busy={doing === 'reply'} onPress={() => send('reply', 'answering a pay problem')} />
          <TextLink label="Go back" disabled={!!doing} onPress={() => setWriting(false)} />
        </>
      ) : (
        <>
          {hours && <Button label={`Use ${name}'s hours`} busyLabel="Saving" busy={doing === 'use_hours'} disabled={!!doing} onPress={() => send('use_hours', 'using the hours of a sub')} />}
          {!hours && owed > 0 && <Button label={day.paid_cents > 0 ? `Pay the rest, ${moneyWords(owed)}` : `Pay ${name}, ${moneyWords(owed)}`} disabled={!!doing} onPress={() => router.push({ pathname: '/pay/mark', params: { day: day.id } })} />}
          {canSayPaid && !hours && <Button kind="secondary" label="It was paid" busyLabel="Sending" busy={doing === 'paid'} disabled={!!doing} onPress={() => send('paid', 'saying that a day was paid')} />}
          <Button kind={hours || owed > 0 ? 'secondary' : 'primary'} label={`Answer ${name}`} disabled={!!doing} onPress={() => setWriting(true)} />
          {answer !== 'team' && <TextLink label="Ask our team to look" busyLabel="Asking" busy={doing === 'team'} disabled={!!doing} onPress={() => send('team', 'asking the team about pay')} />}
        </>
      )}
    </>
  );

  const now = { from: day.came_in, to: day.went_out };
  return (
    <Screen ref={screen} gap={18} header={<PlainHeader title={open ? `Pay for ${dateWords(day.day)}` : 'Settled'} back="/pay" />} footer={footer}>
      <Text type="lead" color="muted">
        {`${open ? '' : `${dateWords(day.day)} · `}${moneyWords(day.cents)} · ${workedWords(day)}`}
      </Text>
      <Card style={styles.sides}>
        {hours && open ? (
          <>
            <Side who={name} title={spanWords(hours, day.offset)} line={moneyWords(payCents(day.rate, (Date.parse(hours.to) - Date.parse(hours.from)) / 60_000))} words={problem.words} />
            <Side after who="Agreed before" title={spanWords(now, day.offset)} line={moneyWords(day.cents)} />
          </>
        ) : (
          <Side who={`${name} says`} title={problemLine(problem, day.name)} line={payment && payment.said_cents !== payment.cents ? `You marked ${moneyWords(payment.said_cents)}` : null} words={problem.words} />
        )}
        {answer && <Side after who="You" title={YOU[answer]} words={problem.school_words} />}
        {!open && <Side after who="How it ended" title={problem.ended_by === 'school' ? 'You used the new hours' : problem.ended_by === 'sub' ? `${name} says it is fixed` : endedLine(problem)} />}
      </Card>
      {writing && (
        <Animated.View entering={soft(FadeIn.duration(180))}>
          <TextField name="words" label={`Your answer to ${name}`} placeholder="I put the check in the mail on Monday" value={words} onChangeText={setWords} error={tried && !words.trim() ? 'Write your answer.' : null} multiline maxLength={500} autoFocus />
        </Animated.View>
      )}
      {open && <Note icon={answer && answer !== 'team' ? 'clock' : 'shield'}>{answer === 'team' ? 'Our team looks at both sides. We tell you when it is settled.' : answer ? `${name} looks at it next.` : "Can't agree? Our team sees this and helps."}</Note>}
    </Screen>
  );
}

function Side({ who, title, line, words, after }: { who: string; title: string; line?: string | null; words?: string | null; after?: boolean }) {
  return (
    <View accessible style={after && styles.line}>
      <Text type="note">{who}</Text>
      <Text type="big">{title}</Text>
      {!!line && (
        <Text type="body" color="muted">
          {line}
        </Text>
      )}
      {!!words && <Text type="lead">{`“${words}”`}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  sides: { gap: 12 },
  line: { paddingTop: 11, borderTopWidth: 1, borderTopColor: Colors.lineSoft },
});
