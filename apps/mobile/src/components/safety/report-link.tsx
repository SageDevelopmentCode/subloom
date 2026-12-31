import { router } from 'expo-router';

import { TextLink } from '@/components/ui/button';

export const toReport = (match: string, shift?: string) => router.push({ pathname: '/chat/[id]/report', params: { id: match, ...(shift ? { shift } : {}) } });

/** At the end of a day, for either side. */
export function ReportLink({ match, shift }: { match: string | null; shift: string }) {
  if (!match) return null;
  return <TextLink icon="flag" label="Report a safety concern" onPress={() => toReport(match, shift)} />;
}
