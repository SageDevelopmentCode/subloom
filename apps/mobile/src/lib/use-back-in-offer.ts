import { useEffect, useState } from 'react';

import { askIfOffered, wasOffered } from '@/lib/back-in-api';
import { report } from '@/lib/report';

/** Whether to say "Cannot open it". */
export function useBackInOffer(): boolean {
  const [offered, setOffered] = useState(wasOffered);
  useEffect(() => {
    askIfOffered().then(setOffered, (error) => report(error, 'looking if people can get back in'));
  }, []);
  return offered;
}
