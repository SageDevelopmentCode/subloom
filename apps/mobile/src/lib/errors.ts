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
  if (hint === 'your_email') return 'That is your own email. Enter theirs.';
  if (hint === 'already_here') return 'They are already on your bench, or on their way to it.';
  if (hint === 'already_added') return 'You already invited this email. See In progress.';
  if (hint === 'sub_gone') return 'This sub is not on Subloom right now.';
  if (hint === 'sub_changed') return 'They just changed their free times or rate. Go back and look again.';
  if (hint === 'already_invited') return 'You already invited them. Their answer will show in Chat.';
  if (hint === 'asked_recently') return 'You asked them not long ago. Try again later.';
  if (hint === 'too_many_invites') return 'You have 20 invites waiting, which is the most. Take one back or wait for an answer.';
  if (hint === 'invite_gone') return 'This invite is over. It may have run out of time, or been taken back.';
  if (hint === 'match_gone') return 'This chat has ended, so nothing more can change here.';
  if (hint === 'out_of_step') return 'Something just changed. Look again at what comes next.';
  if (hint === 'time_passed') return 'One of those times has passed. Pick another one.';
  if (hint === 'check_date') return 'That date does not work. It has to be in the last year.';
  if (hint === 'no_ssn') return 'That looks like a Social Security number. Never send one in a chat.';
  if (hint === 'too_many_messages') return 'That was a lot of messages at once. Wait a minute, then try again.';
  if (hint === 'already_reported') return 'We have your reports and are reading them.';
  if (hint === 'incomplete') return 'One of the steps is not finished yet.';
  if (hint === 'you_paused') return 'Your profile is paused. End the pause first, then ask.';
  if (hint === 'school_gone') return 'This school is not looking for subs right now.';
  if (hint === 'in_touch') return 'You two are already in touch. See Chat.';
  if (hint === 'asked_school') return 'You asked this school not long ago. Try again later.';
  if (hint === 'too_many_requests') return 'You have 5 requests waiting, which is the most. Take one back or wait for an answer.';
  if (hint === 'school_changed') return 'The days or your rate just changed. Look again, then ask.';
  if (hint === 'request_gone') return 'This request is over. It may have run out of time, or been taken back.';
  if (hint === 'sub_paused') return 'They are taking a break. You can invite them when they are back.';
  if (hint === 'day_closed') return 'That day can not be changed.';
  if (hint === 'day_booked') return 'You are booked that day. Open it to say you can not make it.';
  if (hint === 'day_over') return 'That day is over, or almost.';
  if (hint === 'day_gone') return 'This day changed. Look again.';
  if (hint === 'day_started') return 'This day already started. Call the school instead.';
  if (hint === 'day_going') return 'This day is still going. You can check the hours after it.';
  if (hint === 'sub_is_in') return 'They already clocked in. Talk to them first.';
  if (hint === 'wait_a_little') return 'Give them a few more minutes. You can call them now.';
  if (hint === 'too_early') return 'You can clock in 30 minutes before the start.';
  if (hint === 'times_odd') return 'Those times do not fit this day. Look at them once more.';
  if (hint === 'review_closed') return 'Reviews are open for a week after the day.';
  if (hint === 'review_gone') return 'This review is not here any more. Look again.';
  if (hint === 'review_late') return 'The time to ask about this review is over.';
  if (hint === 'answer_late') return 'The two days to answer are over.';
  if (hint === 'already_out') return 'You already asked for that teacher on that day. See Days.';
  if (hint === 'teacher_gone') return 'This teacher is not on your list any more.';
  if (hint === 'teacher_has_day') return 'They have a day that is still open. Cancel it first.';
  if (hint === 'too_many_teachers') return 'Forty teachers is the most. Remove one to add another.';
  if (hint === 'ask_gone') return 'This request is over.';
  if (hint === 'already_booked') return 'You are booked at another school at that time.';
  if (hint === 'check_ran_out') return 'Your background check runs out before that day. Ask the school for a new one.';
  if (hint === 'pay_changed') return 'This just changed. Look at the amount again.';
  if (hint === 'pay_gone') return 'This payment changed. Look again.';
  if (hint === 'pay_answered') return 'They already answered, so it stays as it is.';
  if (hint === 'pay_too_soon') return 'Give the school three days first.';
  if (hint === 'date_odd') return 'That date does not fit. Pick one from the last day worked until today.';
  if (hint === 'amount_odd') return 'Enter what you got. It has to be less than the full amount.';
  if (hint === 'same_hours') return 'Those are the hours we already have.';
  if (hint === 'already_told') return 'You already told them. See what they say first.';
  if (hint === 'held') return 'Our team has you paused, so this has to wait. See what you can do now.';
  if (hint === 'sub_away') return 'This sub is not available right now.';
  if (hint === 'not_available') return 'They are not available right now. We can\'t share why.';
  if (hint === 'report_closed') return 'This report is closed. If there is something new, send a new one.';
  if (hint === 'pause_over') return 'This pause is over. Close the app and open it again.';
  if (hint === 'school_closed') return 'Your school is closed that day. Open it first, in Days.';
  if (hint === 'pay_choice') return 'A day starts in less than 24 hours now. Say if you pay for the short notice.';
  if (hint === 'not_in') return 'You are not clocked in yet, so nobody expects you to stay.';
  if (hint === 'taken_over') return 'Someone is with the kids already, so you can go.';
  if (hint === 'rest_taken') return 'Someone said yes to the rest of the day. Stay until they are there.';
  if (hint === 'too_little_left') return 'The day is almost over, so nobody can come in time. Ask someone at your school.';
  if (hint === 'back_in_off') return 'This is not open yet. Try again later.';
  if (hint === 'back_in_gone') return 'This took a few days, so check your new email once more. The rest is saved.';
  if (hint === 'bad_email') return 'That email does not work. Check the spelling.';
  if (hint === 'same_email') return 'Those are the same email. Use another one.';
  if (hint === 'code_too_soon') return 'We just sent a code. Wait a minute before the next one.';
  if (hint === 'too_many_codes') return 'That was a lot of codes. Try again in an hour or so.';
  if (hint === 'too_many_photos') return 'That was a lot of photos. Try again in a few days.';
  if (hint === 'too_many_asks') return 'You asked us three times in 30 days, which is the most. Try again later.';
  if (hint === 'change_waiting') return 'A change of your email is under way. Finish that one first.';
  if (hint === 'swap_again') return 'That took a while. Start again with a code to the email you have now.';
  if (hint === 'team_email') return 'Our own team changes its emails by hand.';
  if (hint === 'delete_later') return 'Your email just changed. To keep your account safe, you can delete it 7 days after that.';
  if (hint === 'frozen' || code === 'user_banned') return 'This account is closed for now, to keep it safe. Our team calls the number on it.';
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
  const answered = [
    ...['locked', 'incomplete', 'own_email', 'too_many', 'too_many_emails', 'too_soon', 'already_asked', 'email_not_sent'],
    ...['sub_gone', 'sub_changed', 'already_invited', 'asked_recently', 'too_many_invites', 'invite_gone'],
    ...['your_email', 'already_here', 'already_added'],
    ...['match_gone', 'out_of_step', 'time_passed', 'check_date', 'no_ssn', 'too_many_messages', 'already_reported'],
    ...['you_paused', 'school_gone', 'in_touch', 'asked_school', 'too_many_requests', 'school_changed', 'request_gone', 'sub_paused', 'day_closed'],
    ...['day_booked', 'day_over', 'day_gone', 'day_started', 'already_out', 'teacher_gone', 'teacher_has_day', 'too_many_teachers'],
    ...['ask_gone', 'already_booked', 'check_ran_out', 'day_going', 'sub_is_in', 'wait_a_little', 'too_early', 'times_odd', 'review_closed', 'review_gone', 'review_late', 'answer_late'],
    ...['pay_changed', 'pay_gone', 'pay_answered', 'pay_too_soon', 'date_odd', 'amount_odd', 'same_hours', 'already_told'],
    ...['held', 'sub_away', 'not_available', 'report_closed', 'pause_over'],
    ...['back_in_off', 'back_in_gone', 'bad_email', 'same_email', 'code_too_soon', 'too_many_codes', 'too_many_photos', 'too_many_asks'],
    ...['change_waiting', 'swap_again', 'team_email', 'delete_later', 'frozen'],
    ...['school_closed', 'pay_choice', 'not_in', 'taken_over', 'rest_taken', 'too_little_left'],
  ];
  return answered.includes(hint) || ['email_address_invalid', 'user_banned'].includes(code) || isOffline(error);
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

/**
 * Adds what a server function answered to its error, so `explain` can say why. The answer is known by what it can do:
 * the one Expo's fetch gives is not an `instanceof Response`.
 */
export async function withAnswer<T extends { context?: unknown }>(error: T): Promise<T & { status?: number; hint?: string }> {
  const answer = error.context as Partial<Response> | null | undefined;
  if (typeof answer?.json !== 'function') return error;
  // eslint-disable-next-line no-restricted-syntax -- An answer without a hint is still an error, and whoever called reports it.
  const { hint } = (await answer.json().catch(() => null)) ?? {};
  return Object.assign(error, { status: answer.status, hint });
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

/** The same, for a place where nothing was filled in that could be lost. */
export const explainBriefly = (error: unknown) => explain(error).replace('Your answers are safe. ', '');
