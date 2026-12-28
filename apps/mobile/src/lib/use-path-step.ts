import { usePathname } from 'expo-router';
import { useState } from 'react';

/** Which of these pages is open, from 1. For a layout with one question to a page. */
export function usePathStep(paths: readonly string[]): number {
  const at = paths.indexOf(usePathname()) + 1;
  // While another screen slides over this one the path is no longer a question. Keep showing the last.
  const [shown, setShown] = useState(at || 1);
  if (at && at !== shown) setShown(at);
  return at || shown;
}
