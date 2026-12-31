import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Amount, Face, Section } from '@/components/pay/parts';
import { PayGate } from '@/components/pay/pay-gate';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChoiceTiles } from '@/components/ui/choices';
import { Icon } from '@/components/ui/icon';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { PickerSheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { markMomentsSeen } from '@/lib/moments-seen';
import { allPaid, byPerson, countDays, HOWS, newBatch, openProblem, owedLine, owedOf, owing, paidList, payDates, paidUpWaitsKey, peopleWords, sumOwed, type DayPay, type How, type Pay } from '@/lib/pay';
import { markPaid } from '@/lib/pay-api';
import { usePayAction } from '@/lib/pays';
import { moneyWords } from '@/lib/rate';
import { useSession } from '@/lib/session';
import { dayWords } from '@/lib/shifts';
import { soft } from '@/lib/soft';
import { firstName } from '@/lib/sub-options';
import { usePlaces } from '@/lib/use-places';

/** What a school paid outside the app: which days, how and when. `who` is one sub, `day` one day, and without either it is everyone. */
export default function Mark() {
  const { who, day } = useLocalSearchParams<{ who?: string; day?: string }>();
  // Sending it takes the days off the list, while this page is still there. It keeps what was sent.
  const [sent, setSent] = useState<Sent | null>(null);
  const find = (pay: Pay) => {
    // A day with an open question is paid from its own page.
    const days = owing(pay.days).filter((one) => (day ? one.id === day : (!who || one.who === who) && !openProblem(one)));
    if (sent?.going) return sent.days;
    // It arrived, but the answer got lost on the way. The page goes on by itself.
    const arrived = sent && pay.days.some(({ payments }) => payments.some(({ batch }) => batch === sent.batch));
    return arrived ? sent.days : days.length > 0 ? days : undefined;
  };
  return <PayGate find={find}>{(days, pay) => <MarkPaid key={who ?? day ?? 'all'} days={days} pay={pay} sent={sent} onSend={setSent} />}</PayGate>;
}

type Sent = { batch: string; days: DayPay[]; going: boolean };

function MarkPaid({ days, pay, sent, onSend }: { days: DayPay[]; pay: Pay; sent: Sent | null; onSend: (sent: Sent) => void }) {
  const { account } = useSession();
  const placeOf = usePlaces();
  const { doing, problem, run } = usePayAction();
  const userId = account?.profile.id ?? '';
  const people = byPerson(days);
  const one = people.length === 1 ? people[0] : null;
  const [left, setLeft] = useState<readonly string[]>([]);
  // Most schools always pay the same way.
  const [how, setHow] = useState<How | null>(() => paidList(pay.days).find((paid) => paid.how)?.how ?? null);
  const [picked, setPicked] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  // The same payment keeps its name when it is sent again. A different one gets its own.
  const [names] = useState(() => new Map<string, string>());

  const now = days.filter(({ id }) => !left.includes(id));
  const total = sumOwed(now);
  const dates = payDates(now, pay.today);
  const paidOn = picked && dates.includes(picked) ? picked : pay.today;
  const several = days.length > 1;

  if (sent && !sent.going && pay.days.some(({ payments }) => payments.some(({ batch }) => batch === sent.batch))) {
    return <Redirect href={{ pathname: allPaid(pay) ? '/pay/up/[batch]' : '/pay/paid/[batch]', params: { batch: sent.batch } }} />;
  }

  const flip = (ids: readonly string[], on: boolean) => {
    haptics.select();
    setLeft((before) => (on ? [...new Set([...before, ...ids])] : before.filter((id) => !ids.includes(id))));
  };

  async function send() {
    if (!how) return;
    const ids = now.map(({ id }) => id);
    const same = JSON.stringify([ids, how, paidOn, total]);
    const batch = names.get(same) ?? newBatch();
    names.set(same, batch);
    onSend({ batch, days, going: true });
    if (!(await run('pay', 'marking days as paid', () => markPaid(batch, ids, how, paidOn, total)))) return onSend({ batch, days, going: false });
    // Said here, as the newest list only reaches the next screen.
    const after = pay.days.map((day) => (ids.includes(day.id) ? { ...day, paid_cents: day.cents } : day));
    if (allPaid({ days: after })) return router.replace({ pathname: '/pay/up/[batch]', params: { batch } });
    haptics.success();
    if (owing(after).length === 0) markMomentsSeen(userId, [{ key: paidUpWaitsKey(batch) }]);
    router.replace({ pathname: '/pay/paid/[batch]', params: { batch } });
  }

  const name = one ? firstName(one.name) : null;
  return (
    <Screen
      gap={18}
      header={<PlainHeader title={name ? `Pay ${name}` : 'Pay your subs'} back="/pay" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button label={now.length === 0 ? 'Pick a day' : `Mark ${several ? moneyWords(total) : ''} as paid`.replace('  ', ' ')} busyLabel="Saving" busy={doing === 'pay'} disabled={!how || now.length === 0} onPress={send} />
        </>
      }
      belowFooter={
        <Text type="small" style={styles.center}>
          {`You pay ${name ?? 'them'} yourself. We only keep track.`}
        </Text>
      }>
      <Card style={styles.sum} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${name ?? peopleWords(people)}. ${moneyWords(total)}, before taxes. ${one && now.length > 0 ? owedLine(now) : countDays(now.length)}`}>
        {one && <Face place={placeOf(one.match_id)} size={64} />}
        <Amount>{moneyWords(total)}</Amount>
        <Text type="body" style={styles.center}>
          {one && now.length > 0 ? owedLine(now) : `${countDays(now.length)}, before taxes`}
        </Text>
      </Card>
      {several && (
        <Section title={one ? 'Which days?' : 'Who did you pay?'}>
          <Card style={styles.list}>
            {one
              ? one.days.map((day, i) => <Tick key={day.id} first={i === 0} on={!left.includes(day.id)} title={owedLine([day])} amount={moneyWords(owedOf(day))} onPress={() => flip([day.id], !left.includes(day.id))} />)
              : people.map((person, i) => {
                  const ids = person.days.map(({ id }) => id);
                  const on = ids.some((id) => !left.includes(id));
                  return <Tick key={person.who} first={i === 0} on={on} title={person.name} line={owedLine(person.days)} amount={moneyWords(person.cents)} onPress={() => flip(ids, on)} />;
                })}
          </Card>
        </Section>
      )}
      <Section title={one || now.length < 2 ? 'How did you pay?' : 'How did you pay them?'}>
        <ChoiceTiles columns={2} options={HOWS} selected={how ? [how] : []} onPress={setHow} />
      </Section>
      <View style={styles.when}>
        <View style={styles.fill}>
          <Note icon="calendar">{`Paid ${dayWords(paidOn, pay.today) === 'Today' ? 'today' : dayWords(paidOn, pay.today)}`}</Note>
        </View>
        {dates.length > 1 && <TextLink label="Change" onPress={() => setPicking(true)} />}
      </View>
      <Note icon="paper">Taxes still apply, even with cash</Note>
      <PickerSheet
        open={picking}
        title="When did you pay?"
        options={dates.map((date) => [date, dayWords(date, pay.today)] as const)}
        selected={paidOn}
        onPick={(date) => {
          setPicked(date);
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
      />
    </Screen>
  );
}

function Tick({ first, on, title, line, amount, onPress }: { first: boolean; on: boolean; title: string; line?: string; amount: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={[title, line, amount].filter(Boolean).join('. ')} style={({ pressed }) => [styles.tick, !first && styles.line, pressed && styles.down]}>
      <View style={[styles.box, on && styles.boxOn]}>
        {on && (
          <Animated.View entering={soft(FadeIn.duration(120))}>
            <Icon name="check" size={16} strokeWidth={3.5} color={Colors.white} />
          </Animated.View>
        )}
      </View>
      <View style={styles.fill}>
        <Text type="bodyBold">{title}</Text>
        {line && (
          <Text type="body" color="muted">
            {line}
          </Text>
        )}
      </View>
      <Text type="strong" color={on ? 'ink' : 'muted'}>
        {amount}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  sum: { alignItems: 'center', gap: 4, paddingVertical: 16, borderColor: Colors.sunEdge, backgroundColor: Colors.sun, boxShadow: `0 4px 0 ${Colors.sunEdge}` },
  list: { gap: 0, paddingVertical: 3, paddingHorizontal: 6 },
  tick: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingHorizontal: 9, borderRadius: 16 },
  line: { borderTopWidth: 1, borderTopColor: Colors.lineSoft },
  down: { backgroundColor: Colors.selected },
  box: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Colors.field, borderRadius: 7, backgroundColor: Colors.white },
  boxOn: { borderColor: Colors.leaf, backgroundColor: Colors.leaf },
  when: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: -8 },
});
