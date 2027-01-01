// What every function that sends an email needs: the settings, the sending, and the look.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import nodemailer from 'npm:nodemailer@11.3.0';

const url = Deno.env.get('SUPABASE_URL')!;
// Inside the local containers the database API is plain http. The real project never is.
const local = url.startsWith('http://');

/** On this computer everything goes to the test inbox, with nothing to set up. */
const settings = {
  host: Deno.env.get('SMTP_HOST') || (local ? 'inbucket' : ''),
  port: Number(Deno.env.get('SMTP_PORT') || (local ? 1025 : 465)),
  user: Deno.env.get('SMTP_USER') ?? '',
  password: Deno.env.get('SMTP_PASSWORD') ?? '',
  from: Deno.env.get('EMAIL_FROM') || (local ? 'Subloom <hello@example.com>' : ''),
};

/** Where apps/web runs. */
export const site = Deno.env.get('WEB_URL') || (local ? 'http://localhost:3001' : '');

/** Where people get the app. Empty until it is in the stores, and emails then only name it. */
export const appLink = Deno.env.get('APP_URL') ?? '';

/** The app turns the hint into words. See `explain` in apps/mobile/src/lib/errors.ts. */
export const refuse = (hint: string, status: number) => Response.json({ hint }, { status });

/** The database with every right, whoever is asking, and a way to tell the team about a problem. */
export async function open(request: Request) {
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data } = await admin.auth.getUser(request.headers.get('Authorization')?.replace(/^Bearer /i, '') ?? '');

  /** Tells the team in Discord. Never with an email address or a link in it. */
  async function report(place: string, message: string, code?: string) {
    console.error(`Error while ${place}:`, code ?? '', message);
    const { error } = await admin.rpc('report_error', { source: 'functions', place, message, code, test_build: local });
    if (error) console.error('Could not report that error', error.message);
  }
  return { admin, report, user: data.user };
}

export async function send(to: { name: string; address: string }, email: { subject: string; text: string; html: string }) {
  if (!settings.host || !settings.from) throw new Error('SMTP_HOST or EMAIL_FROM is not set.');
  const transport = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.port === 465,
    // Never send a password or someone's name over an open connection.
    requireTLS: settings.port !== 465 && !local,
    ignoreTLS: local,
    auth: settings.user && settings.password ? { user: settings.user, pass: settings.password } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  await transport.sendMail({ from: settings.from, to, ...email });
}

/** The email service puts the address in its messages, so only its codes go in a report. */
export function mailProblem(failure: unknown): { message: string; code?: string } {
  const { code, responseCode, message } = failure as { code?: string; responseCode?: number; message?: string };
  return { message: code ? `The email service said ${responseCode ?? code}.` : (message ?? 'Unknown'), code };
}

type Letter = { title: string; /** Shown big, for typing over. */ code?: string; lines: string[]; button?: { label: string; link: string }; small: string };

/** One card on cream. It matches supabase/templates/code.html. */
export function letter({ title, code, lines, button, small }: Letter): string {
  const [first, ...rest] = lines;
  return `<!doctype html>
<html lang="en">
  <body style="margin: 0; padding: 32px 16px; background: #fbf6ea; font-family: Nunito, 'Trebuchet MS', Arial, sans-serif; color: #22301f">
    <div style="max-width: 420px; margin: 0 auto; padding: 28px 24px; background: #ffffff; border: 1px solid #e4dac3; border-radius: 24px">
      <p style="margin: 0; font-size: 22px; font-weight: 800; color: #2e6a4b">subloom</p>
      <p style="margin: 20px 0 8px; font-size: 22px; line-height: 1.3; font-weight: 800">${escapeHtml(title)}</p>
${code ? `      <p style="margin: 0 0 12px; font-size: 36px; font-weight: 800; letter-spacing: 6px">${escapeHtml(code)}</p>\n` : ''}      <p style="margin: 0; font-size: 16px; line-height: 1.5">${escapeHtml(first)}</p>${rest
        .map((line) => `\n      <p style="margin: 12px 0 0; font-size: 16px; line-height: 1.5">${escapeHtml(line)}</p>`)
        .join('')}${
        button
          ? `
      <p style="margin: 22px 0 0; text-align: center">
        <a href="${escapeHtml(button.link)}" style="display: inline-block; padding: 14px 30px; background: #2e6a4b; border-radius: 999px; color: #ffffff; font-size: 17px; font-weight: 800; text-decoration: none">${escapeHtml(button.label)}</a>
      </p>`
          : ''
      }
      <p style="margin: 22px 0 0; font-size: 14px; line-height: 1.5; color: #596350">${escapeHtml(small)}</p>
    </div>
  </body>
</html>`;
}

/** People type these, and others read them. Null when it holds a link or an address, so nobody can use us to send one. */
export function plain(words: string | null): string | null {
  const line = (words ?? '').replace(/\s+/g, ' ').trim();
  return !line || /@|:\/\/|www\.|\.[a-z]{2,}(\/|\b)/i.test(line) ? null : line;
}

/** 32 random bytes, safe in a link. Only its hash is kept. */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
