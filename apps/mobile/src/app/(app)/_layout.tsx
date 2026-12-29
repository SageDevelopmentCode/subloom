import { Redirect, Stack } from 'expo-router';

import { ROW_SKY } from '@/components/art/row-scene';
import { Colors } from '@/constants/theme';
import { useAlerts } from '@/lib/alerts';
import { DaysProvider } from '@/lib/days';
import { FindProvider } from '@/lib/finding';
import { MatchesProvider } from '@/lib/matches';
import { useSession } from '@/lib/session';

/** Screens in this folder are only reachable when signed in. */
export default function AppLayout() {
  const { session, isLoading } = useSession();
  useAlerts(!!session && !isLoading);
  if (!session && !isLoading) return <Redirect href="/start" />;
  return (
    <MatchesProvider>
      <DaysProvider>
        <FindProvider>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.cream } }}>
            <Stack.Screen name="find/filters" options={{ presentation: 'modal' }} />
            <Stack.Screen name="day/[id]/covered" options={{ animation: 'fade', contentStyle: { backgroundColor: Colors.sky } }} />
            <Stack.Screen name="day/[id]/done" options={{ animation: 'fade', gestureEnabled: false, contentStyle: { backgroundColor: ROW_SKY } }} />
          </Stack>
        </FindProvider>
      </DaysProvider>
    </MatchesProvider>
  );
}
