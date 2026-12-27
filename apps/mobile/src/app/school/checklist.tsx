import { Checklist } from '@/components/sign-up/checklist';
import type { Account } from '@/lib/account';
import type { Step } from '@/lib/flow';
import { proofName } from '@/lib/proofs';
import { isStepDone } from '@/lib/questions';
import { stateName } from '@/lib/us-states';

const STEPS: Record<Step, string> = {
  1: 'Your account',
  2: 'About the school',
  3: 'Proof the school is real',
  4: 'Who runs it',
  5: 'Hiring steps',
};

const ACCREDITED: Record<string, string> = { yes: 'accredited', no: 'not accredited', unsure: 'not sure if accredited' };

function summary(account: Account, step: Step): string {
  const { profile, school } = account;
  const done = isStepDone(account, step);
  switch (step) {
    case 1:
      return done ? `${profile.full_name}, email confirmed` : 'Your name and mobile';
    case 2:
      if (!done) return 'Name, address and ages';
      return school!.age_min === school!.age_max
        ? `${school!.name}, age ${school!.age_min}`
        : `${school!.name}, ages ${school!.age_min} to ${school!.age_max}`;
    case 3:
      if (!done) return 'One paper, or a video call';
      return school!.proof_by_video ? 'By video call' : (proofName(school!.proof_type) ?? '');
    case 4:
      if (!done) return 'Your ID and a selfie';
      return school!.id_by_video ? 'By video call' : 'Your ID and selfie';
    case 5:
      if (!done) return school?.state && school.state !== 'TX' ? `Waitlist for ${stateName(school.state)}` : 'What your state asks for';
      return school!.state === 'TX' ? `Texas · ${ACCREDITED[school!.accreditation!]}` : (stateName(school!.state) ?? '');
  }
}

export default function SchoolChecklist() {
  return (
    <Checklist
      side="school"
      title="Set up your school"
      steps={STEPS}
      summary={summary}
      declined="We could not confirm your school, so it is not on Subloom."
      stops="We stop checking your school"
    />
  );
}
