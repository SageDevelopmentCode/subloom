// The words and look of the emails to owners. No imports that run, so the tests can load it alone.
import type { Decision } from './review';

export type Letter = { decision: Decision; school: string; owner: string | null; message: string | null };

const WORDS: Record<Decision, { subject: (school: string) => string; title: string; end: string }> = {
  approved: {
    subject: (school) => `${school} is approved on Subloom`,
    title: 'Your school is approved',
    end: 'Open the Subloom app to get started.',
  },
  needs_more: {
    subject: (school) => `One more thing for ${school}`,
    title: 'We need one more thing',
    end: 'Open the Subloom app to fix it, then send it again. Your other answers are saved.',
  },
  declined: {
    subject: (school) => `Your Subloom sign-up for ${school}`,
    title: 'We could not approve your school',
    end: 'You can see this in the Subloom app too.',
  },
};

/** Matches supabase/templates/code.html, so every Subloom email looks the same. */
export function buildEmail({ decision, school, owner, message }: Letter) {
  const words = WORDS[decision];
  const first = owner?.trim().split(/\s+/)[0];
  const hello = first ? `Hi ${first},` : 'Hi,';
  // The title already says this, so don't say it twice in a decline.
  const note = message?.replace(/^We could not approve your school\.\s*/, '').trim() || null;
  const about = decision === 'approved' ? `${school} is now on Subloom.` : `This is about ${school}.`;

  return {
    subject: words.subject(school).replace(/[\r\n]+/g, ' '),
    text: [hello, words.title + '.', about, note, words.end].filter(Boolean).join('\n\n'),
    html: `<!doctype html>
<html lang="en">
  <body style="margin: 0; padding: 32px 16px; background: #fbf6ea; font-family: Nunito, 'Trebuchet MS', Arial, sans-serif; color: #22301f">
    <div style="max-width: 420px; margin: 0 auto; padding: 28px 24px; background: #ffffff; border: 1px solid #e4dac3; border-radius: 24px">
      <p style="margin: 0; font-size: 22px; font-weight: 800; color: #2e6a4b">subloom</p>
      <p style="margin: 20px 0 8px; font-size: 22px; line-height: 1.3; font-weight: 800">${words.title}</p>
      <p style="margin: 0; font-size: 16px; line-height: 1.5">${escapeHtml(hello)}<br>${escapeHtml(about)}</p>${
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
