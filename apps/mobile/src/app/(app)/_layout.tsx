import { Stack } from 'expo-router';

/** Screens in this folder are only reachable when signed in. The root layout guards them. */
export default function AppLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
