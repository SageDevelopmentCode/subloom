import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { PhotoTaker, type Part } from '@/components/photo-taker';
import { ProgressDots } from '@/components/ui/progress-dots';
import { signUpOf, type Side } from '@/lib/account';
import { useSession } from '@/lib/session';
import type { Picked } from '@/lib/upload';
import { useUploads } from '@/lib/uploads';

const KINDS = { front: 'id_front', back: 'id_back', selfie: 'selfie' } as const;

export const WORDS = {
  front: { title: 'Scan your ID', hint: 'Fit the front inside the frame', take: 'Take the photo' },
  back: { title: 'Now the back', hint: 'Turn it over and fit it inside the frame', take: 'Take the photo' },
  selfie: { title: 'Now a selfie', hint: 'Good light. No hat or sunglasses.', take: 'Take selfie' },
};

/** A passport has one page to scan, not a front and a back. */
const PASSPORT_WORDS: (typeof WORDS)['front'] = {
  ...WORDS.front,
  title: 'Scan your passport',
  hint: 'Fit the photo page inside the frame',
};

/** Takes the ID photos and the selfie one after another. Each one sends while the next is taken. */
export function CameraScreen({ side }: { side: Side }) {
  const params = useLocalSearchParams<{ part?: Part; again?: string }>();
  const { account } = useSession();
  const uploads = useUploads();
  const [part, setPart] = useState<Part>(params.part ?? 'front');

  const passport = signUpOf(account)?.id_has_back === false;
  const words = passport && part === 'front' ? PASSPORT_WORDS : WORDS[part];
  const parts: Part[] = passport ? ['front', 'selfie'] : ['front', 'back', 'selfie'];

  function use(photo: Picked) {
    uploads.send(KINDS[part], photo);
    const following = parts[parts.indexOf(part) + 1];
    const selfieDone = following === 'selfie' && ['done', 'sending'].includes(uploads.get('selfie').status);
    if (following && !selfieDone) return setPart(following);
    // Taking one again started from the photos. The first time round they come next.
    if (params.again) router.back();
    else router.replace(`/${side}/person/photos`);
  }

  return (
    <PhotoTaker part={part} words={words} onUse={use} offNote="The camera is off for Subloom. Turn it on, or go back and ask for a video call.">
      <ProgressDots
        stops={parts.map((name) => ({
          label: { front: passport ? 'Photo page' : 'Front', back: 'Back', selfie: 'Selfie' }[name],
          icon: ({ front: 'id', back: 'card', selfie: 'smile' } as const)[name],
          state: name === part ? 'now' : parts.indexOf(name) < parts.indexOf(part) ? 'done' : 'later',
        }))}
      />
    </PhotoTaker>
  );
}
