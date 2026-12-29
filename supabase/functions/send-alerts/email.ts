// An alert as an email, for someone whose phone doesn't take them.
import { letter, plain } from '../_shared/mail.ts';

type Words = { kind: string; title: string; body: string; to_name: string };

const NEXT: Record<string, string> = { ask: 'Open the Subloom app to say yes or pass.' };

export function alertEmail(alert: Words) {
  const { kind } = alert;
  // Both hold a name that someone typed.
  const title = plain(alert.title) ?? 'News about a day';
  const body = plain(alert.body);
  const name = plain(alert.to_name) ?? 'there';
  const lines = [...(body ? [body] : []), NEXT[kind] ?? 'Open the Subloom app to see it.'];
  const small = 'Turn on alerts in the app to hear about it right away.';
  return {
    subject: title,
    text: [`Hi ${name},`, title, ...lines, small].join('\n\n'),
    html: letter({ title, lines, small }),
  };
}
