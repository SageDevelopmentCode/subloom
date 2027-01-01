import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { PhotoTaker } from '@/components/photo-taker';
import { WORDS } from '@/components/sign-up/camera';
import { SlimCallout } from '@/components/ui/notice';
import { stepsLeft, type PhotoKind } from '@/lib/back-in';
import { sendPhotoAhead } from '@/lib/back-in-api';
import { backIn, keepPhoto } from '@/lib/back-in-store';
import { explain } from '@/lib/errors';
import { report } from '@/lib/report';
import type { Picked } from '@/lib/upload';

/** Takes one of the two photos. It is kept on the phone first, and sends while they go on. */
export function PhotoStep({ kind }: { kind: PhotoKind }) {
  const { again } = useLocalSearchParams<{ again?: string }>();
  const [problem, setProblem] = useState<string | null>(null);

  async function use(photo: Picked) {
    try {
      await keepPhoto(kind, photo);
    } catch (error) {
      report(error, 'keeping a photo to get back in');
      return setProblem(explain(error));
    }
    sendPhotoAhead(kind);
    if (again && router.canGoBack()) router.back();
    else router.push(stepsLeft(backIn())[0]);
  }

  return (
    <PhotoTaker
      part={kind === 'selfie' ? 'selfie' : 'front'}
      words={kind === 'selfie' ? WORDS.selfie : { ...WORDS.front, title: 'Photo of your ID', hint: 'Fit the side with your photo inside the frame' }}
      onUse={use}
      problem={problem}
      tick
      note={
        <SlimCallout icon="shield" end="Deleted in 7 days" spoken="Only our team sees it. It is deleted within 7 days of our answer.">
          Only our team sees it
        </SlimCallout>
      }
      offNote="The camera is off for Subloom. Turn it on to go on."
    />
  );
}
