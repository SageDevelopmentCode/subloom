import { router, type Href } from 'expo-router';

import { ProfileRow, RowGroup } from '@/components/profile/row';
import { openProblem, overOf, owedOf, problemLine, schoolMustAnswer, workedWords, type DayPay } from '@/lib/pay';
import { usePays } from '@/lib/pays';
import { moneyWords } from '@/lib/rate';
import { firstName } from '@/lib/sub-options';

/** The pay of this day: once its hours are agreed, or for the short notice when it was cancelled. */
export function usePayOf(shift: string, why: DayPay['why'] = 'worked'): DayPay | null {
  const { pay } = usePays();
  return pay?.days.find((day) => day.shift_id === shift && day.why === why) ?? null;
}

/** What can be paid now, without a question that is still open. */
export const canPay = (pay: DayPay | null): pay is DayPay => !!pay && owedOf(pay) > 0 && !openProblem(pay);

/** Where the pay of a day stands, on the page of that day. */
export function DayPayRow({ pay }: { pay: DayPay }) {
  const { school } = usePays();
  const problem = openProblem(pay);
  const marked = pay.payments.find(({ status }) => status === 'marked');
  const who = firstName(pay.name);
  const owed = owedOf(pay);
  const toDay: Href = { pathname: '/pay/day/[id]', params: { id: pay.id } };

  const [note, to, tint]: [string, Href, number] = problem
    ? [school ? (schoolMustAnswer(pay) ? problemLine(problem, pay.name) : 'You answered their question') : problem.school_answer ? 'They answered your question' : 'The school has your question', { pathname: '/pay/problem/[id]', params: { id: pay.id } }, 2]
    : pay.checking
      ? ['The hours are looked at again', toDay, 2]
      : owed > 0
        ? [school ? `You owe this. ${workedWords(pay)}` : pay.why === 'short_notice' ? 'For the short notice. The school pays you next' : 'The school pays you next', school ? { pathname: '/pay/mark', params: { day: pay.id } } : toDay, 0]
        : marked
          ? school
            ? [`Marked paid. ${who} confirms next`, { pathname: '/pay/paid/[batch]', params: { batch: marked.batch } }, 0]
            : ['The school says they paid you', { pathname: '/pay/got/[batch]', params: { batch: marked.batch } }, 0]
          : [overOf(pay) > 0 ? 'Paid. The hours changed later' : 'Paid', toDay, 4];
  return (
    <RowGroup>
      <ProfileRow first name="pay" icon="cash" tint={tint} label={moneyWords(owed > 0 ? owed : pay.checking ? pay.cents : pay.paid_cents)} note={note} hint="Opens the pay for this day" onPress={() => router.push(to)} />
    </RowGroup>
  );
}
