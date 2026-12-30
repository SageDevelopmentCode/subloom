'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

const EVERY = 30_000;

/** Looks for something new while someone is watching. */
export function KeepFresh() {
  const router = useRouter();
  useEffect(() => {
    // Without a connection, Next would leave the page.
    const look = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) router.refresh();
    };
    const timer = setInterval(look, EVERY);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [router]);
  return null;
}
