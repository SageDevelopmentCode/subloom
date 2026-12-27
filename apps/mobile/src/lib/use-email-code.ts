import { useEffect, useState, type RefObject } from 'react';
import { AccessibilityInfo } from 'react-native';

import type { CodeInputHandle } from '@/components/ui/code-input';
import { explain, markCodeNotSent } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { report } from '@/lib/report';
import { supabase } from '@/lib/supabase';

/** Supabase accepts one email a minute for each person. */
export const WAIT_SECONDS = 60;

/** Emails a sign-in code. Throws when it could not be sent. */
export async function requestCode(email: string) {
  const { error } = await supabase.auth.signInWithOtp({ email: email.trim() });
  if (error) throw markCodeNotSent(error);
}

/** Sends a sign-in code to an email address and checks it. */
export function useEmailCode(boxes: RefObject<CodeInputHandle | null>, sentAt?: number) {
  const [code, setCode] = useState('');
  const [status, setStatus] = useState<'idle' | 'checking' | 'accepted'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [resent, setResent] = useState(false);
  const [readyAt, setReadyAt] = useState(sentAt ? sentAt + WAIT_SECONDS * 1000 : 0);
  const secondsLeft = useSecondsUntil(readyAt);

  return {
    code,
    status,
    error,
    sending,
    secondsLeft,
    resent,
    change(next: string) {
      setCode(next);
      setError(null);
    },
    /** Throws when it could not be sent, so each screen can say so in its own place. */
    async send(email: string, again = false) {
      setSending(true);
      try {
        await requestCode(email);
        setReadyAt(Date.now() + WAIT_SECONDS * 1000);
        setCode('');
        setError(null);
        setResent(again);
        AccessibilityInfo.announceForAccessibility(again ? 'New code sent' : 'Code sent. Check your email.');
      } finally {
        setSending(false);
      }
    },
    /** True when the code was right and the person is now signed in. */
    async verify(email: string, token: string) {
      setStatus('checking');
      setError(null);
      const { error: failure } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'email' });
      if (!failure) {
        setStatus('accepted');
        haptics.success();
        return true;
      }
      setStatus('idle');
      const wrong = failure.code === 'otp_expired' || failure.status === 403;
      if (!wrong) report(failure, 'checking a sign-in code', { typedEmail: email });
      const message = wrong
        ? 'That code did not work. Check the newest email, or send a new code.'
        : explain(failure).replace('Your answers are safe. ', '');
      setError(message);
      AccessibilityInfo.announceForAccessibility(message);
      if (wrong) {
        setCode('');
        boxes.current?.reject();
      }
      return false;
    },
  };
}

function useSecondsUntil(time: number) {
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((time - now) / 1000));
  const waiting = time > now;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [waiting]);
  // A new wait can start long after the last tick.
  const [seen, setSeen] = useState(time);
  if (seen !== time) {
    setSeen(time);
    setNow(time - WAIT_SECONDS * 1000);
  }
  return Math.min(left, WAIT_SECONDS);
}
