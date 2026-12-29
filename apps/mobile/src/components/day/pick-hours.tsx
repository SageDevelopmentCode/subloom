import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SelectField } from '@/components/ui/select-field';
import { PickerSheet } from '@/components/ui/sheet';
import { atTime, timeOf, timesAround } from '@/lib/on-shift';
import { timeWords } from '@/lib/shifts';
import { useLargeText } from '@/lib/use-large-text';

type Span = { from: string; to: string };
type PickHoursProps = {
  /** When someone came and left. */
  value: Span;
  onChange: (value: Span) => void;
  day: { day: string; starts_at: string; ends_at: string; offset: number };
  now: number;
  labels?: [string, string];
};

/** Two times side by side, in the school's own time. Only times that can be true are in the list. */
export function PickHours({ value, onChange, day, now, labels = ['In at', 'Out at'] }: PickHoursProps) {
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  const stacked = useLargeText();
  const { offset } = day;
  // Around what was booked, and what is picked now is always in it.
  const list = (which: 'from' | 'to') => {
    const around = which === 'from' ? timesAround(day.starts_at, offset, now, 60, 240) : timesAround(day.ends_at, offset, now, 300, 180);
    const own = timeOf(value[which], offset);
    return [...new Set([...around, own])].sort().map((time) => [time, timeWords(time)] as const);
  };
  const field = (which: 'from' | 'to', label: string) => (
    <View style={!stacked && styles.half}>
      <SelectField name={which} label={label} value={timeWords(timeOf(value[which], offset))} placeholder="Pick" onPress={() => setPicking(which)} />
    </View>
  );
  return (
    <View style={[styles.row, stacked && styles.stacked]}>
      {field('from', labels[0])}
      {field('to', labels[1])}
      <PickerSheet
        open={!!picking}
        title={picking === 'to' ? 'When did it end?' : 'When did it start?'}
        options={picking ? list(picking) : []}
        selected={picking ? timeOf(value[picking], offset) : null}
        onPick={(time) => {
          if (picking) onChange({ ...value, [picking]: atTime(day.day, time, offset) });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  stacked: { flexDirection: 'column' },
  half: { flex: 1 },
});
