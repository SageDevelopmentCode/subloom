import { useRef, useState } from 'react';
import { Keyboard, StyleSheet, View, type TextInputProps } from 'react-native';

import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { SelectField } from '@/components/ui/select-field';
import { PickerSheet } from '@/components/ui/sheet';
import { TextField, type TextInputRef } from '@/components/ui/text-field';
import { useErrors } from '@/lib/form';
import { saveSchool } from '@/lib/school-api';
import { useDraft } from '@/lib/school-draft';
import { OPEN_STATE, stateName, US_STATES } from '@/lib/us-states';
import { useLargeText } from '@/lib/use-large-text';
import { useQuestion } from '@/lib/use-question';
import { checkCity, checkStreet, checkZip, formatZip } from '@/lib/validate';

type StateCode = (typeof US_STATES)[number][0];

/** The open state comes first, so most schools never have to scroll. */
const STATE_CHOICES = [...US_STATES].sort(([a], [b]) => Number(b === OPEN_STATE) - Number(a === OPEN_STATE));

/** The phone would offer the person's home address, which is rarely the school's. */
const NOT_FROM_CONTACTS = { autoComplete: 'off', textContentType: 'none' } as const satisfies TextInputProps;

export default function AddressQuestion() {
  const { account, saving, problem, answer } = useQuestion('address');
  const screen = useRef<ScreenHandle>(null);
  const suiteInput = useRef<TextInputRef>(null);
  const cityInput = useRef<TextInputRef>(null);
  const zipInput = useRef<TextInputRef>(null);
  const largeText = useLargeText();
  const [picking, setPicking] = useState(false);
  const picked = useRef(false);
  const school = account?.school;

  const [draft, change] = useDraft('address', {
    street: school?.street ?? '',
    street2: school?.street2 ?? '',
    city: school?.city ?? '',
    state: (school?.state ?? null) as StateCode | null,
    zip: school?.zip ?? '',
  });
  const errors = useErrors({
    street: checkStreet(draft.street),
    city: checkCity(draft.city),
    state: draft.state ? null : 'Pick the state.',
    zip: checkZip(draft.zip),
  });

  function pickState() {
    Keyboard.dismiss();
    setPicking(true);
  }

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await answer((current) =>
      saveSchool(current, {
        street: draft.street.trim(),
        street2: draft.street2.trim() || null,
        city: draft.city.trim(),
        state: draft.state,
        zip: draft.zip.trim(),
      })
    );
  }

  return (
    <QuestionScreen
      ref={screen}
      title="Where is your school?"
      lead="It should match the address on your papers."
      gap={14}
      problem={problem}
      busy={saving}
      onContinue={next}>
      <TextField
        {...NOT_FROM_CONTACTS}
        name="street"
        label="Street address"
        value={draft.street}
        onChangeText={(street) => change({ street })}
        onBlur={() => errors.leave('street', draft.street)}
        error={errors.error('street')}
        autoFocus={!draft.street}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => suiteInput.current?.focus()}
        placeholder="12 Oak St"
        maxLength={300}
      />
      <TextField
        {...NOT_FROM_CONTACTS}
        ref={suiteInput}
        name="street2"
        label="Apt, suite or building"
        aside="Optional"
        value={draft.street2}
        onChangeText={(street2) => change({ street2 })}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => cityInput.current?.focus()}
        maxLength={120}
      />
      <TextField
        {...NOT_FROM_CONTACTS}
        ref={cityInput}
        name="city"
        label="City"
        value={draft.city}
        onChangeText={(city) => change({ city })}
        onBlur={() => errors.leave('city', draft.city)}
        error={errors.error('city')}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => (draft.state ? zipInput.current?.focus() : pickState())}
        maxLength={120}
      />
      <View style={!largeText && styles.row}>
        <View style={!largeText && styles.state}>
          <SelectField
            name="state"
            label="State"
            value={stateName(draft.state) ?? null}
            placeholder="Pick one"
            error={errors.error('state')}
            hint="Opens a list of states"
            onPress={pickState}
          />
        </View>
        <View style={!largeText && styles.zip}>
          <TextField
            {...NOT_FROM_CONTACTS}
            ref={zipInput}
            name="zip"
            label="ZIP code"
            value={draft.zip}
            onChangeText={(zip) => change({ zip: formatZip(zip) })}
            onBlur={() => errors.leave('zip', draft.zip)}
            error={errors.error('zip')}
            keyboardType="number-pad"
            maxLength={10}
          />
        </View>
      </View>

      <PickerSheet
        open={picking}
        title="State"
        options={STATE_CHOICES}
        selected={draft.state}
        onPick={(state) => {
          change({ state });
          picked.current = true;
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        onClosed={() => {
          if (picked.current && !draft.zip) zipInput.current?.focus();
          picked.current = false;
        }}
      />
    </QuestionScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  state: { flex: 3 },
  zip: { flex: 2 },
});
