import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { BentFlower, STANDS } from '@/components/art/bent-flower';
import { WateredBud } from '@/components/art/watered-bud';
import { ReviewCard } from '@/components/day/review-card';
import { ReviewFoot } from '@/components/reviews/review-foot';
import { ReviewGate } from '@/components/reviews/review-gate';
import { Steps } from '@/components/safety/steps';
import { Button } from '@/components/ui/button';
import { Callout, Note, SlimCallout } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useDays, useDaysNow } from '@/lib/days';
import { haptics } from '@/lib/haptics';
import { markMomentsSeen, seenMoments } from '@/lib/moments-seen';
import { isLow } from '@/lib/on-shift';
import { answerKey, askSteps, endWords, reviewIsLate, standingOf, takenWords, type MyReview } from '@/lib/reviews';
import { useSession } from '@/lib/session';
import { dateWords } from '@/lib/shifts';

/** One review: what it says, where our look at it is, or how that ended. Alerts open this. */
export default function OneReview() {
  const { id, sent } = useLocalSearchParams<{ id: string; sent?: string }>();
  const now = useDaysNow(30_000);
  return (
    <ReviewGate id={id}>
      {(review) => {
        const standing = standingOf(review, now);
        if (standing === 'asked') return <Waiting review={review} now={now} sent={!!sent} />;
        // Another answer is another page, so its moment starts fresh.
        if (standing === 'removed' || standing === 'stays' || standing === 'gone') return <Answered key={standing} review={review} now={now} />;
        return <Reading review={review} />;
      }}
    </ReviewGate>
  );
}

const leave = () => (router.canGoBack() ? router.back() : router.replace('/reviews'));
const shown = ({ stars, tags }: MyReview) => (stars ? { stars, tags } : null);

function Reading({ review }: { review: MyReview }) {
  return (
    <Screen gap={12} header={<PlainHeader title={dateWords(review.day)} back="/reviews" />}>
      <ReviewCard mine={null} theirs={shown(review)} who={review.who} />
      {isLow(review.stars ?? 5) && <Note icon="leaf">Your next shifts count too.</Note>}
      <ReviewFoot id={review.id} here />
    </Screen>
  );
}

function Waiting({ review, now, sent }: { review: MyReview; now: number; sent: boolean }) {
  const told = useRef(false);
  useEffect(() => {
    if (!sent || told.current) return;
    told.current = true;
    AccessibilityInfo.announceForAccessibility('We got it. A person on our team looks.');
  }, [sent]);
  return (
    <Screen gap={14} hero={<WateredBud waters={sent} />} bar={{ title: 'Your review', back: '/reviews' }} footer={<Button label="Done" onPress={leave} />}>
      <View style={styles.heading}>
        <Text type="title" style={styles.center}>
          {sent ? 'We got it' : 'We are looking'}
        </Text>
        <Text type="lead" color="muted" style={styles.center}>
          You can close the app. We let you know.
        </Text>
      </View>
      {reviewIsLate(review, now) && <Callout icon="clock">This takes longer than we said. We are sorry. It is still on our list.</Callout>}
      <Steps steps={askSteps(review.ask!, now)} />
      <SlimCallout icon="lock" spoken="We never tell the school that you asked.">
        We never say you asked
      </SlimCallout>
      <ReviewCard mine={null} theirs={shown(review)} who={review.who} />
    </Screen>
  );
}

function Answered({ review, now }: { review: MyReview; now: number }) {
  const { account } = useSession();
  const { rating } = useDays();
  const userId = account?.profile.id ?? '';
  const standing = standingOf(review, now);
  const key = answerKey(review);
  // For the school that wrote it there is nothing to celebrate, and nothing to be sad about.
  const mine = review.found === undefined;
  const happy = standing === 'removed' && mine;
  // Decided once, as it opens. Coming back finds the finished picture.
  const [plays] = useState(() => happy && !seenMoments(userId).includes(key));
  const { title, line, next } = mine ? endWords(review, rating) : { title: 'We took one review off', line: takenWords(review), next: null };

  useEffect(() => {
    markMomentsSeen(userId, [{ key }]);
    if (!plays) return;
    AccessibilityInfo.announceForAccessibility([title, line, next].filter(Boolean).join('. '));
    // One buzz, as the flower stands.
    const timer = setTimeout(haptics.success, STANDS.up[0] + STANDS.up[1]);
    return () => clearTimeout(timer);
  }, [plays, userId, key, title, line, next]);

  return (
    <Screen
      gap={14}
      hero={<BentFlower mood={happy ? 'up' : 'rests'} plays={plays} stars={happy ? (rating?.stars ?? null) : null} />}
      bar={{ title: mine ? 'Your review' : 'A review you wrote', back: '/reviews' }}
      footer={<Button label="Done" onPress={leave} />}>
      <View style={styles.heading}>
        <Text type="title" style={styles.center}>
          {title}
        </Text>
        <Text type="lead" color="muted" style={styles.center}>
          {line}
        </Text>
        {next && (
          <Text type="bodyBold" style={styles.center}>
            {next}
          </Text>
        )}
      </View>
      {mine ? standing !== 'stays' && (
        <Text type="note" style={styles.center}>{`From ${review.who}, ${dateWords(review.day)}`}</Text>
      ) : (
        <>
          <SlimCallout icon="calendar" end={dateWords(review.day)} spoken={`Your review of ${review.who}, ${dateWords(review.day)}.`}>
            {`Your review of ${review.who}`}
          </SlimCallout>
          <Note icon="heart">You did nothing wrong. Honest reviews always help.</Note>
        </>
      )}
      {standing === 'stays' && <ReviewCard mine={null} theirs={shown(review)} who={review.who} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 5 },
  center: { textAlign: 'center' },
});
