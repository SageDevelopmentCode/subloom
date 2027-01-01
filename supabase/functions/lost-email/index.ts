// For someone who can't open their email any more, and for changing it in Settings. Whoever asks is often signed
// out, so the phone sends the id and the secret of its request each time. The rules live in the database, in
// 20270105000000_lost_email.sql. Both are made here: a phone has no good way to make up a secret. Nothing here says whether an email has an account before it is proven.
//
// The database calls it with {"do": "work"} when there is something to send or to change, and again each minute.
import { mailProblem, newToken, open, refuse, send, site } from '../_shared/mail.ts';
import { removeAccount } from '../_shared/remove-account.ts';
import { codeEmail, noteEmail, type Note } from './email.ts';

const local = Deno.env.get('SUPABASE_URL')!.startsWith('http://');
const secret = Deno.env.get('LOST_EMAIL_SECRET') || (local ? 'on-this-computer' : '');
/** The last try. After this it stays unsent, so the team has to know. */
const TRIES = 5;
/** How long the app waits for a change in Settings to be done. */
const PATIENCE = 12_000;

type Opened = Awaited<ReturnType<typeof open>>;
type Failure = { message: string; code?: string; hint?: string | null };

Deno.serve(async (request) => {
  if (request.method !== 'POST') return refuse('not_allowed', 405);
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    // Only something that isn't the app sends this.
    return refuse('not_allowed', 400);
  }
  const opened = await open(request);
  const { admin, report, user } = opened;
  const text = (name: string) => String(body?.[name] ?? '').slice(0, 400);

  if (body?.do === 'work') {
    if (!secret || request.headers.get('x-lost-email-secret') !== secret) return refuse('not_allowed', 401);
    await work(opened);
    return Response.json({ ok: true });
  }

  /** Runs a database function. A hint is an answer for the app. Anything else is for the team. */
  async function ask<T>(name: string, input: Record<string, unknown>): Promise<{ data: T; no?: undefined } | { data?: undefined; no: Response }> {
    const { data, error } = await admin.rpc(name, input);
    if (!error) return { data: data as T };
    const { hint, message, code } = error as Failure;
    if (hint && code === 'P0001') {
      // Someone may be sending a lot of these. Nobody can get a code until it stops.
      if (hint === 'too_many_codes_all') await report('sending codes to new emails', 'The limit for everyone together is reached.', hint);
      return { no: refuse(hint === 'too_many_codes_all' ? 'too_many_codes' : hint, 400) };
    }
    // Not an id at all. Only something that isn't the app sends that.
    if (code === '22P02') return { no: refuse('back_in_gone', 400) };
    await report('helping someone with a new email', message, code);
    return { no: refuse('try_again', 500) };
  }

  async function sendCode(address: string, code: string, answer: object = { ok: true }): Promise<Response> {
    try {
      await send({ name: '', address }, codeEmail(code));
      return Response.json(answer);
    } catch (failure) {
      const { message, code: why } = mailProblem(failure);
      await report('sending a code to a new email', message, why);
      return refuse('code_not_sent', 502);
    }
  }

  // The warning has to have a link. Without one, no email changes.
  if (!site) return refuse('back_in_off', 400);
  // Cloudflare sets the first one itself. The other one can be made up, and is for this computer.
  const network = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '';
  const mine = { request: text('id'), secret: text('secret') };

  switch (body?.do) {
    case 'start': {
      const made = mine.request ? mine : { request: crypto.randomUUID(), secret: newToken() };
      const { data, no } = await ask<string>('start_lost_email', { ...made, new_email: text('email'), network, asked_by: user?.id ?? null });
      return no ?? sendCode(text('email').trim().toLowerCase(), data, { id: made.request, secret: made.secret });
    }
    case 'prove': {
      const { data, no } = await ask('prove_lost_email', { ...mine, code: text('code') });
      return no ?? Response.json(data);
    }
    case 'photo': {
      const { data: path, no } = await ask<string>('lost_email_photo', { ...mine, kind: text('kind') });
      if (no) return no;
      const link = await admin.storage.from('lost-email').createSignedUploadUrl(path);
      if (link.error) {
        await report('getting ready for a photo', link.error.message);
        return refuse('try_again', 500);
      }
      // Only the path and its token. On this computer the function knows another address than the phone.
      return Response.json({ path, token: link.data.token });
    }
    case 'send': {
      const { no } = await ask('send_lost_email', { ...mine, old_email: text('old_email'), old_phone: text('old_phone') });
      return no ?? Response.json({ ok: true });
    }
    case 'look': {
      const { data, no } = await ask('look_lost_email', mine);
      return no ?? Response.json(data);
    }
  }

  if (!user) return refuse('signed_out', 401);
  const person = user.id;
  switch (body?.do) {
    case 'swap-start': {
      const { data, no } = await ask<{ address: string; code: string }>('start_swap', { person, network });
      return no ?? sendCode(data.address, data.code);
    }
    case 'swap-prove': {
      const { data, no } = await ask('prove_swap', { person, code: text('code') });
      return no ?? Response.json({ said: data });
    }
    case 'swap-to': {
      const { data, no } = await ask<string>('swap_to', { person, new_email: text('email'), network });
      return no ?? sendCode(text('email').trim().toLowerCase(), data);
    }
    case 'swap-finish': {
      const { data, no } = await ask<{ said: string; next?: string; change?: string }>('finish_swap', { person, code: text('code'), keep: sessionOf(request) });
      if (no) return no;
      if (data.next !== 'changing') return Response.json(data);
      // The database may have started it already, so this looks until it is done.
      for (const until = Date.now() + PATIENCE; Date.now() < until; await new Promise((wake) => setTimeout(wake, 400))) {
        await work(opened);
        const done = await admin.rpc('swap_is_done', { change: data.change });
        if (done.data === true) return Response.json({ said: 'right', next: 'changed' });
      }
      return Response.json({ said: 'right', next: 'changing' });
    }
  }
  return refuse('not_allowed', 400);
});

