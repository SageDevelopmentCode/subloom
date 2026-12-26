import { router } from 'expo-router';
import { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Segmented } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Callout, Note } from '@/components/ui/notice';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { hasDocument } from '@/lib/account';
import { useErrors } from '@/lib/form';
import { haptics } from '@/lib/haptics';
import { saveSchool } from '@/lib/school-api';
import { clearDraft, useDraft } from '@/lib/school-draft';
import { goOn } from '@/lib/use-question';
import { useStep } from '@/lib/use-step';

const ID_TYPES = [
  { value: 'card', label: 'License or ID' },
  { value: 'passport', label: 'Passport' },
] as const;

/** What the ID check is, and a yes to it, before any camera opens. */
export default function IdQuestion() {
  const { account, saving, problem, save } = useStep();
  const screen = useRef<ScreenHandle>(null);
  const school = account?.school;
  const [draft, change] = useDraft('id-check', {
    byVideo: school?.id_by_video ?? false,
    type: (school?.id_has_back === false ? 'passport' : 'card') as (typeof ID_TYPES)[number]['value'],
    agreed: !!school?.id_photo_consent_at,
  });
  const errors = useErrors({ agreed: draft.byVideo || draft.agreed ? null : 'Tick the box to go on.' });
  const started = !!account && (hasDocument(account, 'id_front') || hasDocument(account, 'selfie'));

  async function next() {
    const wrong = errors.submit();
    if (wrong) {
      haptics.error();
      return screen.current?.reveal(wrong.name, wrong.message);
    }
    await save(
      async (current) => {
        await saveSchool(
          current,
          draft.byVideo
            ? { id_by_video: true }
            : {
                id_by_video: false,
                id_has_back: draft.type === 'card',
                id_photo_consent_at: current.school?.id_photo_consent_at ?? new Date().toISOString(),
              }
        );
        clearDraft('id-check');
      },
      (latest) => {
        // With nothing taken yet, go straight to the camera. Otherwise show what is there.
        if (draft.byVideo || started) goOn(latest, 'id-check');
        else router.push('/school/person/camera');
      }
    );
  }

  return (
    <QuestionScreen
      ref={screen}
      title="Show us it is you"
      lead="So subs know a real person is behind the school."
      problem={problem}
      label={draft.byVideo || started ? 'Continue' : 'Start the camera'}
      busy={saving}
      onContinue={next}
      extra={
        <TextLink
          icon={draft.byVideo ? 'camera' : 'video'}
          label={draft.byVideo ? 'Use photos instead' : 'No ID photo? Video call'}
          onPress={() => change({ byVideo: !draft.byVideo })}
        />
      }>
      {draft.byVideo ? (
        <Callout icon="video">We will call you on your mobile to check your ID by video. Nothing to upload.</Callout>
      ) : (
        <>
          <Segmented options={ID_TYPES} selected={draft.type} onPress={(type) => change({ type })} />
          <View style={styles.notes}>
            <Note icon="camera">
              {draft.type === 'card' ? 'Front, back, then a selfie' : 'The photo page, then a selfie'}
            </Note>
            <Note icon="person">A person on our team compares your ID and selfie</Note>
            <Note icon="bin" color="#245A3C">
              Photos deleted within 7 days of your result
            </Note>
          </View>
          <Field name="agreed" error={errors.error('agreed')}>
            <Pressable
              onPress={() => {
                haptics.select();
                change({ agreed: !draft.agreed });
              }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: draft.agreed }}
              accessibilityLabel="I agree to my ID and selfie being compared">
              <Card style={[styles.consent, !!errors.error('agreed') && { borderColor: Colors.danger }]}>
                <View
                  style={[
                    styles.box,
                    draft.agreed && styles.boxOn,
                    !!errors.error('agreed') && { borderColor: Colors.danger },
                  ]}>
                  {draft.agreed && <Icon name="check" size={16} strokeWidth={3.5} color={Colors.white} />}
                </View>
                <Text type="bodyBold" style={styles.fill}>
                  I agree to my ID and selfie being compared
                </Text>
              </Card>
            </Pressable>
          </Field>
        </>
      )}
    </QuestionScreen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  notes: { gap: 12 },
  consent: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  box: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.field,
    borderRadius: 7,
    backgroundColor: Colors.white,
  },
  boxOn: { borderColor: Colors.leaf, backgroundColor: Colors.leaf },
});
