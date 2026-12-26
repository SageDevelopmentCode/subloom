import 'server-only';

import nodemailer from 'nodemailer';

import { buildEmail, type Letter } from '@/lib/email-text';
import { env, isLocal } from '@/lib/env';

/** Tells an owner what the team decided. Throws when it could not be handed to the email service. */
export async function sendDecision(to: string, letter: Letter) {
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
