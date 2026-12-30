import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Amount, IconBadge, PayRow, Rows } from '@/components/pay/parts';
import { PayGate } from '@/components/pay/pay-gate';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { useDaysNow } from '@/lib/days';
import { haptics } from '@/lib/haptics';
import { howOf, paidLine, paidList, toConfirm, whichDays, workedWords, type Paid, type Pay } from '@/lib/pay';
import { answerPaid } from '@/lib/pay-api';
import { usePayAction } from '@/lib/pays';
import { moneyWords } from '@/lib/rate';
import { dateWords } from '@/lib/shifts';

/** The school says it paid. Did it arrive? */
export default function Got() {
  const { batch } = useLocalSearchParams<{ batch: string }>();
  // Their own answer changes the payment under this page.
  const [kept, setKept] = useState<Paid | null>(null);
  const find = (pay: Pay) => kept ?? paidList(pay.days).find((one) => one.batch === batch);
  return <PayGate find={find}>{(paid, pay) => <Answer key={batch} paid={paid} pay={pay} answered={!!kept} onKeep={setKept} />}</PayGate>;
}

const toProblem = (id: string) => router.push({ pathname: '/pay/problem/[id]', params: { id } });

function Answer({ paid, pay, answered, onKeep }: { paid: Paid; pay: Pay; answered: boolean; onKeep: (paid: Paid | null) => void }) {
  const { doing, problem, run } = usePayAction();
  const now = useDaysNow();
  const [asking, setAsking] = useState(false);
  const { batch, days, name, status } = paid;
  const how = howOf(paid.how);
  const open = status === 'marked' || status === 'closed';
  const waits = !answered && status === 'marked' && !toConfirm(pay.days, now).some((one) => one.batch === batch);
  const amount = moneyWords(paid.cents);

  async function yes() {
    onKeep(paid);
    if (!(await run('yes', 'saying that pay arrived', () => answerPaid(batch, true)))) return onKeep(null);
    router.replace({ pathname: '/pay/yes/[batch]', params: { batch } });
  }
  async function wait() {
    if (!(await run('wait', 'waiting for pay', () => answerPaid(batch, false)))) return;
    haptics.press();
    setAsking(false);
    router.dismissTo('/pay');
  }
  // The next page can only open once the sheet is gone.
  const [next, setNext] = useState<string | null>(null);

  return (
    <Screen
      gap={18}
      header={<PlainHeader title={open ? 'Did you get it?' : 'You got paid'} back="/pay" />}
      footer={
        open ? (
          <>
            {problem && !asking && <Problem>{problem}</Problem>}
            <Button label="Yes, I got it" busyLabel="Saving" busy={doing === 'yes'} onPress={yes} />
            <Button kind="secondary" label="Not yet" disabled={!!doing} onPress={() => setAsking(true)} />
          </>
        ) : undefined
      }>
      <Card style={styles.card} accessible>
        <View style={styles.badge}>
          <Icon name={how?.icon ?? 'cash'} size={30} color={Colors.leaf} />
        </View>
        <Amount>{amount}</Amount>
        <Text type="lead" style={styles.center}>
          {open ? `${name} says they paid${how ? ` ${how.by}` : ''}` : `From ${name}${how ? `, ${how.by}` : ''}`}
        </Text>
        <Text type="body" color="muted" style={styles.center}>
          {`For ${whichDays(days)}, paid ${dateWords(paid.paid_on)}`}
        </Text>
      </Card>
      {waits && <Note icon="clock">You said you would wait a few days. Got it now?</Note>}
      {status === 'closed' && <Note icon="clock">You did not answer, so it stays as the school marked it.</Note>}
      {days.length > 1 ? (
        <Rows>
          {days.map((day, i) => (
            <PayRow key={day.id} mark={<IconBadge icon="calendar" tint={3} />} title={dateWords(day.day)} line={workedWords(day)} amount={moneyWords(paid.payments[i].cents)} hint="Opens this day" onPress={() => router.push({ pathname: '/pay/day/[id]', params: { id: day.id } })} />
          ))}
        </Rows>
      ) : (
        <Text type="body" color="muted" style={styles.center}>
          {open ? workedWords(days[0]) : paidLine(paid, false)}
        </Text>
      )}
      <Sheet
        open={asking}
        title="Not yet?"
        onClose={() => setAsking(false)}
        onClosed={() => {
          if (next) toProblem(next);
          setNext(null);
        }}>
        <Text type="lead">{how?.value === 'check' || how?.value === 'payroll' ? 'A check or payroll can take a few days.' : 'It can take a few days to arrive.'}</Text>
        {problem && <Problem>{problem}</Problem>}
        <Button label="Wait a few days" busyLabel="Saving" busy={doing === 'wait'} onPress={wait} />
        {days.map((day) => (
          <Button
            key={day.id}
            kind="secondary"
            label={days.length > 1 ? `Something is wrong with ${dateWords(day.day)}` : 'Something is wrong'}
            disabled={!!doing}
            onPress={() => {
              setNext(day.id);
              setAsking(false);
            }}
          />
        ))}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  card: { alignItems: 'center', gap: 4, paddingVertical: 20, borderColor: Colors.mintEdge, backgroundColor: Colors.mint, boxShadow: `0 4px 0 ${Colors.mintEdge}` },
  badge: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: 'rgba(255, 255, 255, 0.8)' },
});
