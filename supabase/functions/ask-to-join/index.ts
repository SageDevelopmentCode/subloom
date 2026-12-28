// Emails someone a school already knows, and asks them to sign up. The app calls it when the school adds
// them, and again for the one reminder. Who can be asked is up to the prepare_known_invite() database function.
import { appLink, mailProblem, open, refuse, send } from '../_shared/mail.ts';
import { joinEmail } from './email.ts';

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

  const text = (value: unknown) => (value === undefined || value === null ? null : String(value).trim() || null);
  const { data, error } = await admin
    .rpc('prepare_known_invite', {
      person: user.id,
      invite: text(body?.invite_id),
      who: text(body?.name),
      address: text(body?.email),
      knows: text(body?.knows),
      company: text(body?.company),
      finished_on: text(body?.finished_on),
    })
    .maybeSingle();
  if (error || !data) {
    // A hint means the answer is no, and the school is told why.
    if (error?.hint && error.code === 'P0001') return refuse(error.hint, 400);
    await report('getting an email to someone a school knows ready', error?.message ?? 'Nothing came back.', error?.code);
    return refuse('try_again', 500);
  }

  const ask = data as { invite_id: string; to_name: string; to_email: string; school_name: string; city: string | null; person_name: string; remind: boolean };
  try {
    await send(
      { name: ask.to_name, address: ask.to_email },
      joinEmail({ toName: ask.to_name, toEmail: ask.to_email, schoolName: ask.school_name, city: ask.city, personName: ask.person_name, link: appLink, remind: ask.remind }),
    );
  } catch (failure) {
    const { message, code } = mailProblem(failure);
    await report('sending an email to someone a school knows', message, code);
    return refuse('email_not_sent', 502);
  }

  const sent = await admin.rpc('known_invite_sent', { invite: ask.invite_id });
  // The email is on its way, so the school is not told to send it again.
  if (sent.error) await report('noting that someone a school knows was emailed', sent.error.message, sent.error.code);
  return Response.json({ ok: true });
});
