import { StyleSheet, View } from 'react-native';

import { ChoiceChips } from '@/components/ui/choices';
import { Text } from '@/components/ui/text';
import { countSubs, namesOf, shortPayOptions, type ShortPay } from '@/lib/gone-wrong';
import { dateWords, type SchoolDay } from '@/lib/shifts';

type ShortPayChoiceProps = { days: readonly SchoolDay[]; picked: ShortPay | null; onPick: (pay: ShortPay) => void; /** They went on without an answer. */ wrong?: boolean; /** Some of the subs start later, so they are not asked about. */ some?: boolean };

/** A day that starts in less than 24 hours. The school decides, and nothing is picked for it. */
export function ShortPayChoice({ days, picked, onPick, wrong, some = false }: ShortPayChoiceProps) {
  const many = countSubs(days) > 1;
  const who = many && !some ? 'them' : namesOf(days);
  const when = some ? `${[...new Set(days.map(({ day }) => dateWords(day)))].join(' and ')} starts` : many || days.length > 1 ? 'They start' : 'It starts';
  return (
    <View style={styles.all}>
      <View accessible>
        <Text type="strong" accessibilityRole="header">
          {`Pay ${who} for the short notice?`}
        </Text>
        <Text type="body" color="muted">
          {`${when} in less than 24 hours. You decide.`}
        </Text>
      </View>
      <ChoiceChips options={shortPayOptions(days)} selected={picked} onPress={onPick} wrong={wrong} />
    </View>
  );
}

const styles = StyleSheet.create({ all: { gap: 10, paddingTop: 4 } });
