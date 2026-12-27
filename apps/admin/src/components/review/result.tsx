import { ButtonLink } from '@/components/ui/button';
import { Notice } from '@/components/ui/card';
import { emailsOff } from '@/lib/env';
import { statusOf } from '@/lib/format';

import styles from './review.module.css';
import { SendAgain } from './send-again';
import { ToTop } from './to-top';

type ResultProps = {
  signUp: { id: string; status: string; email: string | null; reviews: { id: string; decision: string; emailed_at: string | null }[] };
  /** Just answered, so say what happened and offer the next one. */
  justDone: boolean;
  next: string | null;
  sendAgain: (id: string) => Promise<string | null>;
};

export function Result({ signUp, justDone, next, sendAgain }: ResultProps) {
  const latest = signUp.reviews[0];
  if (!latest || latest.decision !== signUp.status) return null;
  if (!latest.emailed_at) return <SendAgain id={signUp.id} off={emailsOff()} sendAgain={sendAgain} />;
  if (!justDone) return null;
  const { value, label } = statusOf(signUp.status);
  return (
    <div className={styles.result}>
      <ToTop after={latest.id} />
      <Notice icon="check">
        {value === 'needs_more' ? 'Sent.' : `${label}.`} We emailed {signUp.email}.
      </Notice>
      <ButtonLink kind="primary" href={next ?? '/'}>
        {next ? 'Next one' : 'See the list'}
      </ButtonLink>
    </div>
  );
}
