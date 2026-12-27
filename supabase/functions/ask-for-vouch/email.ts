// The words and look of the vouching email. It matches supabase/templates/code.html.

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
    html: `<!doctype html>
<html lang="en">
  <body style="margin: 0; padding: 32px 16px; background: #fbf6ea; font-family: Nunito, 'Trebuchet MS', Arial, sans-serif; color: #22301f">
    <div style="max-width: 420px; margin: 0 auto; padding: 28px 24px; background: #ffffff; border: 1px solid #e4dac3; border-radius: 24px">
      <p style="margin: 0; font-size: 22px; font-weight: 800; color: #2e6a4b">subloom</p>
      <p style="margin: 20px 0 8px; font-size: 22px; line-height: 1.3; font-weight: 800">Can you vouch for ${escapeHtml(sub)}?</p>
      <p style="margin: 0; font-size: 16px; line-height: 1.5">${escapeHtml(hello)}<br>${escapeHtml(about)}</p>
      <p style="margin: 12px 0 0; font-size: 16px; line-height: 1.5">${ask}</p>
      <p style="margin: 22px 0 0; text-align: center">
        <a href="${escapeHtml(link)}" style="display: inline-block; padding: 14px 30px; background: #2e6a4b; border-radius: 999px; color: #ffffff; font-size: 17px; font-weight: 800; text-decoration: none">Answer 5 questions</a>
      </p>
      <p style="margin: 22px 0 0; font-size: 14px; line-height: 1.5; color: #596350">${escapeHtml(end)}</p>
    </div>
  </body>
</html>`,
  };
}

/** Subs type these, and strangers read them. Null when it holds a link or an address, so nobody can use us to send one. */
function plain(words: string): string | null {
  const line = words.replace(/\s+/g, ' ').trim();
  return !line || /@|:\/\/|www\.|\.[a-z]{2,}(\/|\b)/i.test(line) ? null : line;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
