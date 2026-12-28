// Emails someone from a sub's past job a link to vouch for them. The app calls it when a sub asks, and
// again for the one reminder. The rules for who can be asked live in the prepare_vouch() database function.
import { mailProblem, open, refuse, send, site } from '../_shared/mail.ts';
import { vouchEmail } from './email.ts';

Deno.serve(async (request) => {
  if (request.method !== 'POST') return refuse('not_allowed', 405);
  const { admin, report, user } = await open(request);
  if (!user) return refuse('signed_out', 401);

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
      person: user.id,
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
    if (!site) throw new Error('WEB_URL is not set.');
    const link = `${site.replace(/\/+$/, '')}/vouch/${token}`;
    await send(
      { name: vouch.to_name, address: vouch.to_email },
      vouchEmail({ toName: vouch.to_name, subName: vouch.sub_name, title: vouch.title, placeName: vouch.place_name, link, remind }),
    );
  } catch (failure) {
    const { message, code } = mailProblem(failure);
    await report('sending a vouching email', message, code);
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
