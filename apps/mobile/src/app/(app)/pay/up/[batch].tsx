import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';

import { PaidMoment } from '@/components/pay/paid-moment';
import { PayGate } from '@/components/pay/pay-gate';
import { Button } from '@/components/ui/button';
import { MaxFormWidth } from '@/constants/theme';
import { countDays, paidIn, paidList, paidUpKey, peopleWords, sumPaid } from '@/lib/pay';
import { moneyWords } from '@/lib/rate';
import { usePlaces } from '@/lib/use-places';

/** The school paid the last day it owed. Its big moment. */
export default function PaidUp() {
  const { batch } = useLocalSearchParams<{ batch: string }>();
  const placeOf = usePlaces();
  return (
    <PayGate
      find={(pay) => {
        const paid = paidList(pay.days).filter((one) => one.batch === batch);
        return paid.length > 0 ? paid : undefined;
      }}>
      {(paid, pay) => {
        const days = paid.reduce((sum, one) => sum + one.days.length, 0);
        const month = paidIn(paidList(pay.days), 'month', pay.today).reduce((sum, one) => sum + one.days.length, 0);
        return (
          <PaidMoment
            moment={paidUpKey(batch)}
            title={'All paid\u00a0up!'}
            amount={moneyWords(sumPaid(paid))}
            line={`${countDays(days)} for ${peopleWords(paid)}. ${pay.waiting.length > 0 ? 'You owe nothing right now.' : 'You owe nothing.'}`}
            days={days}
            before={Math.max(month - days, 0)}
            visitor="bee"
            places={[...new Set(paid.map(({ match_id }) => placeOf(match_id)))]}>
            <Button label="Done" style={styles.button} onPress={() => router.dismissTo('/pay')} />
            <Button kind="secondary" label="See this payment" style={styles.button} onPress={() => router.replace({ pathname: '/pay/paid/[batch]', params: { batch } })} />
          </PaidMoment>
        );
      }}
    </PayGate>
  );
}

const styles = StyleSheet.create({ button: { width: '100%', maxWidth: MaxFormWidth } });
