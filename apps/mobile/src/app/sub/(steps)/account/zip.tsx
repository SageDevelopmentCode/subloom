import { useRef } from 'react';

import { CheckRow } from '@/components/ui/check-row';
import { Field } from '@/components/ui/field';
import { Callout } from '@/components/ui/notice';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { useErrors } from '@/lib/form';
import { haptics } from '@/lib/haptics';
import { useDraft } from '@/lib/school-draft';
import { saveSub } from '@/lib/sub-api';
import { OPEN_STATE, stateName } from '@/lib/us-states';
import { useQuestion } from '@/lib/use-question';
import { checkSubZip, zipState } from '@/lib/zip-state';

/** Where they are, that they are an adult, and a yes to the terms. */
export default function ZipQuestion() {
  const { account, saving, problem, answer } = useQuestion('zip', 'sub');
  const screen = useRef<ScreenHandle>(null);
  const [draft, change] = useDraft('zip', { zip: account?.sub?.zip ?? '', adult: !!account?.sub?.adult_confirmed_at });
  const errors = useErrors({
    zip: checkSubZip(draft.zip),
    adult: draft.adult ? null : 'Tick this to go on. You have to be 18 or older to sub.',
  });
  const state = zipState(draft.zip);

  async function next() {
    const wrong = errors.submit();
    if (wrong) {
      haptics.error();
      return screen.current?.reveal(wrong.name, wrong.message);
    }
    const now = new Date().toISOString();
    await answer((current) =>
      saveSub(current, {
        zip: draft.zip,
        adult_confirmed_at: current.sub?.adult_confirmed_at ?? now,
        terms_accepted_at: current.sub?.terms_accepted_at ?? now,
      })
    );
  }

  return (
    <QuestionScreen
      ref={screen}
      title="Where do you live?"
      lead="Only to work out how far a school is."
      problem={problem}
      busy={saving}
      onContinue={next}>
      <TextField
        name="zip"
        label="ZIP code"
        value={draft.zip}
        onChangeText={(zip) => change({ zip: zip.replace(/\D/g, '').slice(0, 5) })}
        onBlur={() => errors.leave('zip', draft.zip)}
        error={errors.error('zip')}
        autoFocus={!draft.zip}
        keyboardType="number-pad"
        autoComplete="postal-code"
        textContentType="postalCode"
        maxLength={10}
        placeholder="78701"
      />
      {state && state !== OPEN_STATE && (
        <Callout icon="leaf">
          We are not in {stateName(state) ?? 'your area'} yet. You can still join the waitlist.
        </Callout>
      )}
      <Field name="adult" error={errors.error('adult')}>
        <CheckRow
          label="I am 18 or older and agree to the sub terms"
          checked={draft.adult}
          wrong={!!errors.error('adult')}
          onPress={() => change({ adult: !draft.adult })}
        />
      </Field>
    </QuestionScreen>
  );
}
