// The words of the emails between a school and a sub.
import { letter, plain } from '../_shared/mail.ts';

export type Match = {
  to_name: string;
  to_email: string;
  school_name: string;
  city: string | null;
  sub_name: string;
  days: string[];
  hourly_rate: number;
  said_yes: boolean;
  /** What the other side did last. Only for the 'news' email. */
  news: string | null;
  to_school: boolean;
};

/** A sub that asked to join a bench. */
export type Asked = Pick<Match, 'to_name' | 'to_email' | 'school_name' | 'city' | 'sub_name' | 'days' | 'hourly_rate'>;

const DAYS: Record<string, string> = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday' };

/** A school asks a sub to join its bench. */
export function inviteEmail(match: Match) {
  const school = plain(match.school_name) ?? 'A school near you';
  const city = plain(match.city);
  const days = everyWeek(match.days);
  return write(match, `${school} wants you on their bench`, [
    `${school}${city ? ` in ${city}` : ''} is looking for a sub on ${days}, at $${match.hourly_rate} an hour.`,
    'Open the Subloom app to see their message and answer.',
  ], 'You have 5 days. Saying no never hurts your profile.');
}

/** The sub's yes or no, for the school. */
export function answerEmail(match: Match) {
  const sub = plain(match.sub_name) ?? 'Your sub';
  const first = sub.split(' ')[0];
  return match.said_yes
    ? write(match, `${first} said yes`, [`${sub} would like to join your bench.`, 'Open the Subloom app to take the next step.'], 'You can stop at any time before you hire.')
    : write(match, `${first} can't this time`, [`${sub} can't join your bench right now.`, 'Open the Subloom app to see who else is free.'], 'A no is about their schedule more often than about a school.');
}

/** A sub asks a school. */
export function requestEmail(asked: Asked) {
  const sub = plain(asked.sub_name) ?? 'A sub near you';
  const first = sub.split(' ')[0];
  return write(asked, `${first} wants to join your bench`, [
    `${sub} found your school on Subloom. They can help on ${everyWeek(asked.days)}, at $${asked.hourly_rate} an hour.`,
    'Open the Subloom app to see their profile and answer.',
  ], 'You have 7 days. You can say not now, and we will tell them kindly.');
}

/** A school's no. A yes goes out as news. */
export function requestNoEmail(asked: Asked) {
  const school = plain(asked.school_name) ?? 'The school you asked';
  return write(asked, `${school} is not adding subs right now`, [
    `${school} is not adding subs right now. It is about their bench more often than about you.`,
    'Open the Subloom app to see other schools near you.',
  ], 'You can ask them again in 30 days.');
}

/** What changed since they last looked. It never says what a message was about. */
const NEWS: Record<string, (from: string) => [title: string, line: string]> = {
  request_yes: (from) => [`${from} said yes`, 'You can talk to each other now. Open the Subloom app to say hello.'],
  message: (from) => [`${from} sent you a message`, 'Open the Subloom app to read it and answer.'],
  interview_times: (from) => [`${from} wants to talk by video`, 'Open the Subloom app and tap the time that works for you.'],
  interview_picked: (from) => [`Your interview with ${from} is set`, 'Open the Subloom app to see when it is.'],
  interview_refused: (from) => [`${from} needs another interview time`, 'Open the Subloom app to offer new times.'],
  check_ordered: (from) => [`${from} ordered your background check`, 'Look for an email from the company they picked. You never pay for it.'],
  check_saved: (from) => [`${from} finished your background check`, 'You are one step closer. Open the Subloom app to see what comes next.'],
  check_renewed: (from) => [`${from} renewed your background check`, 'You stay on their bench. There is nothing you need to do.'],
  visit_times: (from) => [`${from} wants to show you around`, 'Open the Subloom app and tap the time that works for you.'],
  visit_picked: (from) => [`${from} picked a time to visit`, 'Open the Subloom app to see when they are coming.'],
  visit_refused: (from) => [`${from} needs another time to visit`, 'Open the Subloom app to offer new times.'],
  bench: (from) => [`You are on the bench at ${from}`, 'You can see each other\'s full name and phone number in the Subloom app now.'],
};

/** Null for what isn't worth an email, such as a step the school finished on its own. */
export function newsEmail(match: Match) {
  const from = (match.to_school ? plain(match.sub_name) : plain(match.school_name)) ?? (match.to_school ? 'Your sub' : 'Your school');
  const words = NEWS[match.news ?? '']?.(from);
  return words ? write(match, words[0], [`${words[0]}.`, words[1]], 'We send one email until you open the app again.') : null;
}

function write(match: Pick<Match, 'to_name'>, title: string, lines: string[], small: string) {
  const first = plain(match.to_name);
  const hello = first ? `Hi ${first},` : 'Hi,';
  return {
    subject: title.replace(/[\r\n]+/g, ' '),
    text: [hello, ...lines, small].join('\n\n'),
    html: letter({ title, lines: [`${hello} ${lines[0]}`, ...lines.slice(1)], small }),
  };
}

/** "Mondays and Thursdays", whatever order they came in. */
const everyWeek = (days: string[]) => listed(Object.keys(DAYS).filter((day) => days.includes(day)).map((day) => `${DAYS[day]}s`));

/** "Mondays, Tuesdays and Fridays" */
function listed(words: string[]): string {
  return words.length < 2 ? (words[0] ?? 'some days') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}
