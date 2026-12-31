import { useState } from 'react';

import { Button, TextLink } from '@/components/ui/button';
import { ChoiceRows } from '@/components/ui/choices';
import { Problem } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { addShortPay } from '@/lib/days-api';
import { morePay, type ShortPay } from '@/lib/gone-wrong';
import { haptics } from '@/lib/haptics';
import { usePayAction } from '@/lib/pays';
import type { SchoolDay } from '@/lib/shifts';
import { firstName } from '@/lib/sub-options';

/** A school that changes its mind can still pay for the short notice, for a week. It never goes down. */
export function AddPay({ day }: { day: SchoolDay }) {
  const { doing, problem, run } = usePayAction();
  const [open, setOpen] = useState(false);
  const [pay, setPay] = useState<ShortPay | null>(null);
  const options = morePay(day);
  const name = firstName(day.name ?? 'the sub');
  if (options.length === 0) return null;
  const picked = options.length === 1 ? options[0].value : pay;
  async function add() {
    if (!picked) return;
    if (!(await run('add', 'adding pay for short notice', () => addShortPay(day.id, picked)))) return;
    haptics.success();
    setOpen(false);
  }
  return (
    <>
      <TextLink icon="cash" label={day.cancel?.pay === 'hours' ? 'Pay for the whole day' : `Pay ${name} for the short notice`} onPress={() => setOpen(true)} />
      <Sheet open={open} title={`Pay ${name} for the short notice?`} onClose={() => setOpen(false)}>
        <Text type="lead">{`${name} hears it right away. You can't take it back later.`}</Text>
        {options.length > 1 ? <ChoiceRows options={options} selected={picked} onPress={setPay} /> : <Text type="strong">{options[0].label}</Text>}
        {problem && <Problem>{problem}</Problem>}
        <Button label="Add pay" busyLabel="One moment" busy={doing === 'add'} disabled={!picked} onPress={add} />
        <Button kind="secondary" label="Not now" disabled={!!doing} onPress={() => setOpen(false)} />
      </Sheet>
    </>
  );
}
