import { Checklist } from '@/components/sign-up/checklist';
import type { Account } from '@/lib/account';
import type { Step } from '@/lib/flow';
import { EXPERIENCE, labelsOf } from '@/lib/sub-options';
import { subFlow } from '@/lib/sub-questions';
import { stateName } from '@/lib/us-states';
import { and, weekWords, type Day } from '@/lib/week';

const STEPS: Record<Step, string> = {
  1: 'Your account',
  2: 'About you',
  3: 'Your week',
  4: 'Two references',
  5: 'ID and selfie',
};

/** Nobody checks an ID or calls a reference in a state where we are not open. */
const later = (account: Account): Step[] => (subFlow.isStepAsked(account, 4) ? [] : [4, 5]);

function summary(account: Account, step: Step): string {
  const { profile, sub, references } = account;
  const done = subFlow.isStepDone(account, step);
  if (later(account).includes(step)) return `When we open in ${stateName(sub?.state) ?? 'your area'}`;
  switch (step) {
    case 1:
      return done ? `${profile.full_name}, email confirmed` : 'Your name, mobile and ZIP code';
    case 2:
      return done ? labelsOf(EXPERIENCE, sub!.experience).join(', ') : 'Experience, ages, training';
    case 3:
      if (!done) return 'Days, distance and pay';
      return `${weekWords({ mornings: sub!.free_mornings as Day[], afternoons: sub!.free_afternoons as Day[] })} · $${sub!.hourly_rate} an hour`;
    case 4:
      return done ? (and(references.map((one) => one.name)) ?? '') : 'Two people who have seen you with kids';
    case 5:
      if (sub?.id_by_video) return 'By video call';
      return done ? 'Your ID and selfie' : 'About 2 minutes';
  }
}

export default function SubChecklist() {
  return (
    <Checklist
      side="sub"
      title="Join as a sub"
      steps={STEPS}
      summary={summary}
      later={later}
      declined="We could not approve you, so schools can't see you on Subloom."
      stops="We stop checking you"
    />
  );
}
