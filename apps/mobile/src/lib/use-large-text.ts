import { useWindowDimensions } from 'react-native';

/** True when the phone's text size is big enough that three labels no longer fit side by side. */
export function useLargeText(): boolean {
  return useWindowDimensions().fontScale > 1.2;
}
