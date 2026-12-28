import { useRef, useState } from 'react';

import { Note } from '@/components/ui/notice';
import { TextField, type TextInputRef } from '@/components/ui/text-field';
import { useErrors } from '@/lib/form';
import { useNow } from '@/lib/use-now';
import { checkFinished, dateOf, formatDate } from '@/lib/when';

type Start = { company?: string | null; finishedOn?: string | null; /** A new check has to be from after this day. */ after?: string | null };

/** Who ran a background check and when it finished: the only two things we keep about one. */
export function useCheckAnswers({ company: ran, finishedOn, after }: Start = {}) {
  const now = useNow();
  const [company, setCompany] = useState(ran ?? '');
  const [finished, setFinished] = useState(finishedOn ? formatDate(finishedOn.replace(/(\d+)-(\d+)-(\d+)/, '$2$3$1')) : '');
  const typed = dateOf(finished);
  const errors = useErrors({
    company: company.trim().length < 2 ? 'Enter who ran the check.' : null,
    finished: checkFinished(finished, now) ?? (after && typed && typed <= after ? 'That is the check you already have. Enter the date of the new one.' : null),
  });
  return { company, setCompany, finished, setFinished, errors, submit: errors.submit, value: () => ({ company, finishedOn: typed! }) };
}

export function CheckFields({ answers }: { answers: ReturnType<typeof useCheckAnswers> }) {
  const second = useRef<TextInputRef>(null);
  const { company, setCompany, finished, setFinished, errors } = answers;
  return (
    <>
      <TextField
        name="company"
        label="Who ran it?"
        value={company}
        onChangeText={setCompany}
        onBlur={() => errors.leave('company', company)}
        error={errors.error('company')}
        placeholder="Company"
        autoCapitalize="words"
        autoCorrect={false}
        maxLength={80}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => second.current?.focus()}
      />
      <TextField
        ref={second}
        name="finished"
        label="Finished"
        value={finished}
        onChangeText={(words) => setFinished(words.length < finished.length ? words : formatDate(words))}
        onBlur={() => errors.leave('finished', finished)}
        error={errors.error('finished')}
        placeholder="MM/DD/YYYY"
        keyboardType="number-pad"
        maxLength={10}
      />
      <Note icon="shield">We keep these two lines and nothing from the report.</Note>
    </>
  );
}
