/** Turns whatever went wrong into one sentence that says what to do next. */
export function explain(error: unknown): string {
  const { message = '', code = '', hint = '', status } = (error ?? {}) as {
    message?: string;
    code?: string;
    hint?: string;
    status?: number;
  };

  if (hint === 'locked') return 'Your answers are locked while we check them.';
  if (hint === 'incomplete') return 'One of the steps is not finished yet.';
  if (hint === 'code_not_sent') return 'We could not send your code. Your answers are safe. Try again in a few minutes.';

  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || status === 429) {
    return 'That was a lot of tries. Wait a minute, then try again.';
  }
  if (code === 'email_address_invalid') return 'That email does not work. Check the spelling.';
  if (isOffline(error)) return 'No connection. Your answers are safe. Check your internet and try again.';

  console.warn('Unexpected error', code, message);
  return 'Something went wrong on our side. Your answers are safe. Try again.';
}

/** Supabase uses the same error for "no internet" and "our server failed". Only the second has a status of 500 or more. */
export function isOffline(error: unknown): boolean {
  const { name = '', message = '', status = 0 } = (error ?? {}) as { name?: string; message?: string; status?: number };
  if (status >= 500) return false;
  return (
    name === 'AuthRetryableFetchError' ||
    /network request failed|failed to fetch|fetch failed|network connection|timed out|could not connect|unable to resolve|offline/i.test(message)
  );
}

/** Marks a server failure while emailing a code, so `explain` can say that instead of something vague. */
export function markCodeNotSent<T extends { status?: number }>(failure: T): T {
  return (failure.status ?? 0) >= 500 ? Object.assign(failure, { hint: 'code_not_sent' }) : failure;
}
