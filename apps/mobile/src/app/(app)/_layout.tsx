import { Stack } from 'expo-router';
import { useEffect } from 'react';

import { PAID_SKY } from '@/components/art/basket-scene';
import { ROW_SKY } from '@/components/art/row-scene';
import { Colors } from '@/constants/theme';
import { useAlerts } from '@/lib/alerts';
import { DaysProvider } from '@/lib/days';
import { FindProvider } from '@/lib/finding';
import { landSignedOut } from '@/lib/land';
import { MatchesProvider } from '@/lib/matches';
import { PaysProvider } from '@/lib/pays';
import { useSession } from '@/lib/session';
import { useGuard } from '@/lib/use-guard';

/** Screens in this folder are only reachable when signed in. */
export default function AppLayout() {
  const { session, isLoading } = useSession();
  useAlerts(!!session && !isLoading);
  useGuard();
  const out = !session && !isLoading;
  // By hand, or because their email changed.
  useEffect(() => {
    if (out) landSignedOut();
  }, [out]);
  if (out) return null;
  return (
    <MatchesProvider>
      <DaysProvider>
        <PaysProvider>
          <FindProvider>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.cream } }}>
              <Stack.Screen name="find/filters" options={{ presentation: 'modal' }} />
              <Stack.Screen name="day/[id]/covered" options={{ animation: 'fade', contentStyle: { backgroundColor: Colors.sky } }} />
              <Stack.Screen name="paused/index" options={{ animation: 'fade', gestureEnabled: false }} />
              <Stack.Screen name="paused/back" options={{ animation: 'fade', gestureEnabled: false, contentStyle: { backgroundColor: Colors.sky } }} />
              <Stack.Screen name="day/[id]/done" options={{ animation: 'fade', gestureEnabled: false, contentStyle: { backgroundColor: ROW_SKY } }} />
              <Stack.Screen name="pay/up/[batch]" options={{ animation: 'fade', gestureEnabled: false, contentStyle: { backgroundColor: PAID_SKY } }} />
              <Stack.Screen name="pay/yes/[batch]" options={{ animation: 'fade', gestureEnabled: false, contentStyle: { backgroundColor: PAID_SKY } }} />
            </Stack>
          </FindProvider>
        </PaysProvider>
      </DaysProvider>
    </MatchesProvider>
  );
}
