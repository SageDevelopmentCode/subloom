import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import { payList } from '@/lib/pay';
import { fetchPay } from '@/lib/pay-api';

/** Makes the pay list of a year and lets them save or send it. The file is written over the next time. */
export async function sharePayList(year: number, school: boolean) {
  const { days } = await fetchPay(year);
  const file = new File(Paths.cache, `Subloom pay ${year}.csv`);
  if (file.exists) file.delete();
  file.create();
  // The mark at the start tells a spreadsheet that names can have accents.
  await file.write(`\uFEFF${payList(days, school, year)}`);
  await shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: `Pay list ${year}` });
}
