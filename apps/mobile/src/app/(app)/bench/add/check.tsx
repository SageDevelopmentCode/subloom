import { useRef } from 'react';
import { Keyboard, StyleSheet } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { CheckFields } from '@/components/match/check-fields';
import { ChoiceRows } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { Note } from '@/components/ui/notice';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { useErrors } from '@/lib/form';
import { haptics } from '@/lib/haptics';
import { useKnownDraft } from '@/lib/known-draft';
import { soft } from '@/lib/soft';
import { useNextPage } from '@/lib/use-next-page';

const CHECKED = [
  { value: 'no', label: 'Not yet', icon: 'clock' },
  { value: 'yes', label: 'Yes, from the last year', icon: 'shield' },
] as const;

export default function AddCheck() {
  const { first, checked, setChecked, check } = useKnownDraft();
  const screen = useRef<ScreenHandle>(null);
  const open = useNextPage();
  const { error, submit } = useErrors({ checked: checked ? null : 'Pick one.' });

  function next() {
    const wrong = submit() ?? (checked === 'yes' ? check.submit() : null);
    if (!wrong) {
      Keyboard.dismiss();
      return open('/bench/add/send');
    }
    haptics.error();
    screen.current?.reveal(wrong.name, wrong.message);
  }

  return (
    <QuestionScreen ref={screen} title={`Does ${first} have a background check?`} lead="One your school ran, or has a copy of." onContinue={next}>
      <Field name="checked" error={error('checked')}>
        <ChoiceRows options={CHECKED} selected={checked} wrong={!!error('checked')} onPress={setChecked} />
      </Field>
      {checked === 'yes' && (
        <Animated.View entering={soft(FadeIn.duration(180))} style={styles.check}>
          <CheckFields answers={check} />
        </Animated.View>
      )}
      {checked === 'no' && (
        <Animated.View entering={soft(FadeIn.duration(180))}>
          <Note icon="shield">No problem. You run it after they say yes, before they join your bench.</Note>
        </Animated.View>
      )}
    </QuestionScreen>
  );
}

const styles = StyleSheet.create({ check: { gap: 16 } });
