import { Redirect, Stack } from 'expo-router';

import { useSession } from '@/lib/session';

/** Screens in this folder are only reachable when signed in. */
export default function AppLayout() {
  const { session, isLoading } = useSession();
  if (!session && !isLoading) return <Redirect href="/start" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
