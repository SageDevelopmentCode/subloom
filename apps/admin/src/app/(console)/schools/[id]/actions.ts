'use server';

import { decideAt, sendAgainAt, type DecisionInput, type Desk } from '@/lib/decide';
import { missingChecks, REASONS } from '@/lib/review';
import { getSchool, type SchoolDetail } from '@/lib/schools';

const SCHOOLS: Desk<SchoolDetail> = {
  path: '/schools',
  thing: 'school',
  reviews: 'school_reviews',
  load: getSchool,
  reasons: REASONS,
  missing: missingChecks,
  save: (supabase, school, answer) => supabase.rpc('review_school', { school, ...answer }),
  letter: (school, decision, message) => ({
    side: 'school',
    decision,
    message,
    school: school.name ?? 'your school',
    to: school.owner?.full_name ?? null,
  }),
};

export async function decide(input: DecisionInput): Promise<string> {
  return decideAt(SCHOOLS, input);
}

export async function sendAgain(id: string): Promise<string | null> {
  return sendAgainAt(SCHOOLS, id);
}
