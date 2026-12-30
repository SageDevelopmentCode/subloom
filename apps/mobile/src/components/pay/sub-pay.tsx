import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Sprout } from '@/components/art/step-marks';
import { History, PayList } from '@/components/pay/history';
import { NotFinalDays } from '@/components/pay/not-final';
import { Amount, IconBadge, PayRow, Rows, Section } from '@/components/pay/parts';
import { Card } from '@/components/ui/card';
import { Note } from '@/components/ui/notice';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { useDaysNow } from '@/lib/days';
import { byPerson, countDays, howOf, openProblem, owedOf, owing, paidList, type Pay, sumOwed, toConfirm, whichDays, workedWords } from '@/lib/pay';
import { moneyWords } from '@/lib/rate';
import { dateWords } from '@/lib/shifts';

/** What schools owe this sub, what to say yes to, and what came in. */
export function SubPay({ pay }: { pay: Pay }) {
  const now = useDaysNow();
  const asks = toConfirm(pay.days, now);
  const asked = pay.days.filter((day) => openProblem(day));
  const owed = owing(pay.days).filter((day) => !openProblem(day));
  const paid = paidList(pay.days);
  const count = owing(pay.days).length;
  if (pay.days.length + pay.waiting.length === 0) {
    return (
      <View style={styles.empty}>
        <Sprout width={80} height={80} />
        <Text type="title" style={styles.center}>
          No pay yet
        </Text>
        <Text type="lead" color="muted" style={styles.center}>
          After your first day, what you earned shows up here.
        </Text>
      </View>
    );
  }
  return (
    <>
      <Card style={styles.total} accessible>
        <Text type="note" style={styles.said}>
          Owed to you
        </Text>
        <Amount>{moneyWords(sumOwed(pay.days))}</Amount>
        <Text type="body" color="muted" style={styles.center}>
          {count > 0 ? `${countDays(count)}, before taxes${owed.length === 0 ? '' : byPerson(owed).length > 1 ? '. The schools pay next' : '. The school pays next'}` : asks.length > 0 ? asks.length > 1 ? 'Some payments wait for your answer' : 'A payment waits for your answer' : 'Nothing is open'}
        </Text>
      </Card>
      {asks.length > 0 && (
        <Section title="Did you get it?">
          <Rows>
            {asks.map((one) => (
              <PayRow
                key={one.key}
                mark={<IconBadge icon={howOf(one.how)?.icon ?? 'cash'} tint={0} />}
                title={one.name}
                line={`${whichDays(one.days)} · says they paid you`}
                amount={moneyWords(one.cents)}
                needs
                hint="Opens it so you can say yes or not yet"
                onPress={() => router.push({ pathname: '/pay/got/[batch]', params: { batch: one.batch } })}
              />
            ))}
          </Rows>
        </Section>
      )}
      {asked.length > 0 && (
        <Section title="Being looked at">
          <Rows>
            {asked.map((day) => {
              const { school_answer: answer } = openProblem(day)!;
              return (
                <PayRow
                  key={day.id}
                  mark={<IconBadge icon="chat" tint={2} />}
                  title={day.name}
                  line={`${dateWords(day.day)} · ${answer === 'team' ? 'Our team looks' : answer ? 'They answered' : 'Waiting for them'}`}
                  amount={owedOf(day) > 0 ? moneyWords(owedOf(day)) : undefined}
                  needs={answer === 'reply'}
                  onPress={() => router.push({ pathname: '/pay/problem/[id]', params: { id: day.id } })}
                />
              );
            })}
          </Rows>
        </Section>
      )}
      {owed.length > 0 && (
        <Section title="Coming to you">
          <Rows>
            {owed.map((day) => (
              <PayRow
                key={day.id}
                mark={<IconBadge icon="school" tint={3} />}
                title={day.name}
                line={day.gone ? `${dateWords(day.day)} · The school left Subloom` : `${dateWords(day.day)} · ${workedWords(day)}`}
                amount={moneyWords(owedOf(day))}
                hint="Opens this day"
                onPress={() => router.push({ pathname: '/pay/day/[id]', params: { id: day.id } })}
              />
            ))}
          </Rows>
        </Section>
      )}
      <NotFinalDays pay={pay} school={false} />
      {paid.length > 0 && <History pay={pay} paid={paid} school={false} faceOf={(one) => <IconBadge icon={howOf(one.how)?.icon ?? 'cash'} tint={2} />} />}
      {paid.length > 0 && <PayList pay={pay} school={false} />}
      <Note icon="shield">Schools pay you directly. We only keep track.</Note>
    </>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  total: { alignItems: 'center', paddingVertical: 16, boxShadow: `0 4px 0 ${Colors.line}` },
  said: { fontSize: 15, lineHeight: 21 },
  empty: { alignItems: 'center', gap: 8, paddingTop: 34, paddingHorizontal: 10 },
});
