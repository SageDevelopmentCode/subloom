import { Redirect, Stack, usePathname } from 'expo-router';

import { Colors } from '@/constants/theme';
import { useSession } from '@/lib/session';
import { UploadsProvider } from '@/lib/uploads';

/** These two are how people sign in, so only the screens after them need an account. */
const SIGNED_OUT = ['/school/account/email', '/school/account/code'];

export default function SchoolLayout() {
  const { session, isLoading } = useSession();
  const path = usePathname();
  if (!session && !isLoading && path.startsWith('/school/') && !SIGNED_OUT.includes(path)) {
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
