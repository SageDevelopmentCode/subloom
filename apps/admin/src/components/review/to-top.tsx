'use client';

import { useEffect } from 'react';

/**
 * Brings what just happened into view. Answering twice on the same page leaves it scrolled down at
 * the buttons, where the message at the top can't be seen.
 */
export function ToTop({ after }: { /** Changes with every answer. */ after: string }) {
  useEffect(() => {
    // In braces, because newer browsers return a promise and React wants nothing back.
    window.scrollTo({ top: 0 });
  }, [after]);
  return null;
}
