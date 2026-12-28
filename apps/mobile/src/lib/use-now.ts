import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** The time, kept up to date while a screen is open, so "in 10 minutes" turns into "now" by itself. */
export function useNow(every = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, every);
    const listener = AppState.addEventListener('change', (state) => state === 'active' && tick());
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, [every]);
  return now;
}
