import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';

import { ChoiceTiles } from '@/components/ui/choices';
import { EditScreen } from '@/components/ui/edit-screen';
import { Field } from '@/components/ui/field';
import { Note } from '@/components/ui/notice';
import type { ScreenHandle } from '@/components/ui/screen';
import { Sheet, SheetOptions } from '@/components/ui/sheet';
import { TextField } from '@/components/ui/text-field';
import { UploadRow, UploadTarget } from '@/components/ui/upload-card';
import type { Account } from '@/lib/account';
import { choose } from '@/lib/choose';
import { checkPublicWords } from '@/lib/contact';
import { useErrors } from '@/lib/form';
import { haptics } from '@/lib/haptics';
import { checkMonth, formatMonth, monthEnd } from '@/lib/month';
import { addCredential, CREDENTIALS_BUCKET, deleteCredential } from '@/lib/profile-api';
import { CREDENTIAL_KINDS, optionOf, type CredentialKind } from '@/lib/profile-options';
import { report } from '@/lib/report';
import { useEdit } from '@/lib/use-edit';
import { useUpload } from '@/lib/use-upload';

type Source = 'camera' | 'photos' | 'files';

/** What more there is to say about some kinds. Schools see it. */
const DETAILS: Partial<Record<CredentialKind, { label: string; placeholder: string }>> = {
  certificate: { label: 'What does it cover?', placeholder: 'Texas, grades K to 6' },
  degree: { label: 'What is it in?', placeholder: 'Education' },
  special_needs: { label: 'What kind?', placeholder: 'Autism, speech' },
  other: { label: 'What is it?', placeholder: 'Water safety' },
};

export default function AddCredential() {
  // Opened from training they named when they signed up, or from an old card that this one replaces.
  const { kind: asked, replaces } = useLocalSearchParams<{ kind?: string; replaces?: string }>();
  const screen = useRef<ScreenHandle>(null);
  const { upload, send, retry, sent } = useUpload(CREDENTIALS_BUCKET, 'credential');
  const [picking, setPicking] = useState(false);
  const source = useRef<Source | null>(null);
  const { values, change, save, ...edit } = useEdit(
    { kind: null as CredentialKind | null, title: '', number: '', goodUntil: '' },
    { start: { kind: optionOf(CREDENTIAL_KINDS, asked)?.value ?? null }, also: upload.status !== 'empty' }
  );
  const details = values.kind && DETAILS[values.kind];
  const lasts = values.kind === 'degree';
  const canCheck = upload.status !== 'empty' || values.number.trim() !== '';

  const errors = useErrors({
    kind: values.kind ? null : 'Pick what you are adding.',
    title: details && (values.kind === 'other' || values.title.trim()) ? checkPublicWords(values.title, 'Give it a name.') : null,
    file: upload.status === 'failed' ? 'Your photo was not sent. Try it again.' : null,
    goodUntil: lasts ? null : checkMonth(values.goodUntil),
  });

  function close(from: Source | null) {
    source.current = from;
    setPicking(false);
  }

  async function pick() {
    const from = source.current;
    source.current = null;
    if (!from) return;
    const picked = await choose(from, 'Photo of my card');
    if (picked) send(picked);
  }

  async function done() {
    const wrong = errors.submit();
    if (wrong) {
      haptics.error();
      return screen.current?.reveal(wrong.name, wrong.message);
    }
    const add = async (current: Account) => {
      // The photo may still be on its way. Wait for it here instead of making them watch it.
      const file = await sent();
      if (upload.status !== 'empty' && !file) return false;
      const id = await addCredential(current, {
        kind: values.kind!,
        title: (details && values.title.trim()) || null,
        number: values.number.trim() || null,
        good_until: lasts ? null : monthEnd(values.goodUntil),
        ...file,
      });
      const old = current.credentials.find((one) => one.id === replaces);
      if (old) {
        try {
          await deleteCredential(old);
        } catch (error) {
          // The new one is safe, and they can still remove the old one from the list.
          report(error, 'removing the credential a new one replaces');
        }
      }
      return id;
    };
    // Saves even when all they did was agree with the kind already picked for them.
    await save(['credentials'], add, 'Saved');
  }

  return (
    <EditScreen
      ref={screen}
      title="Add a credential"
      gap={22}
      problem={edit.problem}
      saving={edit.saving}
      done={edit.done}
      busyLabel={upload.status === 'sending' ? 'Finishing your upload' : 'Saving'}
      onSave={done}>
      <Field name="kind" error={errors.error('kind')}>
        <ChoiceTiles
          options={CREDENTIAL_KINDS}
          selected={values.kind ? [values.kind] : []}
          wrong={!!errors.error('kind')}
          onPress={(kind) => change({ kind })}
        />
      </Field>
      {details && (
        <TextField
          key={values.kind}
          name="title"
          label={details.label}
          aside={values.kind === 'other' ? undefined : 'Optional'}
          placeholder={details.placeholder}
          value={values.title}
          onChangeText={(title) => change({ title })}
          onBlur={() => errors.leave('title', values.title)}
          error={errors.error('title')}
          maxLength={60}
          autoCapitalize="sentences"
          returnKeyType="done"
        />
      )}
      {/* A failed upload already says so on its own card. */}
      <Field name="file" label="Photo of it" aside="Optional" error={upload.status === 'failed' ? null : errors.error('file')}>
        {upload.status === 'empty' ? (
          <UploadTarget label="Take a photo or upload" onPress={() => setPicking(true)} />
        ) : (
          <UploadRow upload={upload} fallbackName="Photo of my card" onRetry={retry} onReplace={() => setPicking(true)} />
        )}
      </Field>
      <TextField
        name="number"
        label="Number on it"
        aside="Optional"
        placeholder="1234567"
        value={values.number}
        onChangeText={(number) => change({ number })}
        maxLength={60}
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="done"
      />
      {!lasts && (
        <TextField
          name="goodUntil"
          label="Good until"
          aside="If it has a date"
          placeholder="11/2027"
          value={values.goodUntil}
          onChangeText={(text) => change({ goodUntil: formatMonth(text) })}
          onBlur={() => errors.leave('goodUntil', values.goodUntil)}
          error={errors.error('goodUntil')}
          keyboardType="number-pad"
          maxLength={7}
        />
      )}
      <Note icon="search">
        {canCheck
          ? 'We look it up. If it matches, you get a green check.'
          : 'Add a photo or a number and we can check it. Without one, it says "Added by you".'}
      </Note>
      <Note icon="eye">Schools see the type and date, not your photo or number. We delete the photo 30 days after we check it.</Note>
      <Sheet open={picking} title="Add a photo of it" onClose={() => close(null)} onClosed={pick}>
        <SheetOptions
          options={[
            { label: 'Take a photo', icon: 'camera', onPress: () => close('camera') },
            { label: 'Choose a photo', icon: 'photos', onPress: () => close('photos') },
            { label: 'Choose a file', icon: 'paper', onPress: () => close('files') },
          ]}
        />
      </Sheet>
    </EditScreen>
  );
}
