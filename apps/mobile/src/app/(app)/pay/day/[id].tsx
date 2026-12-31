import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';

import { Facts, type Fact } from '@/components/day/facts';
import { Amount } from '@/components/pay/parts';
import { PayGate } from '@/components/pay/pay-gate';
import { Track, type Step } from '@/components/pay/track';
import { flowerOf } from '@/components/bench/flowers';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { spanWords } from '@/lib/on-shift';
import { howOf, openProblem, overOf, owedOf, workedWords, type DayPay, type Payment } from '@/lib/pay';
import { gotPaidAnyway } from '@/lib/pay-api';
import { usePayAction, usePays } from '@/lib/pays';
import { moneyWords } from '@/lib/rate';
import { dateWords } from '@/lib/shifts';
import { firstName } from '@/lib/sub-options';
import { usePlaces } from '@/lib/use-places';

/** The pay for one day, from the hours to the money. */
export default function DayPayPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PayGate find={(pay) => pay.days.find((day) => day.id === id)}>{(day) => <OneDay day={day} />}</PayGate>;
}

const SAYS: Record<Payment['status'], string> = { marked: 'Not answered yet', got: 'Arrived', closed: 'Marked paid', missing: 'Did not arrive' };

function OneDay({ day }: { day: DayPay }) {
  const { school } = usePays();
  const placeOf = usePlaces();
  const { doing, problem, run } = usePayAction();
  const owed = owedOf(day);
  const over = overOf(day);
  const open = openProblem(day);
  const waits = day.payments.find(({ status }) => status === 'marked');
  const settled = owed === 0 && !waits && !day.checking && day.paid_cents > 0;
  const short = day.why === 'short_notice';
  const them = school ? firstName(day.name) : 'The school';

  async function gotIt() {
    if (await run('got', 'saying that pay arrived', () => gotPaidAnyway(day.id))) haptics.success();
  }
  const steps: Step[] = [
    short ? { label: 'Day cancelled', icon: 'calendar', state: 'done' } : { label: 'Hours agreed', icon: 'clock', state: day.checking ? 'now' : 'done' },
    { label: school ? 'You pay' : 'The school pays', icon: 'cash', state: day.checking ? 'next' : owed > 0 ? 'now' : 'done' },
    { label: school ? `${them} confirms` : 'You got it', icon: 'leaf', state: settled ? 'done' : owed === 0 && waits ? 'now' : 'next' },
  ];
  const facts: Fact[] = [
    { icon: 'clock', tint: 1, title: short ? `${school ? 'You' : 'They'} cancelled this day late` : spanWords({ from: day.came_in, to: day.went_out }, day.offset), line: workedWords(day) },
    ...day.payments.map((payment): Fact => ({ icon: howOf(payment.how)?.icon ?? 'cash', tint: payment.status === 'missing' ? 2 : 4, title: `${moneyWords(payment.cents)}${payment.how ? ` ${howOf(payment.how)!.by}` : ''}`, line: `${dateWords(payment.paid_on)} · ${SAYS[payment.status]}` })),
  ];
  const toProblem = () => router.push({ pathname: '/pay/problem/[id]', params: { id: day.id } });

  const footer = open ? (
    <Button label={school ? `See what ${them} says` : 'See your question'} onPress={toProblem} />
  ) : school ? (
    owed > 0 && <Button label={`Pay ${them}`} onPress={() => router.push({ pathname: '/pay/mark', params: { day: day.id } })} />
  ) : (
    <>
      {problem && <Problem>{problem}</Problem>}
      {waits && <Button label="Did you get it?" onPress={() => router.push({ pathname: '/pay/got/[batch]', params: { batch: waits.batch } })} />}
      {day.gone && owed > 0 && <Button label="I got it" busyLabel="Saving" busy={doing === 'got'} onPress={gotIt} />}
      {!day.gone && !day.checking && <Button kind="secondary" label="Pay problem" disabled={!!doing} onPress={toProblem} />}
    </>
  );
  return (
    <Screen gap={18} header={<PlainHeader title={dateWords(day.day)} back="/pay" />} footer={footer || undefined}>
      <Card style={[styles.sum, settled && styles.paid]} accessible>
        <Text type="strong">{day.name}</Text>
        <Amount>{moneyWords(owed > 0 ? owed : day.checking ? day.cents : day.paid_cents)}</Amount>
        <Text type="body" color="muted" style={styles.center}>
          {day.checking ? 'Until the hours are looked at' : owed > 0 ? (day.paid_cents > 0 ? `Still open, of ${moneyWords(day.cents)}` : school ? 'To pay, before taxes' : 'Owed to you, before taxes') : waits ? 'Marked as paid' : 'Paid'}
        </Text>
      </Card>
      {/* Nobody is left to do the next step. The note says what they can do. */}
      {!day.gone && <Track steps={steps} flower={flowerOf(school ? placeOf(day.match_id) : 0)} />}
      {day.checking && <Note icon="clock">The hours are being looked at again. Nobody has to do anything about pay until then.</Note>}
      {over > 0 && <Note icon="clock">{`The hours changed later, and ${moneyWords(over)} more was paid. Nobody owes anything.`}</Note>}
      {day.gone && owed > 0 && <Note icon="school">{school ? 'They deleted their account, so nobody can answer. You can still pay them and mark it.' : "This school deleted its account, so it can't mark this as paid. Did it reach you? Then say so here."}</Note>}
      <Facts facts={facts} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  sum: { alignItems: 'center', gap: 2, paddingVertical: 16, borderColor: Colors.sunEdge, backgroundColor: Colors.sun, boxShadow: `0 4px 0 ${Colors.sunEdge}` },
  paid: { borderColor: Colors.mintEdge, backgroundColor: Colors.mint, boxShadow: `0 4px 0 ${Colors.mintEdge}` },
});
