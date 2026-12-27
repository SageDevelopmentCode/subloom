import { router } from 'expo-router';
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { Field } from '@/components/ui/field';
import { Note } from '@/components/ui/notice';
import { PhotoCard } from '@/components/ui/photo-card';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { signUpOf, type Side } from '@/lib/account';
import { useErrors } from '@/lib/form';
import { useUploads, type Upload } from '@/lib/uploads';
import { useQuestion } from '@/lib/use-question';

/** Where the camera ends up: what arrived, and a way to take either one again. */
export function PhotosQuestion({ side }: { side: Side }) {
  const { account, saving, problem, answer } = useQuestion('photos', side);
  const uploads = useUploads();
  const screen = useRef<ScreenHandle>(null);

  const front = uploads.get('id_front');
  const selfie = uploads.get('selfie');
  const id = signUpOf(account)?.id_has_back === false ? front : bothSides(front, uploads.get('id_back'));
  const errors = useErrors({
    id: needs(id, 'Add your photo ID.', 'Your ID photo was not sent. Tap it to try again.'),
    selfie: needs(selfie, 'Add a selfie.', 'Your selfie was not sent. Tap it to try again.'),
  });
  const sending = id.status === 'sending' || selfie.status === 'sending';
  const ready = id.status === 'done' && selfie.status === 'done';

  function open(part: 'front' | 'selfie', upload: Upload) {
    if (upload.status === 'failed') {
      for (const kind of part === 'front' ? (['id_front', 'id_back'] as const) : (['selfie'] as const)) {
        if (uploads.get(kind).status === 'failed') uploads.retry(kind);
      }
      return;
    }
    if (upload.status !== 'sending') router.push({ pathname: `/${side}/person/camera`, params: { part, again: '1' } });
  }

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal('photos', wrong.message);
    await answer(async () => ((await uploads.settled()) ? undefined : false));
  }

  return (
    <QuestionScreen
      ref={screen}
      title={ready ? 'Your photos are in' : 'Your ID and selfie'}
      lead={ready ? 'Tap one to take it again.' : sending ? 'You can go on while they send.' : undefined}
      problem={problem}
      busy={saving}
      busyLabel={sending ? 'Finishing your photos' : 'Saving'}
      onContinue={next}>
      <Field name="photos" error={errors.error('id') ?? errors.error('selfie')}>
        <View style={styles.photos}>
          <PhotoCard label="Photo ID" icon="id" upload={id} wrong={!!errors.error('id')} onPress={() => open('front', id)} />
          <PhotoCard
            label="Selfie"
            icon="smile"
            upload={selfie}
            wrong={!!errors.error('selfie')}
            onPress={() => open('selfie', selfie)}
          />
        </View>
      </Field>
      <Note icon="bin" color="#245A3C">
        Photos deleted within 7 days of your result
      </Note>
    </QuestionScreen>
  );
}

function needs(upload: Upload, missing: string, failed: string) {
  if (upload.status === 'failed') return failed;
  return upload.status === 'empty' ? missing : null;
}

/** A license has two photos but one card. The card follows whichever needs the most attention. */
function bothSides(front: Upload, back: Upload): Upload {
  for (const status of ['failed', 'empty', 'sending'] as const) {
    if (front.status === status || back.status === status) {
      return { status, progress: (front.progress + back.progress) / 2 };
    }
  }
  return front;
}

const styles = StyleSheet.create({ photos: { flexDirection: 'row', gap: 10 } });