/** The phone they change it on stays signed in. getUser() has checked this token. */
function sessionOf(request: Request): string | null {
  try {
    const [, claims] = request.headers.get('Authorization')!.split('.');
    return JSON.parse(atob(claims.replace(/-/g, '+').replace(/_/g, '/'))).session_id ?? null;
  } catch {
    // Then this phone is signed out too.
    return null;
  }
}

/** Sends what waits, then changes what is due. A warning always goes before its change. */
async function work(opened: Opened) {
  const { admin, report } = opened;
  const notes = await admin.rpc('take_email_notes');
  if (notes.error) return report('reading the emails to send', notes.error.message, notes.error.code);
  for (const note of notes.data as (Note & { id: string; address: string; change_id: string | null; tries: number })[]) {
    try {
      await send({ name: '', address: note.address }, noteEmail(note, note.kind === 'warning' ? await warningLink(admin, note.change_id!) : null));
      const sent = await admin.rpc('email_note_sent', { note: note.id });
      if (sent.error) await report('noting that an email went out', sent.error.message, sent.error.code);
    } catch (failure) {
      const { message, code } = mailProblem(failure);
      if (note.tries >= TRIES) await report(note.kind === 'warning' ? 'warning the old email about a change' : 'emailing someone about their request', message, code);
      else console.error('Could not send an email', code ?? message);
    }
  }

  const changes = await admin.rpc('take_email_changes');
  if (changes.error) return report('reading the emails to change', changes.error.message, changes.error.code);
  for (const change of changes.data as { id: string; person: string; address: string; back: boolean; drop_person: string | null; tries: number }[]) {
    const place = change.back ? 'putting an old email back' : 'changing an email';
    if (change.drop_person && (await removeAccount(opened, change.drop_person, 'removing an unfinished sign-up'))) continue;
    const changed = await admin.auth.admin.updateUserById(change.person, { email: change.address, email_confirm: true });
    const failure = changed.error ?? (await admin.rpc('email_was_changed', { change: change.id })).error;
    // It is tried again in two minutes.
    if (failure && (change.tries === 1 || change.tries % TRIES === 0)) await report(place, failure.message, failure.code);
  }
}

async function warningLink(admin: Opened['admin'], change: string): Promise<string> {
  if (!site) throw new Error('WEB_URL is not set.');
  const key = newToken();
  const { error } = await admin.rpc('save_warning_key', { change, key });
  if (error) throw new Error(`Could not save the key of a warning: ${error.message}`);
  return `${site.replace(/\/+$/, '')}/not-me/${key}`;
}
