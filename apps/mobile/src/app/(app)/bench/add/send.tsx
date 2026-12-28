import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { AnswerLine, AnswerRow } from '@/components/match/answer-row';
import { Card } from '@/components/ui/card';
import { QuestionScreen } from '@/components/ui/question';
import { Text } from '@/components/ui/text';
import { askToJoin } from '@/lib/bench-api';
import { KNOWS } from '@/lib/known';
import { useKnownDraft } from '@/lib/known-draft';
import { useMatchAction } from '@/lib/use-match-action';
import { dateWords } from '@/lib/when';

/** Everything they answered, before the email goes. Any line opens its question again. */
export default function AddSend() {
  const { name, email, first, knows, checked, check, onSent } = useKnownDraft();
  const { doing, problem, run } = useMatchAction();
  const known = KNOWS.find(({ value }) => value === knows);
  const ran = checked === 'yes' ? check.value() : null;

  async function send() {
    // Only when this page was opened by itself, with nothing answered yet.
    if (!knows || !checked) return router.dismissTo('/bench/add');
    const worked = await run('send', 'inviting someone a school knows', () => askToJoin({ name, email, knows, check: ran }));
    if (worked) onSent(first);
  }

  return (
    <QuestionScreen
      title="Ready to send?"
      lead={`We email ${first} for you. Tap a line to change it.`}
      gap={16}
      problem={problem}
      label="Send the invite"
      busyLabel="Sending"
      busy={doing === 'send'}
      smallPrint={
        <Text type="note" style={styles.center}>
          {first} has 30 days to answer.
        </Text>
      }
      onContinue={send}>
      <Card style={styles.card}>
        <AnswerRow icon="person" title={name.trim()} line={email.trim()} spoken={`Who you add: ${name.trim()}, ${email.trim()}`} to="/bench/add" />
        <AnswerLine />
        <AnswerRow icon={known?.icon ?? 'heart'} title={known?.label ?? 'Not answered'} line="How you know them" to="/bench/add/knows" />
        <AnswerLine />
        <AnswerRow
          icon="shield"
          title={ran ? `${ran.company.trim()}, ${dateWords(ran.finishedOn)}` : 'No check yet'}
          line={ran ? 'Background check' : 'You run it after they say yes'}
          spoken={ran ? undefined : 'Background check: not yet. You run it after they say yes.'}
          to="/bench/add/check"
        />
      </Card>
    </QuestionScreen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  card: { paddingVertical: 6, paddingHorizontal: 6 },
});
