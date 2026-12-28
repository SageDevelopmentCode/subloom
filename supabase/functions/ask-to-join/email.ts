// The words of the email to someone a school already knows.
import { letter, plain } from '../_shared/mail.ts';

type Ask = { toName: string; toEmail: string; schoolName: string; city: string | null; personName: string; link: string; remind: boolean };

export function joinEmail({ toName, toEmail, schoolName, city, personName, link, remind }: Ask) {
  const first = plain(toName);
  const school = plain(schoolName) ?? 'A small school near you';
  const person = plain(personName);
  const town = plain(city);
  const title = `${school} wants you on their bench`;
  const hello = first ? `Hi ${first},` : 'Hi,';
  const about = `${person ? `${person} at ${school}` : school}${town ? ` in ${town}` : ''} would like to call you when a teacher is out.`;
  // The address is how we know it is them, so it has to be this one.
  const how = `Get the Subloom app, choose "I want to sub", and sign up with this email address: ${toEmail}. Their invite is waiting there once we have checked your ID.`;
  const end = `It is free for you, and you can always say no. If you do not know ${school}, you can ignore this email.`;

  return {
    subject: `${remind ? 'Reminder: ' : ''}${title}`.replace(/[\r\n]+/g, ' '),
    text: [hello, about, how, link && `Get the app: ${link}`, end].filter(Boolean).join('\n\n'),
    html: letter({ title, lines: [`${hello} ${about}`, how], button: link ? { label: 'Get the app', link } : undefined, small: end }),
  };
}
