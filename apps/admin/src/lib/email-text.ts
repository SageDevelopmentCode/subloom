// The words and look of the emails about a decision. No imports that run, so the tests can load it alone.
import type { Decision } from './review';

export type Letter = { decision: Decision; /** Their full name. */ to: string | null; message: string | null } & (
  | { side: 'school'; school: string; /** Approved before, and now taken off. */ wasApproved?: boolean }
  | { side: 'sub'; wasApproved?: boolean }
);

type Words = { subject: string; title: string; about: string | null; end: string };

const FIX_IT = 'Open the Subloom app to fix it, then send it again. Your other answers are saved.';
const ALSO_IN_APP = 'You can see this in the Subloom app too.';

function schoolWords(decision: Decision, school: string, wasApproved: boolean): Words {
  switch (decision) {
    case 'approved':
      return {
        subject: `${school} is approved on Subloom`,
        title: 'Your school is approved',
        about: `${school} is now on Subloom.`,
        end: 'Open the Subloom app to get started.',
      };
    case 'needs_more':
      return { subject: `One more thing for ${school}`, title: 'We need one more thing', about: `This is about ${school}.`, end: FIX_IT };
    case 'declined':
      if (wasApproved) return { subject: `${school} on Subloom`, title: 'We took your school off Subloom', about: `This is about ${school}.`, end: ALSO_IN_APP };
      return {
        subject: `Your Subloom sign-up for ${school}`,
        title: 'We could not approve your school',
        about: `This is about ${school}.`,
        end: ALSO_IN_APP,
      };
  }
}

function subWords(decision: Decision, wasApproved: boolean): Words {
  switch (decision) {
    case 'approved':
      return {
        subject: 'You are in on Subloom',
        title: 'You are in',
        about: 'Schools can find you once search opens.',
        end: 'Open the Subloom app to see your card.',
      };
    case 'needs_more':
      return {
        subject: 'One more thing for your Subloom sign-up',
        title: 'We need one more thing',
        about: 'This is about your sign-up as a sub.',
        end: FIX_IT,
      };
    case 'declined':
      return wasApproved
        ? { subject: 'Your Subloom account', title: 'We took you off Subloom', about: null, end: ALSO_IN_APP }
        : { subject: 'Your Subloom sign-up', title: 'We could not approve you', about: null, end: ALSO_IN_APP };
  }
}

/** Matches supabase/templates/code.html, so every Subloom email looks the same. */
export function buildEmail(letter: Letter) {
  const words =
    letter.side === 'school' ? schoolWords(letter.decision, letter.school, letter.wasApproved ?? false) : subWords(letter.decision, letter.wasApproved ?? false);
  const first = letter.to?.trim().split(/\s+/)[0];
  const hello = first ? `Hi ${first},` : 'Hi,';
  const { about } = words;
  // The title already says this, so don't say it twice in a decline.
  const opening = [`${words.title}.`, 'We took you off Subloom.'].find((said) => letter.message?.startsWith(said));
  const note = (opening ? letter.message?.slice(opening.length) : letter.message)?.trim() || null;

  return {
    subject: words.subject.replace(/[\r\n]+/g, ' '),
    text: [hello, words.title + '.', about, note, words.end].filter(Boolean).join('\n\n'),
    html: `<!doctype html>
<html lang="en">
  <body style="margin: 0; padding: 32px 16px; background: #fbf6ea; font-family: Nunito, 'Trebuchet MS', Arial, sans-serif; color: #22301f">
    <div style="max-width: 420px; margin: 0 auto; padding: 28px 24px; background: #ffffff; border: 1px solid #e4dac3; border-radius: 24px">
      <p style="margin: 0; font-size: 22px; font-weight: 800; color: #2e6a4b">subloom</p>
      <p style="margin: 20px 0 8px; font-size: 22px; line-height: 1.3; font-weight: 800">${words.title}</p>
      <p style="margin: 0; font-size: 16px; line-height: 1.5">${escapeHtml(hello)}${about ? `<br>${escapeHtml(about)}` : ''}</p>${
        note
          ? `
      <p style="margin: 16px 0 0; padding: 14px 16px; background: #eef6e6; border-radius: 16px; font-size: 16px; line-height: 1.5; font-weight: 700">${escapeHtml(note).replace(/\n/g, '<br>')}</p>`
          : ''
      }
      <p style="margin: 16px 0 0; font-size: 14px; line-height: 1.5; color: #596350">${words.end}</p>
    </div>
  </body>
</html>`,
  };
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
