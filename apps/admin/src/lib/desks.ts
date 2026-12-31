import 'server-only';

import type { Desk } from '@/lib/decide';
import { allReasons, missingChecks, missingSubChecks } from '@/lib/review';
import { getSchool, type SchoolDetail } from '@/lib/schools';
import { getSub, type SubDetail } from '@/lib/subs';

export const SCHOOLS: Desk<SchoolDetail> = {
  path: '/schools',
  thing: 'school',
  reviews: 'school_reviews',
  load: getSchool,
  reasons: allReasons('school'),
  missing: missingChecks,
  save: (supabase, school, answer) => supabase.rpc('review_school', { school, ...answer }),
  letter: (school, decision, message, before) => ({
    side: 'school',
    decision,
    message,
    school: school.name ?? 'your school',
    to: school.owner?.full_name ?? null,
    wasApproved: before === 'approved',
  }),
};

export const SUBS: Desk<SubDetail> = {
  path: '/subs',
  thing: 'sub',
  reviews: 'sub_reviews',
  load: getSub,
  reasons: allReasons('sub'),
  missing: missingSubChecks,
  save: (supabase, sub, answer) => supabase.rpc('review_sub', { sub, ...answer }),
  letter: (sub, decision, message, before) => ({
    side: 'sub',
    decision,
    message,
    to: sub.person?.full_name ?? null,
    wasApproved: before === 'approved',
  }),
};
