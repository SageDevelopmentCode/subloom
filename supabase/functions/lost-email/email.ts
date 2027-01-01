// The words of the emails about getting back in. One to an email that may not be theirs never says a name.
import { letter, plain } from '../_shared/mail.ts';

export type Note = {
  kind: 'got' | 'unreached' | 'soon' | 'done' | 'no' | 'warning' | 'back';
  /** Only once it is sure who reads it. */
  name: string | null;
  /** "tomorrow at 2:14 PM", on the clock of where they work. */
  at_words: string | null;
  /** The email has changed already, or does so right now. */
  changed: boolean;
  /** Our team said yes. If not, someone changed it in Settings. */
  by_team: boolean;
};

export function codeEmail(code: string) {
  const small = 'It works once, for 10 minutes. We will never ask you for it by phone or message. If you did not ask for a code, you can ignore this email.';
  return {
    subject: `${code} is your Subloom code`,
    text: [`Your code is ${code}`, small].join('\n\n'),
    html: letter({ title: 'Your code is', code, lines: ['Type it in the Subloom app.'], small }),
  };
}

/** `link` is only in the warning. */
export function noteEmail(note: Note, link: string | null) {
  const { subject, title, lines, button, small } = wordsOf(note, link);
  const name = plain(note.name);
  const all = [`${name ? `Hi ${name},` : 'Hi,'} ${lines[0]}`, ...lines.slice(1)];
  return {
    subject,
    text: [title, ...all, ...(button ? [`${button.label}: ${button.link}`] : []), small].join('\n\n'),
    html: letter({ title, lines: all, button, small }),
  };
}

type Words = { subject: string; title: string; lines: string[]; button?: { label: string; link: string }; small: string };

function wordsOf({ kind, at_words, changed, by_team }: Note, link: string | null): Words {
  switch (kind) {
    case 'got':
      return {
        subject: 'We got your request',
        title: 'We got your request',
        lines: ['a person on our team checks it within 1 day, weekends included.', 'We call the number on your account, so keep that phone close.'],
        small: 'You can see where it stands in the Subloom app. If you did not ask for this, you can ignore this email.',
      };
    case 'unreached':
      return {
        subject: 'We could not reach you by phone',
        title: 'We could not reach you by phone',
        lines: ['we called the number on your account, and nobody answered.', 'Within 1 day we email you a time for a video call. Have your ID with you then.'],
        small: 'We never ask for a code or a password, on the phone or by email.',
      };
    case 'soon':
      return {
        subject: `Your new email works from ${at_words}`,
        title: 'Almost there',
        lines: [`your new email works from ${at_words}.`, 'We wait a day to keep your account safe. Your days, bench and pay stay where they are.'],
        small: 'We email you again when you can sign in.',
      };
    case 'done':
      return {
        subject: 'Your new email works',
        title: 'You can sign in again',
        lines: ['your new email works now. Open the Subloom app and sign in with it.', 'Everything is where you left it. Your other phones are signed out.'],
        small: 'The photos of you and your ID are deleted within 7 days.',
      };
    case 'no':
      return {
        subject: 'About your request',
        title: 'We could not confirm this is your account',
        lines: ['so we did not change anything.', 'You can try again in the Subloom app. It helps if the photos are sharp and you can answer the phone number on your account.'],
        small: 'The photos you sent are deleted within 7 days.',
      };
    case 'warning':
      return {
        subject: changed ? 'Your Subloom email changed' : 'Your Subloom email is about to change',
        title: changed ? 'Your Subloom email changed' : 'Your Subloom email is about to change',
        lines: [
          by_team
            ? `someone asked us to move your account to a new email. ${changed ? 'It moves now.' : `It moves ${at_words}.`}`
            : 'someone moved your account to a new email, in the settings of the app.',
          `If that was you, there is nothing to do. If it was not you, tell us ${changed ? 'within 7 days' : 'before then'}, and we ${changed ? 'close the account until we have talked to you' : 'stop it'}.`,
        ],
        button: { label: 'This was not me', link: link! },
        small: 'The link opens a page with one button. We never ask for a code or a password there.',
      };
    case 'back':
      return {
        subject: 'Your Subloom email is back',
        title: 'Your email is back',
        lines: ['we put your old email back. Open the Subloom app and sign in with this email.', 'Every phone is signed out, so only you can get in.'],
        small: 'Thank you for telling us.',
      };
  }
}
