import { useRef, useState } from 'react';

import { Field } from '@/components/ui/field';
import { Note } from '@/components/ui/notice';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { Sheet, SheetOptions } from '@/components/ui/sheet';
import { UploadRow, UploadTarget } from '@/components/ui/upload-card';
import { choose } from '@/lib/choose';
import { useErrors } from '@/lib/form';
import { proofName } from '@/lib/proofs';
import { useUploads } from '@/lib/uploads';
import { useQuestion } from '@/lib/use-question';

type Source = 'camera' | 'photos' | 'files';

export default function ProofFileQuestion() {
  const { account, saving, problem, answer } = useQuestion('proof-file');
  const uploads = useUploads();
  const screen = useRef<ScreenHandle>(null);
  const [picking, setPicking] = useState(false);
  const source = useRef<Source | null>(null);
  const upload = uploads.get('proof');
  const type = account?.school?.proof_type;
  const paper = proofName(type) ?? 'Paper';

  const errors = useErrors({
    file:
      upload.status === 'empty'
        ? 'Add a photo or a file.'
        : upload.status === 'failed'
          ? 'Your file was not sent. Try it again.'
          : null,
  });

  function close(from: Source | null) {
    source.current = from;
    setPicking(false);
  }

  async function pick() {
    const from = source.current;
    source.current = null;
    if (!from) return;
    const picked = await choose(from, `${paper} photo`);
    if (picked) uploads.send('proof', picked);
  }

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    // Their photo may still be on its way. Wait for it here instead of making them watch it.
    await answer(async () => ((await uploads.settled()) ? undefined : false));
  }

  return (
    <QuestionScreen
      ref={screen}
      title="Add a photo or file of it"
      lead={paper}
      problem={problem}
      busy={saving}
      busyLabel={upload.status === 'sending' ? 'Finishing your upload' : 'Saving'}
      onContinue={next}>
      {/* A failed upload already says so on its own card. */}
      <Field name="file" error={upload.status === 'failed' ? null : errors.error('file')}>
        {upload.status === 'empty' ? (
          <UploadTarget label="Take a photo or upload" wrong={!!errors.error('file')} onPress={() => setPicking(true)} />
        ) : (
          <UploadRow
            upload={upload}
            fallbackName="Your paper"
            onRetry={() => uploads.retry('proof')}
            onReplace={() => setPicking(true)}
          />
        )}
      </Field>
      {type === 'lease' && (
        <Note icon="hidden" color="#614300">
          Cover up rent and private terms
        </Note>
      )}
      <Note icon="bin" color="#245A3C">
        File deleted 30 days after approval. We keep only the type and date.
      </Note>
      <Sheet open={picking} title="Add your paper" onClose={() => close(null)} onClosed={pick}>
        <SheetOptions
          options={[
            { label: 'Take a photo', icon: 'camera', onPress: () => close('camera') },
            { label: 'Choose a photo', icon: 'photos', onPress: () => close('photos') },
            { label: 'Choose a file', icon: 'paper', onPress: () => close('files') },
          ]}
        />
      </Sheet>
    </QuestionScreen>
  );
}
