import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { Easing, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { BASKET_FULL } from '@/components/art/basket';
import { flowerOf } from '@/components/bench/flowers';
import { Face, PayRow, Rows, Section } from '@/components/pay/parts';
import { PaidTop } from '@/components/pay/pay-hero';
import { PayGate } from '@/components/pay/pay-gate';
import { Track, type Step } from '@/components/pay/track';
import { Button } from '@/components/ui/button';
import { Note, Problem } from '@/components/ui/notice';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { haptics } from '@/lib/haptics';
import { markMomentsSeen, seenMoments } from '@/lib/moments-seen';
import type { Beat } from '@/lib/opening';
import { byPerson, confirmedKey, fruitKey, howOf, openProblem, overOf, owedLine, owing, paidIn, paidLine, paidList, peopleWords, sumPaid, whichDays, type Paid, type Pay } from '@/lib/pay';
import { undoPaid } from '@/lib/pay-api';
import { usePayAction } from '@/lib/pays';
import { moneyWords } from '@/lib/rate';
import { useSession } from '@/lib/session';
import { dateWords } from '@/lib/shifts';
import { firstName } from '@/lib/sub-options';
import { usePlaces } from '@/lib/use-places';

/** One payment of a school: where it stands, how to take it back, and who is still to pay. */
export default function PaidPage() {
  const { batch } = useLocalSearchParams<{ batch: string }>();
  // Taking it back makes it disappear, while this page is still closing.
  const [kept, setKept] = useState<Paid[] | null>(null);
  const find = (pay: Pay) => {
    const paid = paidList(pay.days).filter((one) => one.batch === batch);
    return paid.length > 0 ? paid : (kept ?? undefined);
  };
  return <PayGate find={find}>{(paid, pay) => <PaidBatch key={batch} batch={batch} paid={paid} pay={pay} onKeep={setKept} />}</PayGate>;
}

const DROP = 520;
const EACH = 150;

function PaidBatch({ batch, paid, pay, onKeep }: { batch: string; paid: Paid[]; pay: Pay; onKeep: (paid: Paid[] | null) => void }) {
  const { account } = useSession();
  const placeOf = usePlaces();
  const { doing, problem, run } = usePayAction();
  const still = useReducedMotion();
  const userId = account?.profile.id ?? '';
  const one = paid.length === 1 ? paid[0] : null;
  const name = one ? firstName(one.name) : null;
  const days = paid.flatMap((each) => each.days);
  const waits = paid.some(({ status }) => status === 'marked');
  const got = paid.every(({ status }) => status === 'got');
  const left = byPerson(owing(pay.days).filter((day) => !openProblem(day)));

  const [seen] = useState(() => seenMoments(userId));
  // A fruit for each day, the first time only, and only right after it was marked.
  const [drops] = useState(() => waits && !seen.includes(fruitKey(batch)));
  const [blooms] = useState(() => got && !seen.includes(confirmedKey(batch)));
  const inMonth = paidIn(paidList(pay.days), 'month', pay.today).reduce((sum, each) => sum + each.days.length, 0);
  const fruit = Math.min(Math.max(inMonth, days.length), BASKET_FULL);
  const falling = drops ? Math.min(days.length, 3, fruit) : 0;
  const beats: Beat[] = Array.from({ length: falling }, (_, i) => [i * EACH, DROP]);
  const length = DROP + falling * EACH;
  const clock = useSharedValue(drops && !still ? 0 : length);
  useEffect(() => {
    if (!drops && !blooms) return;
    const timer = setTimeout(() => {
      markMomentsSeen(userId, [{ key: drops ? fruitKey(batch) : confirmedKey(batch) }]);
      if (drops) clock.set(withTiming(length, { duration: length, easing: Easing.linear }));
      else haptics.success();
    }, 380);
    return () => clearTimeout(timer);
  }, [drops, blooms, clock, length, batch, userId]);

  async function undo() {
    onKeep(paid);
    if (!(await run('undo', 'taking back a payment', () => undoPaid(batch)))) return onKeep(null);
    AccessibilityInfo.announceForAccessibility('Not marked as paid any more');
    leave();
  }
  const leave = () => router.dismissTo('/pay');

  const title = got ? (name ? `${name} got it` : 'They all got it') : one?.status === 'closed' ? (one.gone ? 'Paid' : 'Marked paid') : `${name ?? peopleWords(paid)} ${name ? 'is' : 'are'} marked paid`;
  const how = howOf(paid[0].how);
  const steps: Step[] = [
    { label: 'You paid', icon: 'cash', state: 'done' },
    { label: name ? `${name} confirms` : 'They confirm', icon: 'person', state: waits ? 'now' : 'done' },
    { label: 'Done', icon: 'leaf', state: waits ? 'next' : 'done' },
  ];
  const changed = days.filter((day) => overOf(day) > 0);
  const asked = days.filter((day) => openProblem(day));
  return (
    <Screen
      gap={18}
      hero={<PaidTop fruit={fruit} clock={drops ? clock : undefined} beats={beats} />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <View style={styles.buttons}>
            {waits && <Button kind="secondary" label="Undo" hint="Takes it back, as if you never marked it" busy={doing === 'undo'} busyLabel="Undoing" style={styles.undo} onPress={undo} />}
            <Button label="Done" style={styles.done} disabled={!!doing} onPress={leave} />
          </View>
        </>
      }>
      <View style={styles.words} accessible accessibilityLiveRegion="polite">
        <Text type="title" style={styles.center}>
          {title}
        </Text>
        <Text type="lead" color="muted" style={styles.center}>
          {`${moneyWords(sumPaid(paid))} for ${whichDays(days)}`}
        </Text>
        <Text type="body" color="muted" style={styles.center}>
          {[how?.label, `paid ${dateWords(paid[0].paid_on)}`].filter(Boolean).join(', ')}
        </Text>
      </View>
      {(waits || got) && <Track steps={steps} flower={flowerOf(one ? placeOf(one.match_id) : 0)} blooms={blooms} />}
      {one?.status === 'closed' && !one.gone && <Note icon="clock">{`${name} did not answer in a week, so it stays as you marked it.`}</Note>}
      {changed.map((day) => (
        <Note key={day.id} icon="clock">{`The hours for ${dateWords(day.day)} changed later. You paid ${moneyWords(overOf(day))} more than they come to. Nobody owes anything.`}</Note>
      ))}
      {asked.map((day) => (
        <Button key={day.id} kind="secondary" label={`See what ${firstName(day.name)} says`} onPress={() => router.push({ pathname: '/pay/problem/[id]', params: { id: day.id } })} />
      ))}
      {!one && (
        <Section title="Who">
          <Rows>
            {paid.map((each) => (
              <PayRow key={each.key} mark={<Face place={placeOf(each.match_id)} size={44} />} title={each.name} line={`${whichDays(each.days)} · ${paidLine(each, true)}`} amount={moneyWords(each.cents)} paid={each.status === 'marked' ? 'waits' : each.status === 'closed' ? 'closed' : 'got'} />
            ))}
          </Rows>
        </Section>
      )}
      {left.length > 0 && (
        <Section title="Still to pay">
          <Rows>
            {left.map((person) => (
              <PayRow
                key={person.who}
                mark={<Face place={placeOf(person.match_id)} size={44} />}
                title={person.name}
                line={owedLine(person.days)}
                amount={moneyWords(person.cents)}
                hint="Opens it so you can mark it as paid"
                onPress={() => router.replace({ pathname: '/pay/mark', params: { who: person.who } })}
              />
            ))}
          </Rows>
        </Section>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  words: { gap: 3 },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  undo: { flex: 1 },
  done: { flex: 1.6 },
});
