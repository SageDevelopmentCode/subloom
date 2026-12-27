import type { ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { FlowerLogo } from '@/components/art/flower-logo';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Colors, Gutter, MaxFormWidth } from '@/constants/theme';
import { report } from '@/lib/report';

/** Shown instead of a screen that broke. Uses nothing from the providers, since they may have broken too. */
export function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    report(error, 'showing a screen');
    // It can break before the opening screen has hidden this.
    SplashScreen.hide();
  }, [error]);

  return (
    <View style={styles.screen}>
      <FlowerLogo width={72} height={72} />
      <View style={styles.words} accessibilityRole="alert">
        <Text type="title" style={styles.center}>
          This screen did not open
        </Text>
        <Text type="lead" color="muted" style={styles.center}>
          Something went wrong on our side. We have been told about it.
        </Text>
      </View>
      <Button label="Try again" onPress={retry} style={styles.button} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24, padding: Gutter, backgroundColor: Colors.cream },
  words: { gap: 6 },
  center: { textAlign: 'center' },
  button: { alignSelf: 'stretch', maxWidth: MaxFormWidth },
});
