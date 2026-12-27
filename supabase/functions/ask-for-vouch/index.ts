// Emails someone from a sub's past job a link to vouch for them. The app calls it when a sub asks, and
// again for the one reminder. The rules for who can be asked live in the prepare_vouch() database function.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import nodemailer from 'npm:nodemailer@11.3.0';

import { vouchEmail } from './email.ts';

const url = Deno.env.get('SUPABASE_URL')!;
// Inside the local containers the database API is plain http. The real project never is.
const local = url.startsWith('http://');

/** On this computer everything goes to the test inbox, with nothing to set up. */
const settings = {
  site: Deno.env.get('WEB_URL') || (local ? 'http://localhost:3001' : ''),
  host: Deno.env.get('SMTP_HOST') || (local ? 'inbucket' : ''),
  port: Number(Deno.env.get('SMTP_PORT') || (local ? 1025 : 465)),
  user: Deno.env.get('SMTP_USER') ?? '',
  password: Deno.env.get('SMTP_PASSWORD') ?? '',
  from: Deno.env.get('EMAIL_FROM') || (local ? 'Subloom <hello@example.com>' : ''),
};

/** The app turns the hint into words. See `explain` in apps/mobile/src/lib/errors.ts. */
const refuse = (hint: string, status: number) => Response.json({ hint }, { status });

Deno.serve(async (request) => {
  if (request.method !== 'POST') return refuse('not_allowed', 405);
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  /** Tells the team in Discord. Never with an email address or the link in it. */
  async function report(place: string, message: string, code?: string) {
    console.error(`Error while ${place}:`, code ?? '', message);
    const { error } = await admin.rpc('report_error', { source: 'functions', place, message, code, test_build: local });
    if (error) console.error('Could not report that error', error.message);
  }

  const { data: who } = await admin.auth.getUser(request.headers.get('Authorization')?.replace(/^Bearer /i, '') ?? '');
  if (!who.user) return refuse('signed_out', 401);

  // deno-lint-ignore no-explicit-any -- Everything in it is turned into text below, and checked by the database.
  let body: any;
  try {
    body = await request.json();
  } catch {
    // Only something that isn't the app sends this.
    return refuse('not_allowed', 400);
  }

  const token = newToken();
  const remind = body?.remind === true;
  const { data, error } = await admin
    .rpc('prepare_vouch', {
      person: who.user.id,
      place: String(body?.place_id ?? ''),
      token_hash: await sha256(token),
      vouch_name: remind ? null : String(body?.name ?? '').trim(),
      vouch_email: remind ? null : String(body?.email ?? '').trim().toLowerCase(),
      remind,
    })
    .maybeSingle();
  if (error) {
    // A hint means the answer is no, and the person is told why.
    if (error.hint && error.code === 'P0001') return refuse(error.hint, 400);
    await report('getting a vouching email ready', error.message, error.code);
    return refuse('email_not_sent', 500);
  }
  // They already answered, or we no longer have their email. The app is not told, so a doubt stays private.
  if (!data) return Response.json({ ok: true });

  const vouch = data as { vouch_id: string; to_name: string; to_email: string; sub_name: string; title: string; place_name: string };
  try {
    if (!settings.host || !settings.site || !settings.from) throw new Error('WEB_URL, SMTP_HOST or EMAIL_FROM is not set.');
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
    const link = `${settings.site.replace(/\/+$/, '')}/vouch/${token}`;
    await transport.sendMail({
      from: settings.from,
      to: { name: vouch.to_name, address: vouch.to_email },
      ...vouchEmail({ toName: vouch.to_name, subName: vouch.sub_name, title: vouch.title, placeName: vouch.place_name, link, remind }),
    });
  } catch (failure) {
    // The email service puts the address in its messages, so only its codes go in the report.
    const { code, responseCode, message } = failure as { code?: string; responseCode?: number; message?: string };
    await report('sending a vouching email', code ? `The email service said ${responseCode ?? code}.` : (message ?? 'Unknown'), code);
    return refuse('email_not_sent', 502);
  }

  const sent = await admin.rpc('vouch_sent', { vouch: vouch.vouch_id });
  // The email is on its way, so the sub is not told to send it again.
  if (sent.error) await report('noting that a vouching email went out', sent.error.message, sent.error.code);
  return Response.json({ ok: true });
});

/** 32 random bytes, safe in a link. Only its hash is kept. */
function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
