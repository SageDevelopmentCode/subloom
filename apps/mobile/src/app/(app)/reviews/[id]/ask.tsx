import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';

import { ReviewGate } from '@/components/reviews/review-gate';
import { Button } from '@/components/ui/button';
import { ChoiceRows } from '@/components/ui/choices';
import { Note, Problem, SlimCallout } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { useDays, useDaysNow } from '@/lib/days';
import { askAboutReview } from '@/lib/days-api';
import { explainBriefly, isOffline } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { report } from '@/lib/report';
import { standingOf, WORDS_MAX, wrongOptions, type MyReview, type WrongFact } from '@/lib/reviews';
import { clearDraft, useDraft } from '@/lib/school-draft';
import { toggle } from '@/lib/sub-options';
import { useIsHeld } from '@/lib/use-held';
import { useLargeText } from '@/lib/use-large-text';

/** What is wrong in this review. One page, and a few words only if they want. */
export default function AskAboutReview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const now = useDaysNow(30_000);
  const held = useIsHeld();
  return (
    <ReviewGate id={id}>
      {(review) =>
        standingOf(review, now) === 'open' && !held ? (
          <Form review={review} />
        ) : (
          <Screen gap={14} header={<PlainHeader title="Ask us to look" back="/reviews" />} footer={<Button label="See the review" onPress={() => router.replace({ pathname: '/reviews/[id]', params: { id } })} />}>
            <Text type="lead">{held ? 'You can ask us once you are back. You lose no time.' : standingOf(review, now) === 'quiet' ? 'The time to ask about this review is over.' : 'You asked us about this review already.'}</Text>
          </Screen>
        )
      }
    </ReviewGate>
  );
}

type Draft = { wrong: WrongFact[]; words: string };

function Form({ review: { id, tags } }: { review: MyReview }) {
  const { refresh } = useDays();
  const screen = useRef<ScreenHandle>(null);
  const largeText = useLargeText();
  // Stays on this phone until it is sent, also when the app closes.
  const draft = `safety:review-${id}` as const;
  const [{ wrong, words }, change] = useDraft<Draft>(draft, { wrong: [], words: '' });
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const [problem, setProblem] = useState<string | null>(null);
  const needsWords = wrong.includes('other');
  const missing = needsWords && !words.trim();

  async function send() {
    setTried(true);
    if (missing) return screen.current?.reveal('words', 'Say it in a few words.');
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setProblem(null);
    try {
      await askAboutReview(id, wrong, words.trim());
      clearDraft(draft);
      // eslint-disable-next-line no-restricted-syntax -- refresh reports it, and this is sent.
      await refresh().catch(() => {});
      haptics.success();
      router.replace({ pathname: '/reviews/[id]', params: { id, sent: '1' } });
    } catch (error) {
      report(error, 'asking our team to look at a review');
      haptics.error();
      setProblem(isOffline(error) ? 'No connection, so this is not sent yet. It is saved on this phone.' : explainBriefly(error));
      busy.current = false;
      setSending(false);
    }
  }

  const thin = (
    <SlimCallout icon="lock" end="Answer in 3 days" spoken="We never tell the school that you asked. We answer within 3 days.">
      We never say you asked
    </SlimCallout>
  );
  return (
    <Screen
      ref={screen}
      gap={14}
      header={<PlainHeader title="What is wrong?" back="/reviews" />}
      smallPrint={!largeText && thin}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button label="Send to our team" busyLabel="Sending" busy={sending} disabled={wrong.length === 0} onPress={send} />
        </>
      }>
      <Text type="lead">We check the facts. A low rating alone stays.</Text>
      <ChoiceRows options={wrongOptions(tags)} selected={wrong} onPress={(value) => change({ wrong: toggle(wrong, value) })} />
      {tags?.includes('hard_time') && <Note icon="smile">{'We can\'t check "Hard time with kids".'}</Note>}
      {wrong.length > 0 && (
        <TextField
          name="words"
          label="In a few words"
          aside={needsWords ? undefined : 'Optional'}
          placeholder="What happened that day?"
          value={words}
          onChangeText={(next) => change({ words: next })}
          error={tried && missing ? 'Say it in a few words.' : null}
          multiline
          maxLength={WORDS_MAX}
        />
      )}
      {largeText && thin}
    </Screen>
  );
}
