import { useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { PayTop } from '@/components/pay/pay-hero';
import { SchoolPay } from '@/components/pay/school-pay';
import { SubPay } from '@/components/pay/sub-pay';
import { EmptyResult } from '@/components/sub-result';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { Screen } from '@/components/ui/screen';
import { Colors } from '@/constants/theme';
import { explainBriefly } from '@/lib/errors';
import { paidIn, paidList, periodWords } from '@/lib/pay';
import { usePays } from '@/lib/pays';
import { report } from '@/lib/report';
import { useIsHeld } from '@/lib/use-held';

/** What is owed and what was paid. The app only keeps track: schools pay subs themselves. */
export default function PayTab() {
  const { pay, school, loadError, refresh } = usePays();
  const held = useIsHeld();
  const [pulling, setPulling] = useState(false);
  const days = pay ? paidIn(paidList(pay.days), 'month', pay.today).reduce((sum, one) => sum + one.days.length, 0) : 0;

  async function pull() {
    setPulling(true);
    try {
      await refresh();
    } catch (error) {
      report(error, 'looking for new pay');
    } finally {
      setPulling(false);
    }
  }

  return (
    <Screen
      gap={18}
      hero={<PayTop title={school ? 'Pay' : 'My pay'} above={pay ? periodWords('month', pay.today) : ' '} fruit={days} back={held} />}
      refreshControl={<RefreshControl refreshing={pulling} tintColor={Colors.leaf} colors={[Colors.leaf]} onRefresh={pull} />}>
      {!!loadError && (
        <>
          <Problem>{explainBriefly(loadError)}</Problem>
          {!pay && <Button kind="secondary" label="Try again" busy={pulling} onPress={pull} />}
        </>
      )}
      {!pay && !loadError && (
        <View accessible accessibilityLabel="Loading" style={styles.loading}>
          <EmptyResult opacity={0.8} />
          <EmptyResult opacity={0.4} />
        </View>
      )}
      {pay && (school ? <SchoolPay pay={pay} /> : <SubPay pay={pay} />)}
    </Screen>
  );
}

const styles = StyleSheet.create({ loading: { gap: 11 } });
