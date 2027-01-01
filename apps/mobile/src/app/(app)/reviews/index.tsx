import { router } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { ProfileRow, RowGroup } from '@/components/profile/row';
import { EmptyResult } from '@/components/sub-result';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Stars } from '@/components/ui/stars';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { useDays, useDaysNow } from '@/lib/days';
import { explainBriefly } from '@/lib/errors';
import { reviewLine, standingOf, type MyReview } from '@/lib/reviews';
import { useSession } from '@/lib/session';
import { dateWords } from '@/lib/shifts';

/** For a sub: their stars, and every review behind them. For a school: what it wrote and our team took off. */
export default function MyReviews() {
  const { account } = useSession();
  const { reviews, rating, loadError, refresh } = useDays();
  const now = useDaysNow(30_000);
  const [pulling, setPulling] = useState(false);
  const school = account?.profile.role === 'school';
  const counted = (reviews ?? []).filter(({ stars }) => stars).length;

  async function pull() {
    setPulling(true);
    // eslint-disable-next-line no-restricted-syntax -- refresh reports it, and the page shows it.
    await refresh().catch(() => {});
    setPulling(false);
  }

  return (
    <Screen gap={12} header={<PlainHeader title={school ? 'Reviews we took off' : 'My reviews'} back="/days" />} refreshControl={<RefreshControl refreshing={pulling} tintColor={Colors.leaf} colors={[Colors.leaf]} onRefresh={pull} />}>
      {!!loadError && (
        <>
          <Problem>{explainBriefly(loadError)}</Problem>
          {!reviews && <Button kind="secondary" label="Try again" busy={pulling} onPress={pull} />}
        </>
      )}
      {!reviews && !loadError && <EmptyResult opacity={0.8} />}
      {reviews && !school && (
        <Card style={styles.card}>
          {rating ? (
            <View style={styles.top} accessible accessibilityLabel={`${rating.stars} of 5 stars, from ${rating.count} reviews. Every school on Subloom sees this.`}>
              <Text type="title" style={styles.number} maxFontSizeMultiplier={1.3}>
                {rating.stars.toFixed(1)}
              </Text>
              <View style={styles.fill}>
                <Stars count={rating.stars} size={24} />
                <Text type="note">{`From ${rating.count} reviews. Schools see this`}</Text>
              </View>
            </View>
          ) : (
            <View accessible>
              <Text type="strong">{counted === 0 ? 'No reviews yet' : `${counted} of 3 reviews`}</Text>
              <Text type="body" color="muted">
                Your stars show after 3 reviews.
              </Text>
            </View>
          )}
        </Card>
      )}
      {reviews && school && reviews.length === 0 && <Text type="lead">Nothing here. When our team takes off a review you wrote, you can read why here.</Text>}
      {reviews && reviews.length > 0 && (
        <RowGroup>
          {reviews.map((review, i) => (
            <ProfileRow
              key={review.id}
              first={i === 0}
              name={`review:${review.id}`}
              {...look(review, now)}
              label={review.who}
              note={reviewLine(review, now)}
              below={
                <>
                  {!!review.stars && <Stars count={review.stars} size={18} />}
                  <Text type="small">{[dateWords(review.day), review.new && 'New'].filter(Boolean).join(' · ')}</Text>
                </>
              }
              onPress={() => router.push({ pathname: '/reviews/[id]', params: { id: review.id } })}
            />
          ))}
        </RowGroup>
      )}
    </Screen>
  );
}

const LOOKS = {
  open: { icon: 'heart', tint: 2 },
  quiet: { icon: 'heart', tint: 2 },
  asked: { icon: 'clock', tint: 0 },
  removed: { icon: 'check', tint: 4 },
  stays: { icon: 'shield', tint: 2 },
  gone: { icon: 'leaf', tint: 3 },
} as const;
const look = (review: MyReview, now: number) => (review.new ? { icon: 'heart', tint: 0 } as const : LOOKS[standingOf(review, now)]);

const styles = StyleSheet.create({
  card: { gap: 4 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  number: { fontSize: 42, lineHeight: 50 },
  fill: { flex: 1, gap: 3 },
});
