import { useRef } from 'react';

import { ChoiceRows } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { useErrors } from '@/lib/form';
import { haptics } from '@/lib/haptics';
import { KNOWS } from '@/lib/known';
import { useKnownDraft } from '@/lib/known-draft';
import { useNextPage } from '@/lib/use-next-page';

export default function AddKnows() {
  const { first, knows, setKnows } = useKnownDraft();
  const screen = useRef<ScreenHandle>(null);
  const open = useNextPage();
  const { error, submit } = useErrors({ knows: knows ? null : 'Pick one.' });

  function next() {
    const wrong = submit();
    if (!wrong) return open('/bench/add/check');
    haptics.error();
    screen.current?.reveal(wrong.name, wrong.message);
  }

  return (
    <QuestionScreen ref={screen} title={`How do you know ${first}?`} lead="You know them already, so there is no interview or visit." onContinue={next}>
      <Field name="knows" error={error('knows')}>
        <ChoiceRows options={KNOWS} selected={knows} wrong={!!error('knows')} onPress={setKnows} />
      </Field>
    </QuestionScreen>
  );
}
