import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert } from 'react-native';

import { StepRows, type StepRow } from '@/components/match/step-rows';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { Field } from '@/components/ui/field';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { deleteAccount } from '@/lib/bench-api';
import { sumOwed } from '@/lib/pay';
import { usePays } from '@/lib/pays';
import { moneyWords } from '@/lib/rate';
import { useSession } from '@/lib/session';
import { explain } from '@/lib/errors';
import { useErrors } from '@/lib/form';
import { land } from '@/lib/land';
import { report } from '@/lib/report';
import { supabase } from '@/lib/supabase';

const SCHOOL_GOES: readonly StepRow[] = [
  { icon: 'leaf', title: 'Your bench', line: 'Everyone on it, your notes and your call order' },
  { icon: 'chat', title: 'Your chats and invites', line: 'Also for the people you wrote with' },
  { icon: 'paper', title: 'Your papers and ID photos', line: 'And everything about your school' },
];
const SUB_GOES: readonly StepRow[] = [
  { icon: 'leaf', title: 'Your profile', line: 'It comes down right away, for every school' },
  { icon: 'chat', title: 'Your chats and booked days', line: 'Schools you are booked with lose their sub' },
  { icon: 'id', title: 'Your ID photos and credentials', line: 'And everything about your work' },
];

/** For good, so it says what goes and asks once more. */
export default function DeleteAccount() {
  const screen = useRef<ScreenHandle>(null);
  const [sure, setSure] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { account } = useSession();
  const { pay } = usePays();
  const isSub = !!account?.sub;
  const owed = sumOwed(pay?.days ?? []);
  const errors = useErrors({ sure: sure ? null : 'Tick this first.' });

  async function remove() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    setDeleting(true);
    setProblem(null);
    try {
      await deleteAccount();
    } catch (error) {
      report(error, 'deleting an account');
      setProblem(explain(error));
      setDeleting(false);
      return;
    }
    // The account is gone, so this only clears the phone.
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) report(error, 'signing out after deleting an account');
    land(['/start']);
    Alert.alert('Your account is deleted', 'Thank you for trying Subloom.');
  }

  return (
    <Screen
      ref={screen}
      gap={18}
      header={<PlainHeader title="Delete account" back="/home" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button kind="secondary" danger label="Delete my account" busyLabel="Deleting" busy={deleting} onPress={remove} />
          <Button label="Keep my account" disabled={deleting} onPress={() => router.back()} />
        </>
      }>
      <Text type="lead">This removes everything you have on Subloom.</Text>
      {owed > 0 && <Problem>{isSub ? `Schools still owe you ${moneyWords(owed)}. Nobody can remind them once you are gone.` : `You still owe ${moneyWords(owed)} to your subs. Deleting this does not change that.`}</Problem>}
      <StepRows steps={isSub ? SUB_GOES : SCHOOL_GOES} />
      <Field name="sure" error={errors.error('sure')}>
        <CheckRow label="I understand that this can't be undone" checked={sure} wrong={!!errors.error('sure')} onPress={() => setSure(!sure)} />
      </Field>
      <Note icon="paper">{isSub ? 'Schools you worked for keep a small pay record: your name, the day, the hours and the amount.' : 'Subs who worked for you keep a small pay record: your school, the day, the hours and the amount.'}</Note>
      <Note icon="flag">If someone reported a problem, our team keeps that report for 90 days.</Note>
    </Screen>
  );
}
