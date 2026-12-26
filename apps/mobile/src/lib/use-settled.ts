import { useEffect, useState } from 'react';

/** True only once `value` has been true for `delay` ms, so quick work doesn't flash a spinner. The website uses it too. */
export function useSettled(value: boolean, delay = 200): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!value) return;
    const timer = setTimeout(() => setSettled(true), delay);
    return () => {
      clearTimeout(timer);
      setSettled(false);
    };
  }, [value, delay]);
  return value && settled;
}
