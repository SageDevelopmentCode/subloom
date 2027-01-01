// Deletes the account of whoever asks, for good. How is in _shared/remove-account.ts.
import { open, refuse } from '../_shared/mail.ts';
import { removeAccount } from '../_shared/remove-account.ts';

Deno.serve(async (request) => {
  if (request.method !== 'POST') return refuse('not_allowed', 405);
  const opened = await open(request);
  if (!opened.user) return refuse('signed_out', 401);
  const problem = await removeAccount(opened, opened.user.id, 'deleting an account');
  if (problem) return refuse(problem, problem === 'try_again' ? 500 : 400);
  return Response.json({ ok: true });
});
