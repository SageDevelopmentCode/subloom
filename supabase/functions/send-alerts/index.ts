// Sends the alerts that wait in the database to phones, through Expo's push service. Someone without a phone
// that takes alerts gets an email. The database calls this when there is a new one and again each minute, so
// one that fails is tried again. What is due, and that it goes once, is up to take_alerts().
import { mailProblem, open, refuse, send } from '../_shared/mail.ts';
import { alertEmail } from './email.ts';

const local = Deno.env.get('SUPABASE_URL')!.startsWith('http://');
const secret = Deno.env.get('SEND_ALERTS_SECRET') || (local ? 'on-this-computer' : '');
/** Also the switch: without it, everything goes by email and nothing ever reaches Expo. */
const expoToken = Deno.env.get('EXPO_ACCESS_TOKEN') ?? '';

const EXPO = 'https://exp.host/--/api/v2/push';
/** Expo takes this many messages at once. */
const MOST = 100;
/** The last try. After this it stays unsent, so the team has to know. */
const TRIES = 5;

type Alert = {
  id: string;
  kind: string;
  title: string;
  body: string;
  href: string;
  urgent: boolean;
  expires_at: string;
  tries: number;
  tokens: string[];
  to_email: string;
  to_name: string;
};
type Ticket = { status: 'ok' | 'error'; id?: string; message?: string; details?: { error?: string } };

Deno.serve(async (request) => {
  if (!secret || request.headers.get('x-alerts-secret') !== secret) return refuse('not_allowed', 401);
  const { admin, report } = await open(request);

  const { data, error } = await admin.rpc('take_alerts');
  if (error) {
    await report('reading the alerts to send', error.message, error.code);
    return refuse('try_again', 500);
  }
  const alerts = data as Alert[];
  const gone: string[] = [];
  const byPhone = expoToken ? alerts.filter(({ tokens }) => tokens.length > 0) : [];
  const byEmail = alerts.filter((alert) => !byPhone.includes(alert));

  const messages = byPhone.flatMap((alert) => alert.tokens.map((token) => ({ alert, token })));
  for (let from = 0; from < messages.length; from += MOST) {
    const part = messages.slice(from, from + MOST);
    try {
      const { data: tickets } = await expo<{ data: Ticket[] }>('send', part.map(({ alert, token }) => push(alert, token)));
      const good: { id: string; token: string }[] = [];
      const reached = new Set<string>();
      const failed: string[] = [];
      tickets.forEach((ticket, i) => {
        const { alert, token } = part[i];
        if (ticket.status === 'ok') {
          reached.add(alert.id);
          if (ticket.id) good.push({ id: ticket.id, token });
        } else if (ticket.details?.error === 'DeviceNotRegistered') gone.push(token);
        else failed.push(ticket.details?.error ?? 'Unknown');
      });
      if (failed.length > 0) await report('sending an alert', `Expo said ${[...new Set(failed)].join(', ')}.`);
      await done([...reached], good);
      // Every phone of theirs is gone, so this one still goes by email.
      const lost = part.map(({ alert }) => alert).filter((alert) => !reached.has(alert.id) && alert.tokens.every((token) => gone.includes(token)));
      byEmail.push(...new Set(lost));
    } catch (failure) {
      if (part.some(({ alert }) => alert.tries >= TRIES)) await report('sending alerts', (failure as Error).message);
      else console.error('Could not reach Expo', (failure as Error).message);
    }
  }

  for (const alert of byEmail) {
    try {
      await send({ name: alert.to_name, address: alert.to_email }, alertEmail(alert));
      await done([alert.id], []);
    } catch (failure) {
      const { message, code } = mailProblem(failure);
      if (alert.tries >= TRIES) await report('emailing an alert', message, code);
      else console.error('Could not email an alert', code ?? message);
    }
  }

  await readReceipts();
  if (gone.length > 0) {
    const dropped = await admin.rpc('drop_devices', { gone });
    if (dropped.error) await report('forgetting a phone', dropped.error.message, dropped.error.code);
  }
  return Response.json({ sent: alerts.length });

  async function done(ids: string[], tickets: { id: string; token: string }[]) {
    if (ids.length === 0) return;
    const saved = await admin.rpc('alerts_sent', { ids, tickets });
    if (saved.error) await report('noting that an alert went', saved.error.message, saved.error.code);
  }

  /** Expo learns a little later that someone deleted the app or turned alerts off. */
  async function readReceipts() {
    if (!expoToken) return;
    const { data: tickets, error } = await admin.rpc('take_tickets');
    if (error) return report('reading alert receipts', error.message, error.code);
    const waiting = tickets as { id: string; token: string }[];
    if (waiting.length === 0) return;
    try {
      const { data: receipts } = await expo<{ data: Record<string, Ticket> }>('getReceipts', { ids: waiting.map(({ id }) => id) });
      const failed = new Set<string>();
      for (const { id, token } of waiting) {
        const why = receipts[id]?.status === 'error' ? (receipts[id].details?.error ?? 'Unknown') : null;
        if (why === 'DeviceNotRegistered') gone.push(token);
        else if (why) failed.add(why);
      }
      // A wrong Apple or Google key shows up here and nowhere else.
      if (failed.size > 0) await report('delivering alerts', `Expo said ${[...failed].join(', ')}.`);
    } catch (failure) {
      await report('reading alert receipts', (failure as Error).message);
    }
  }
});

function push(alert: Alert, to: string) {
  const left = Math.max(60, Math.round((Date.parse(alert.expires_at) - Date.now()) / 1000));
  return {
    to,
    title: alert.title,
    body: alert.body,
    data: { url: alert.href, kind: alert.kind },
    sound: 'default',
    ttl: left,
    priority: 'high',
    // Made by the app in lib/alerts.ts.
    channelId: alert.urgent ? 'today' : 'days',
    // Asked early in the morning, a phone may still be in Sleep.
    interruptionLevel: alert.urgent ? 'time-sensitive' : 'active',
    ...(alert.kind === 'ask' ? { categoryId: 'ask' } : {}),
  };
}

/** Never says a token in an error. */
async function expo<T>(path: string, body: unknown): Promise<T> {
  const answer = await fetch(`${EXPO}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${expoToken}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!answer.ok) throw new Error(`Expo answered ${answer.status}.`);
  return answer.json();
}
