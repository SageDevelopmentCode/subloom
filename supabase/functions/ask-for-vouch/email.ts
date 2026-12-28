// The words of the vouching email.
import { letter, plain } from '../_shared/mail.ts';

type Ask = { toName: string; subName: string; title: string; placeName: string; link: string; remind: boolean };

export function vouchEmail({ toName, subName, title, placeName, link, remind }: Ask) {
  const first = plain(toName)?.split(/\s+/)[0];
  const sub = plain(subName) ?? 'Someone';
  const subFirst = sub.split(/\s+/)[0];
  const place = plain(placeName);
  const hello = first ? `Hi ${first},` : 'Hi,';
  const about = `${sub} wants to sub at small schools, and says you know their work: ${plain(title) ?? 'a past job'}${place ? ` at ${place}` : ''}.`;
  const ask = 'Five taps, about one minute. Your answers go to the Subloom team.';
  const end = [
    `${subFirst} will not see your answers.`,
    `If you do not know ${subFirst}, open the link and tell us. The link works once, for 14 days.`,
  ].join(' ');

  return {
    subject: `${remind ? 'Reminder: ' : ''}Can you vouch for ${sub}?`.replace(/[\r\n]+/g, ' '),
    text: [hello, about, ask, `Answer here: ${link}`, end].join('\n\n'),
    html: letter({
      title: `Can you vouch for ${sub}?`,
      lines: [`${hello} ${about}`, ask],
      button: { label: 'Answer 5 questions', link },
      small: end,
    }),
  };
}
