import { useRef, useState } from 'react';

import { signOut } from '@/lib/sign-out';

/** Signs out once, however many times it is pressed, and says while it is working. */
export function useSignOut() {
  const [leaving, setLeaving] = useState(false);
  const busy = useRef(false);

  async function leave() {
    if (busy.current) return;
    busy.current = true;
    setLeaving(true);
    try {
      await signOut();
    } finally {
      busy.current = false;
      setLeaving(false);
    }
  }

  return { leaving, leave };
}
