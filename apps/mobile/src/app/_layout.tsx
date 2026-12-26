import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { Colors } from '@/constants/theme';
import { SessionProvider } from '@/lib/session';

// The opening screen hides it once its own first frame is ready.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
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
