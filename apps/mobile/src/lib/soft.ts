import { useReducedMotion } from 'react-native-reanimated';

// eslint-disable-next-line react-hooks/rules-of-hooks -- It is one value that is fixed when the app starts, not state.
const still = useReducedMotion();

/**
 * How something comes in, or nothing at all with reduced motion. Reanimated ends a fade at once then, and on Android
 * what should have faded in stays invisible.
 */
export const soft = <T,>(entering: T) => (still ? undefined : entering);
