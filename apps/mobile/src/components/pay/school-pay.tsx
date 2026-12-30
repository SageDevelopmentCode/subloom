import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { Sprout } from '@/components/art/step-marks';
import { History, PayList } from '@/components/pay/history';
import { NotFinalDays } from '@/components/pay/not-final';
import { Amount, Face, PayRow, Rows, Section } from '@/components/pay/parts';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Note } from '@/components/ui/notice';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { seenMoments } from '@/lib/moments-seen';
import { allPaid, byPerson, countDays, openProblem, owedLine, owedOf, owing, paidList, paidUpKey, paidUpWaitsKey, problemLine, schoolMustAnswer, sumOwed, type Pay } from '@/lib/pay';
import { moneyWords } from '@/lib/rate';
import { useSession } from '@/lib/session';
import { dateWords } from '@/lib/shifts';
import { usePlaces } from '@/lib/use-places';

/** Who the school owes and how much, what is not final yet, and what it paid. */
export function SchoolPay({ pay }: { pay: Pay }) {
  const { account } = useSession();
  const placeOf = usePlaces();
  const userId = account?.profile.id ?? '';
  const asked = pay.days.filter((day) => openProblem(day));
  const people = byPerson(owing(pay.days).filter((day) => !openProblem(day)));
  const paid = paidList(pay.days);
  const owed = sumOwed(pay.days);
  const count = owing(pay.days).length;
  const done = allPaid(pay);
  const batches = paid.map(({ batch }) => batch).join();

  // The last day was paid while a question was still open. Now that is settled too, so its moment comes after all.
  useFocusEffect(
    useCallback(() => {
      if (!done) return;
      const seen = seenMoments(userId);
      const batch = batches.split(',').find((one) => seen.includes(paidUpWaitsKey(one)) && !seen.includes(paidUpKey(one)));
      if (batch) router.push({ pathname: '/pay/up/[batch]', params: { batch } });
    }, [done, batches, userId])
  );

  if (pay.days.length + pay.waiting.length === 0) {
    return (
      <View style={styles.empty}>
        <Sprout width={80} height={80} />
        <Text type="title" style={styles.center}>
          Nothing to pay yet
        </Text>
        <Text type="lead" color="muted" style={styles.center}>
          When a sub is done with a day, what you owe shows up here.
        </Text>
      </View>
    );
  }
  return (
    <>
      <Card style={styles.total} accessible>
        <Text type="note" style={styles.said}>
          You owe
        </Text>
        <Amount>{moneyWords(owed)}</Amount>
        <Text type="body" color="muted">
          {count > 0 ? `${countDays(count)}, before taxes` : done ? 'All paid up' : 'Nothing to pay right now'}
        </Text>
      </Card>
      {asked.length > 0 && (
        <Section title="Needs an answer">
          <Rows>
            {asked.map((day) => (
              <PayRow
                key={day.id}
                mark={<Face place={placeOf(day.match_id)} />}
                title={problemLine(openProblem(day)!, day.name)}
                line={schoolMustAnswer(day) ? dateWords(day.day) : `${dateWords(day.day)} · You answered`}
                amount={owedOf(day) > 0 ? moneyWords(owedOf(day)) : undefined}
                needs={schoolMustAnswer(day)}
                onPress={() => router.push({ pathname: '/pay/problem/[id]', params: { id: day.id } })}
              />
            ))}
          </Rows>
        </Section>
      )}
      {people.length > 0 && (
        <Section title="To pay">
          <Rows>
            {people.map((one) => (
              <PayRow
                key={one.who}
                mark={<Face place={placeOf(one.match_id)} />}
                title={one.name}
                line={owedLine(one.days)}
                amount={moneyWords(one.cents)}
                hint="Opens it so you can mark it as paid"
                onPress={() => router.push({ pathname: '/pay/mark', params: { who: one.who } })}
              />
            ))}
          </Rows>
          {people.length > 1 && <Button kind="secondary" label="Pay all at once" onPress={() => router.push('/pay/mark')} />}
        </Section>
      )}
      <NotFinalDays pay={pay} school />
      {paid.length > 0 && <History pay={pay} paid={paid} school faceOf={(one) => <Face place={placeOf(one.match_id)} size={44} />} />}
      {paid.length > 0 && <PayList pay={pay} school />}
      <Note icon="shield">You pay subs yourself. We only keep track.</Note>
    </>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  total: { alignItems: 'center', paddingVertical: 16, boxShadow: `0 4px 0 ${Colors.line}` },
  said: { fontSize: 15, lineHeight: 21 },
  empty: { alignItems: 'center', gap: 8, paddingTop: 34, paddingHorizontal: 10 },
});
