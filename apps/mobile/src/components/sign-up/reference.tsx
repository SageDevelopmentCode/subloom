import { useRef } from 'react';
import type { TextInputProps } from 'react-native';

import { Segmented } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { Note } from '@/components/ui/notice';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { TextField, type TextInputRef } from '@/components/ui/text-field';
import { useErrors } from '@/lib/form';
import { useDraft } from '@/lib/school-draft';
import { saveReference } from '@/lib/sub-api';
import { RELATIONSHIPS, type Relationship } from '@/lib/sub-options';
import { useSession } from '@/lib/session';
import { useQuestion } from '@/lib/use-question';
import { checkReferenceEmail } from '@/lib/validate';

/** The phone would offer the person's own name and email, which is never right here. */
const NOT_THEIR_OWN = { autoComplete: 'off', textContentType: 'none', autoCorrect: false } as const satisfies TextInputProps;

/** One of the two people who have seen this sub with kids. */
export function ReferenceQuestion({ position }: { position: 1 | 2 }) {
  const id = position === 1 ? 'reference-1' : 'reference-2';
  const { session } = useSession();
  const { account, saving, problem, answer } = useQuestion(id, 'sub');
  const screen = useRef<ScreenHandle>(null);
  const emailInput = useRef<TextInputRef>(null);
  const saved = account?.references.find((one) => one.position === position);
  const other = account?.references.find((one) => one.position !== position);

  const [draft, change] = useDraft(id, {
    name: saved?.name ?? '',
    email: saved?.email ?? '',
    relationship: (saved?.relationship ?? null) as Relationship | null,
  });
  const errors = useErrors({
    name: draft.name.trim().length >= 2 ? null : 'Enter their name.',
    email: checkReferenceEmail(draft.email, session?.user.email, other?.email),
    relationship: draft.relationship ? null : 'Pick how they know you.',
  });

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await answer((current) =>
      saveReference(current.sub!, position, {
        name: draft.name.trim(),
        email: draft.email.trim().toLowerCase(),
        relationship: draft.relationship!,
      })
    );
  }

  return (
    <QuestionScreen
      ref={screen}
      title={position === 1 ? 'Who has seen you with kids?' : 'And one more person?'}
      lead={position === 1 ? 'The first of two people. Not family, please.' : 'Someone else who has seen you with kids.'}
      problem={problem}
      busy={saving}
      onContinue={next}>
      <TextField
        {...NOT_THEIR_OWN}
        name="name"
        label="Their name"
        value={draft.name}
        onChangeText={(name) => change({ name })}
        onBlur={() => errors.leave('name', draft.name)}
        error={errors.error('name')}
        autoFocus={!draft.name}
        autoCapitalize="words"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => emailInput.current?.focus()}
        placeholder={position === 1 ? 'Dana Brooks' : 'Luis Vega'}
        maxLength={120}
      />
      <TextField
        {...NOT_THEIR_OWN}
        ref={emailInput}
        name="email"
        label="Their email"
        value={draft.email}
        onChangeText={(email) => change({ email })}
        onBlur={() => errors.leave('email', draft.email)}
        error={errors.error('email')}
        keyboardType="email-address"
        autoCapitalize="none"
        returnKeyType="done"
        placeholder={position === 1 ? 'dana@example.com' : 'luis@example.com'}
        maxLength={254}
      />
      <Field name="relationship" label="How do they know you?" error={errors.error('relationship')}>
        <Segmented
          options={RELATIONSHIPS}
          selected={draft.relationship}
          wrong={!!errors.error('relationship')}
          onPress={(relationship) => change({ relationship })}
        />
      </Field>
      <Note icon="chat">We contact them, so let them know to expect us</Note>
    </QuestionScreen>
  );
}
