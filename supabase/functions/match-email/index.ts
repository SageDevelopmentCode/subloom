// Tells a sub about an invite, a school about the answer, and either one about what came after. The app
// calls it right after that is saved. Who gets which email, and that it goes once, is up to the
// prepare_match_email() database function.
import { mailProblem, open, refuse, send } from '../_shared/mail.ts';
import { answerEmail, inviteEmail, newsEmail, type Match } from './email.ts';

const EMAILS = { invite: inviteEmail, answer: answerEmail };

/** Someone with the chat open sees it right away, and needs no email. */
const LOOKING = 20_000;

// Supabase adds this to every function. It keeps one going after the answer went out.
declare const EdgeRuntime: { waitUntil: (work: Promise<unknown>) => void };

Deno.serve(async (request) => {
  if (request.method !== 'POST') return refuse('not_allowed', 405);
  const { admin, report, user } = await open(request);
  if (!user) return refuse('signed_out', 401);

  // deno-lint-ignore no-explicit-any -- Both parts are checked right below.
  let body: any;
  try {
    body = await request.json();
  } catch {
    // Only something that isn't the app sends this.
    return refuse('not_allowed', 400);
  }
  const { match_id: id, kind } = body ?? {};
  if ((kind !== 'invite' && kind !== 'answer' && kind !== 'news') || !/^[0-9a-f-]{36}$/i.test(String(id))) return refuse('not_allowed', 400);

  // Nobody waits for this one, so the app hears back at once.
  if (kind === 'news') {
    EdgeRuntime.waitUntil(tellLater());
    return Response.json({ ok: true });
  }

  const { data, error } = await admin.rpc('prepare_match_email', { person: user.id, match: id, kind }).maybeSingle();
  if (error) {
    await report(`getting an ${kind} email ready`, error.message, error.code);
    return refuse('email_not_sent', 500);
  }
  // It went out before, or the invite is over. There is nothing left to tell anyone.
  if (!data) return Response.json({ ok: true });

  const match = data as Match;
  try {
    await send({ name: match.to_name, address: match.to_email }, EMAILS[kind as keyof typeof EMAILS](match));
  } catch (failure) {
    const { message, code } = mailProblem(failure);
    await report(`sending an ${kind} email`, message, code);
    return refuse('email_not_sent', 502);
  }

  const sent = await admin.rpc('match_emailed', { match: id, kind });
  // The email is on its way, so nobody is told to send it again.
  if (sent.error) await report(`noting that an ${kind} email went out`, sent.error.message, sent.error.code);
  return Response.json({ ok: true });

  async function tellLater() {
    await new Promise((done) => setTimeout(done, LOOKING));
    const { data, error } = await admin.rpc('prepare_match_email', { person: user!.id, match: id, kind }).maybeSingle();
    if (error) return report('getting a news email ready', error.message, error.code);
    const match = data as Match | null;
    const email = match && newsEmail(match);
    if (!email) return;
    try {
      await send({ name: match.to_name, address: match.to_email }, email);
    } catch (failure) {
      const { message, code } = mailProblem(failure);
      await report('sending a news email', message, code);
    }
  }
});
