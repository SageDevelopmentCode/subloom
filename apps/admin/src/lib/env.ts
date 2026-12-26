import 'server-only';

function need(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}. Copy apps/admin/.env.example to apps/admin/.env.local, fill it in, and restart.`);
  return value;
}

export const env = {
  get supabaseUrl() {
    return need('SUPABASE_URL');
  },
  get supabaseKey() {
    return need('SUPABASE_PUBLISHABLE_KEY');
  },
  get smtp() {
    return {
      host: need('SMTP_HOST'),
      port: Number(need('SMTP_PORT')),
      user: process.env.SMTP_USER || null,
      password: process.env.SMTP_PASSWORD || null,
      from: need('EMAIL_FROM'),
    };
  },
};

export function isLocal(host: string): boolean {
  return host === '127.0.0.1' || host === 'localhost';
}
