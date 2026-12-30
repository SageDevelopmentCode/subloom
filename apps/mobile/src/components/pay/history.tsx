import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconBadge, PayRow, Rows, Section } from '@/components/pay/parts';
import { TextLink } from '@/components/ui/button';
import { Segmented } from '@/components/ui/choices';
import { Problem } from '@/components/ui/notice';
import { Sheet, SheetOptions } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { explainBriefly } from '@/lib/errors';
import { countDays, howOf, paidIn, paidLine, PERIODS, periodWords, sumPaid, whichDays, type Paid, type Pay, type Period } from '@/lib/pay';
import { sharePayList } from '@/lib/pay-list';
import { moneyWords } from '@/lib/rate';
import { report } from '@/lib/report';

/** More than this is behind "Show all". */
const FIRST = 6;

type HistoryProps = { pay: Pay; paid: readonly Paid[]; school: boolean; faceOf: (paid: Paid) => ReactNode };

/** What was paid this week, month or year, by the date it was paid. Both sides see the same numbers. */
export function History({ pay, paid, school, faceOf }: HistoryProps) {
  const [period, setPeriod] = useState<Period>('month');
  const [all, setAll] = useState(false);
  const shown = paidIn(paid, period, pay.today);
  const days = shown.reduce((sum, one) => sum + one.days.length, 0);
  const total = moneyWords(sumPaid(shown));
  return (
    <Section title="Paid">
      <Segmented options={PERIODS} selected={period} onPress={(value) => (setPeriod(value), setAll(false))} />
      <View style={styles.total} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${periodWords(period, pay.today)}: ${total}, ${countDays(days)}, before taxes`}>
        <Text type="lead" style={styles.fill}>
          {`${periodWords(period, pay.today)} · ${countDays(days)}`}
        </Text>
        <Text type="big">{total}</Text>
      </View>
      {shown.length > 0 && (
        <Rows>
          {shown.slice(0, all ? undefined : FIRST).map((one) => (
            <PayRow
              key={one.key}
              mark={faceOf(one)}
              title={one.name}
              line={[whichDays(one.days), howOf(one.how)?.label, one.status !== 'got' && paidLine(one, school)].filter(Boolean).join(' · ')}
              amount={moneyWords(one.cents)}
              paid={one.status === 'marked' ? 'waits' : one.status === 'closed' ? 'closed' : 'got'}
              hint="Opens this payment"
              onPress={() =>
                school
                  ? router.push({ pathname: '/pay/paid/[batch]', params: { batch: one.batch } })
                  : one.status === 'marked' || one.days.length > 1
                    ? router.push({ pathname: '/pay/got/[batch]', params: { batch: one.batch } })
                    : router.push({ pathname: '/pay/day/[id]', params: { id: one.days[0].id } })
              }
            />
          ))}
        </Rows>
      )}
      {shown.length > FIRST && !all && <TextLink label={`Show all ${shown.length}`} onPress={() => setAll(true)} />}
    </Section>
  );
}

/** A plain spreadsheet of a whole year, for their own records. */
export function PayList({ pay, school }: { pay: Pay; school: boolean }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function share() {
    if (!picked) return;
    const year = picked;
    setPicked(null);
    try {
      await sharePayList(year, school);
    } catch (error) {
      report(error, 'making a pay list');
      setProblem(explainBriefly(error));
    }
  }
  const pick = (year: number) => () => {
    setProblem(null);
    setPicked(year);
    setOpen(false);
  };
  return (
    <Section title="For your taxes">
      <Rows>
        <PayRow mark={<IconBadge icon="paper" tint={2} />} title="Pay list" line="Every day of a year, to save or send" hint="Opens the years to pick from" onPress={() => setOpen(true)} />
      </Rows>
      {problem && <Problem>{problem}</Problem>}
      {/* The phone's own sheet can only open once this one is gone. */}
      <Sheet open={open} title="Which year?" onClose={() => setOpen(false)} onClosed={share}>
        <Text type="body" color="muted">
          Before taxes. It is a list for you, not a tax form.
        </Text>
        <SheetOptions options={[pay.year, pay.year - 1].map((year) => ({ label: String(year), icon: 'paper', onPress: pick(year) }))} />
      </Sheet>
    </Section>
  );
}

const styles = StyleSheet.create({
  fill: { flexGrow: 1 },
  total: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, paddingVertical: 6, paddingHorizontal: 14, borderRadius: 18, backgroundColor: Colors.mint },
});
