import { useRef } from 'react';

import { TextLink } from '@/components/ui/button';
import { ChoiceRows } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { Callout, Note } from '@/components/ui/notice';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { useErrors } from '@/lib/form';
import { PROOFS, type Proof } from '@/lib/proofs';
import { saveSchool } from '@/lib/school-api';
import { useDraft } from '@/lib/school-draft';
import { useQuestion } from '@/lib/use-question';

export default function ProofQuestion() {
  const { account, saving, problem, answer } = useQuestion('proof');
  const screen = useRef<ScreenHandle>(null);
  const [draft, change] = useDraft('proof', {
    type: (account?.school?.proof_type ?? null) as Proof | null,
    byVideo: account?.school?.proof_by_video ?? false,
  });
  const errors = useErrors({ type: draft.byVideo || draft.type ? null : 'Pick what you have, or ask for a video call.' });

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await answer((current) => saveSchool(current, { proof_type: draft.type, proof_by_video: draft.byVideo }));
  }

  return (
    <QuestionScreen
      ref={screen}
      title="Prove it is a real school"
      lead={draft.byVideo ? 'By video call.' : 'Which of these do you have?'}
      problem={problem}
      busy={saving}
      onContinue={next}
      extra={
        <TextLink
          icon={draft.byVideo ? 'paper' : 'video'}
          label={draft.byVideo ? 'I have paperwork' : 'No paperwork? Video call'}
          onPress={() => change({ byVideo: !draft.byVideo })}
        />
      }>
      {draft.byVideo ? (
        <Callout icon="video">
          We will call you on your mobile to set up a short video tour of the school. Nothing to upload.
        </Callout>
      ) : (
        <>
          <Field name="type" error={errors.error('type')}>
            <ChoiceRows
              options={PROOFS}
              selected={draft.type}
              wrong={!!errors.error('type')}
              onPress={(type) => change({ type })}
            />
          </Field>
          <Note icon="search">Must show school name and address, under a year old</Note>
        </>
      )}
    </QuestionScreen>
  );
}
