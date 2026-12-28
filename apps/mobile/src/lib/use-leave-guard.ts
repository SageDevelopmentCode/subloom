import { usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

/** Asks before someone goes back and loses what they changed. */
export function useLeaveGuard(changed: boolean, line = 'Your changes will be lost.') {
  const [leaving, setLeaving] = useState(false);
  usePreventRemove(changed && !leaving, ({ repeat }) => {
    Alert.alert('Leave without saving?', line, [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
    ]);
  });
}
