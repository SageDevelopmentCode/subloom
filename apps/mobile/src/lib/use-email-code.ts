import { useEffect, useState, type RefObject } from 'react';
import { AccessibilityInfo } from 'react-native';

import type { CodeInputHandle } from '@/components/ui/code-input';
import { explainBriefly, markCodeNotSent } from '@/lib/errors';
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

/** How a code is sent and checked. Both throw when that did not work, and a wrong code is no failure. */
export type CodeWay = { send: (email: string) => Promise<unknown>; check: (email: string, code: string) => Promise<boolean> };

const SIGN_IN: CodeWay = {
  send: requestCode,
  async check(email, token) {
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'email' });
    if (error && error.code !== 'otp_expired' && error.status !== 403) throw error;
    // Someone who may not come in has a status of 403 too.
    if (error?.code === 'user_banned') throw error;
    return !error;
  },
};

/** Sends a code to an email address and checks it. A sign-in code, unless it comes with a way of its own. */
export function useEmailCode(boxes: RefObject<CodeInputHandle | null>, sentAt?: number, way: CodeWay = SIGN_IN) {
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
        await way.send(email);
        setReadyAt(Date.now() + WAIT_SECONDS * 1000);
        setCode('');
        setError(null);
        setResent(again);
        AccessibilityInfo.announceForAccessibility(again ? 'New code sent' : 'Code sent. Check your email.');
      } finally {
        setSending(false);
      }
    },
    /** True when the code was right. After a sign-in code the person is now signed in. */
    async verify(email: string, token: string) {
      setStatus('checking');
      setError(null);
      let message = 'That code did not work. Check the newest email, or send a new code.';
      let wrong = true;
      try {
        if (await way.check(email, token)) {
          setStatus('accepted');
          haptics.success();
          return true;
        }
      } catch (failure) {
        report(failure, 'checking a code', way === SIGN_IN ? { typedEmail: email } : {});
        message = explainBriefly(failure);
        wrong = false;
      }
      setStatus('idle');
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
