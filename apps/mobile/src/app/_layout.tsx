import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { CrashScreen } from '@/components/crash-screen';
import { Colors } from '@/constants/theme';
import { watchForErrors } from '@/lib/report';
import { SessionProvider } from '@/lib/session';

// The opening screen hides it once its own first frame is ready.
SplashScreen.preventAutoHideAsync();
watchForErrors();

export { CrashScreen as ErrorBoundary };

export default function RootLayout() {
  // A link can open the app on another page. The opening screen never shows then, so it can't hide this.
  const path = usePathname();
  useEffect(() => {
    if (path !== '/') SplashScreen.hide();
  }, [path]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <SessionProvider>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.cream } }}>
            <Stack.Screen name="index" options={{ animation: 'fade', contentStyle: { backgroundColor: Colors.sky } }} />
            <Stack.Screen name="start" options={{ animation: 'fade' }} />
          </Stack>
        </SessionProvider>
        <StatusBar style="dark" />
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
