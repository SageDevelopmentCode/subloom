import { Alert, Linking } from 'react-native';

import { pickFile, pickPhoto, takePhoto } from '@/lib/pick';
import { report } from '@/lib/report';
import type { Picked } from '@/lib/upload';

/** Runs one way of choosing a file, and explains what to do when the phone says no. */
export async function choose(from: 'camera' | 'photos' | 'files', name?: string): Promise<Picked | null> {
  try {
    if (from === 'camera') return await takePhoto(name);
    return await (from === 'photos' ? pickPhoto(name) : pickFile());
  } catch (error) {
    if (error instanceof Error && error.message === 'denied') askForCamera();
    else {
      report(error, `choosing a file (${from})`);
      if (from === 'camera') Alert.alert('No camera here', 'Choose a photo or a file instead.');
      else Alert.alert('We could not open that', 'Try another photo or file.');
    }
    return null;
  }
}

export function askForCamera() {
  Alert.alert('Camera is off', 'Turn the camera on for Subloom in Settings, then come back.', [
    { text: 'Not now', style: 'cancel' },
    { text: 'Open Settings', onPress: () => Linking.openSettings() },
  ]);
}
