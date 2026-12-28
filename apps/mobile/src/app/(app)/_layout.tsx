import { Redirect, Stack } from 'expo-router';

import { FindProvider } from '@/lib/finding';
import { MatchesProvider } from '@/lib/matches';
import { useSession } from '@/lib/session';

/** Screens in this folder are only reachable when signed in. */
export default function AppLayout() {
  const { session, isLoading } = useSession();
  if (!session && !isLoading) return <Redirect href="/start" />;
  return (
    <MatchesProvider>
      <FindProvider>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="find/filters" options={{ presentation: 'modal' }} />
        </Stack>
      </FindProvider>
    </MatchesProvider>
  );
}
