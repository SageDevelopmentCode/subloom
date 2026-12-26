import { useRef } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { useErrors } from '@/lib/form';
import { saveProfile } from '@/lib/school-api';
import { useDraft } from '@/lib/school-draft';
import { useQuestion } from '@/lib/use-question';
import { checkPhone, formatPhone, phoneDigits } from '@/lib/validate';

export default function MobileQuestion() {
  const { account, saving, problem, answer } = useQuestion('mobile');
  const screen = useRef<ScreenHandle>(null);
  const [draft, change] = useDraft('mobile', { phone: formatPhone(account?.profile.phone?.replace(/^\+1/, '') ?? '') });
  const errors = useErrors({ phone: checkPhone(draft.phone) });

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await answer((current) =>
      saveProfile(current.profile.id, {
        phone: `+1${phoneDigits(draft.phone)}`,
        terms_accepted_at: current.profile.terms_accepted_at ?? new Date().toISOString(),
      })
    );
  }

  return (
    <QuestionScreen
      ref={screen}
      title="What is your mobile number?"
      lead="Only for calls with your subs or our team."
      problem={problem}
      busy={saving}
      onContinue={next}
      extra={
        <Text type="small" style={styles.center}>
          By continuing you agree to the school terms.
        </Text>
      }>
      <TextField
        name="phone"
        label="Mobile number"
        value={draft.phone}
        // Rewriting the text on every key can swap digits on a slow Android phone, so there it waits.
        onChangeText={(phone) => change({ phone: Platform.OS === 'android' ? phone : formatPhone(phone) })}
        onBlur={() => {
          change({ phone: formatPhone(draft.phone) });
          errors.leave('phone', formatPhone(draft.phone));
        }}
        error={errors.error('phone')}
        autoFocus
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        placeholder="(555) 010-0142"
      />
    </QuestionScreen>
  );
}

const styles = StyleSheet.create({ center: { textAlign: 'center' } });
