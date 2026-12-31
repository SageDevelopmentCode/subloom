'use server';

import { decideAt, sendAgainAt, type DecisionInput } from '@/lib/decide';
import { SCHOOLS } from '@/lib/desks';

export async function decide(input: DecisionInput): Promise<string> {
  return decideAt(SCHOOLS, input);
}

export async function sendAgain(id: string): Promise<string | null> {
  return sendAgainAt(SCHOOLS, id);
}
