import { Redirect, Stack, usePathname } from 'expo-router';

import { Colors } from '@/constants/theme';
import type { Side } from '@/lib/account';
import { useSession } from '@/lib/session';
import { UploadsProvider } from '@/lib/uploads';

/** These two are how people sign in, so only the screens after them need an account. */
const SIGNED_OUT = ['account/email', 'account/code'];

export function SignUpLayout({ side }: { side: Side }) {
  const { session, isLoading } = useSession();
  const path = usePathname();
  if (!session && !isLoading && path.startsWith(`/${side}/`) && !SIGNED_OUT.includes(path.slice(side.length + 2))) {
    return <Redirect href="/start" />;
  }

  return (
    <UploadsProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.cream } }}>
        {/* Nothing sensible is behind these two, so swiping back is off. */}
        <Stack.Screen name="review" options={{ gestureEnabled: false }} />
        <Stack.Screen name="checklist" options={{ gestureEnabled: false }} />
      </Stack>
    </UploadsProvider>
  );
}
