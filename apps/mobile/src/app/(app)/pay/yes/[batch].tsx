import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';

import { PaidMoment } from '@/components/pay/paid-moment';
import { PayGate } from '@/components/pay/pay-gate';
import { Button } from '@/components/ui/button';
import { MaxFormWidth } from '@/constants/theme';
import { useDays } from '@/lib/days';
import { placeInRow } from '@/lib/on-shift';
import { gotKey, howOf, paidIn, paidList, toConfirm, whichDays } from '@/lib/pay';
import { usePays } from '@/lib/pays';
import { moneyWords } from '@/lib/rate';

/** They said it arrived. Their big moment, beside the flowers of the days they worked. */
export default function GotPaid() {
  const { batch } = useLocalSearchParams<{ batch: string }>();
  const { subDays, done } = useDays();
  const { pay: latest } = usePays();
  // Another school can be waiting for the same answer.
  const next = latest && toConfirm(latest.days, Date.parse(latest.now)).find((one) => one.batch !== batch);
  return (
    <PayGate find={(pay) => paidList(pay.days).find((one) => one.batch === batch)}>
      {(paid, pay) => {
        const month = paidIn(paidList(pay.days), 'month', pay.today).filter(({ status }) => status !== 'marked');
        const count = paid.days.length;
        const places = paid.days.map(({ shift_id }) => placeInRow(subDays ?? [], done, shift_id ?? '') ?? Math.max(done - 1, 0));
        return (
          <PaidMoment
            moment={gotKey(batch)}
            title={'You got\u00a0paid!'}
            amount={moneyWords(paid.cents)}
            line={`${paid.name}, ${whichDays(paid.days)}${paid.how ? `, ${howOf(paid.how)!.by}` : ''}`}
            days={count}
            before={Math.max(month.reduce((sum, one) => sum + one.days.length, 0) - count, 0)}
            visitor="butterfly"
            places={[...places, ...places.map((place) => place + 1)]}>
            {next ? (
              <>
                <Button label="One more to check" style={styles.button} onPress={() => router.replace({ pathname: '/pay/got/[batch]', params: { batch: next.batch } })} />
                <Button kind="secondary" label="Later" style={styles.button} onPress={() => router.dismissTo('/pay')} />
              </>
            ) : (
              <Button label="Done" style={styles.button} onPress={() => router.dismissTo('/pay')} />
            )}
          </PaidMoment>
        );
      }}
    </PayGate>
  );
}

const styles = StyleSheet.create({ button: { width: '100%', maxWidth: MaxFormWidth } });
