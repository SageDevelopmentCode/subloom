import { Stack } from 'expo-router';

import { GATE_SKY } from '@/components/art/gate-scene';
import { Colors } from '@/constants/theme';

/** For someone who can't open their old email. Nobody has to be signed in here. */
export default function BackInLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.cream } }}>
      <Stack.Screen name="status" options={{ animation: 'fade' }} />
      <Stack.Screen name="welcome" options={{ animation: 'fade', gestureEnabled: false, contentStyle: { backgroundColor: GATE_SKY } }} />
    </Stack>
  );
}
