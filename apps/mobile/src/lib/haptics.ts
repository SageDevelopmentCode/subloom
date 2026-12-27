import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Haptics are a bonus. A device without them, or with them turned off, must never cause an error.
// eslint-disable-next-line no-restricted-syntax -- See above.
const quietly = (work: Promise<void>) => void work.catch(() => {});

export const haptics = {
  /** A button going down. */
  press() {
    quietly(
      Platform.OS === 'android'
        ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Virtual_Key)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    );
  },
  /** A choice or a slider moving by one. */
  select() {
    quietly(
      Platform.OS === 'android'
        ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Clock_Tick)
        : Haptics.selectionAsync()
    );
  },
  success() {
    quietly(
      Platform.OS === 'android'
        ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm)
        : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    );
  },
  error() {
    quietly(
      Platform.OS === 'android'
        ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Reject)
        : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
    );
  },
};
