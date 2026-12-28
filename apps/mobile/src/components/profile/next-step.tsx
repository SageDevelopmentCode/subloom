import { router, type Href } from 'expo-router';
import { StyleSheet } from 'react-native';

import { Button } from '@/components/ui/button';
import { WORTH, type NextStep, type Part } from '@/lib/profile';

type Action = { label: string; route: Href };

/** What to do to finish each part. The same words wherever it is offered. */
export const PART_ACTIONS: Record<Exclude<Part, 'basics'>, Action> = {
  experience: { label: 'Add a past job', route: '/profile/experience/add' },
  credentials: { label: 'Add a credential', route: '/profile/credentials/add' },
  strengths: { label: 'Share your strengths', route: '/profile/strengths' },
};

export const SCHOOL_VIEW: Action = { label: 'See what schools see', route: '/profile/view' };

function actionFor(step: NextStep): Action {
  if (step.kind === 'part') return PART_ACTIONS[step.part];
  if (step.kind === 'done') return SCHOOL_VIEW;
  return { label: `Fix your ${step.name}`, route: '/profile/credentials' };
}

/** The one thing to do now, over the bottom of the garden, and what it adds to their score. */
export function NextStepButton({ step }: { step: NextStep }) {
  const { label, route } = actionFor(step);
  const worth = step.kind === 'part' ? WORTH[step.part] : null;
  return (
    <Button
      label={label}
      badge={worth ? { label: `+${worth}`, spoken: `Adds ${worth} to your score` } : undefined}
      onPress={() => router.push(route)}
      style={[styles.button, worth !== null && styles.withBadge]}
    />
  );
}

const styles = StyleSheet.create({
  // Half its usual height, so it is a pill until large text makes it taller.
  button: { minHeight: 64, paddingHorizontal: 22, borderRadius: 32 },
  withBadge: { paddingRight: 11 },
});
