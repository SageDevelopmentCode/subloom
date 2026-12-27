import 'server-only';

import nodemailer from 'nodemailer';

import { buildEmail, type Letter } from '@/lib/email-text';
import { emailsOff, env, isLocal } from '@/lib/env';

/** Tells an owner or a sub what the team decided. Throws when it could not be handed to the email service. */
export async function sendDecision(to: string, letter: Letter) {
  // The test inbox takes anything, so without this the page would say a real person was emailed.
  if (emailsOff()) throw new Error('SMTP_HOST in apps/admin/.env.local is the test inbox or empty, so real people can not be emailed.');
  const { host, port, user, password, from } = env.smtp;
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    // Never send a password or a person's result over an open connection.
    requireTLS: port !== 465 && !isLocal(host),
    ignoreTLS: isLocal(host),
    auth: user && password ? { user, pass: password } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  await transport.sendMail({ from, to, ...buildEmail(letter) });
}
