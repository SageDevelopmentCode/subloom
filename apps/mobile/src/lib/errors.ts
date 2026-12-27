/** Turns whatever went wrong into one sentence that says what to do next. */
export function explain(error: unknown): string {
  const { code = '', hint = '', status } = (error ?? {}) as {
    code?: string;
    hint?: string;
    status?: number;
  };

  if (hint === 'locked') return 'Your answers are locked while we check them.';
  if (hint === 'own_email') return 'A reference has to be someone else.';
  if (hint === 'too_many') return 'That is the most you can add. Remove one to add another.';
  if (hint === 'too_many_emails') return 'That is a lot of emails for one day. Try again tomorrow.';
  if (hint === 'too_soon') return 'It is too early for a reminder. Give them three days.';
  if (hint === 'already_asked') return 'You already asked someone from this place.';
  if (hint === 'email_not_sent') return 'We could not send the email. Everything else is saved. Try again in a few minutes.';
  if (hint === 'incomplete') return 'One of the steps is not finished yet.';
  if (hint === 'code_not_sent') return 'We could not send your code. Your answers are safe. Try again in a few minutes.';

  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || status === 429) {
    return 'That was a lot of tries. Wait a minute, then try again.';
  }
  if (code === 'email_address_invalid') return 'That email does not work. Check the spelling.';
  if (isOffline(error)) return 'No connection. Your answers are safe. Check your internet and try again.';

  return 'Something went wrong on our side. Your answers are safe. Try again.';
}

/** Part of normal use, so the team doesn't need to hear about it. `explain` has a real answer for each of these. */
export function isExpected(error: unknown): boolean {
  const { code = '', hint = '' } = (error ?? {}) as { code?: string; hint?: string };
  // An email that didn't go out is reported by the function that sends it.
  const answered = ['locked', 'incomplete', 'own_email', 'too_many', 'too_many_emails', 'too_soon', 'already_asked', 'email_not_sent'];
  return answered.includes(hint) || code === 'email_address_invalid' || isOffline(error);
}

/** Supabase uses the same error for "no internet" and "our server failed". Only the second has a status of 500 or more. */
export function isOffline(error: unknown): boolean {
  const { name = '', message = '', status = 0 } = (error ?? {}) as { name?: string; message?: string; status?: number };
  if (status >= 500) return false;
  return (
    name === 'AuthRetryableFetchError' ||
    name === 'FunctionsFetchError' ||
    /network request failed|failed to fetch|fetch failed|network connection|timed out|could not connect|unable to resolve|offline/i.test(message)
  );
}

/** Marks a server failure while emailing a code, so `explain` can say that instead of something vague. */
export function markCodeNotSent<T extends { status?: number }>(failure: T): T {
  return (failure.status ?? 0) >= 500 ? Object.assign(failure, { hint: 'code_not_sent' }) : failure;
}

/** Turns whatever was thrown into words for the team. */
export function describe(error: unknown): { message: string; code?: string } {
  if (typeof error !== 'object' || error === null) return { message: String(error) };
  const { name = '', message = '', code, status, stack } = error as {
    name?: string;
    message?: string;
    code?: string | number;
    status?: number;
    stack?: string;
  };
  const label = code ?? status;
  const text = [name && name !== 'Error' ? name : '', message].filter(Boolean).join(': ') || 'No message';
  if (label !== undefined && label !== '') return { message: text, code: String(label) };
  // A mistake in our own code says little without the place it happened.
  const places = (stack ?? '').split('\n').map((line) => line.trim()).filter((line) => /^at |@/.test(line) && !message.includes(line));
  return { message: [text, ...places.slice(0, 3)].join('\n') };
}
