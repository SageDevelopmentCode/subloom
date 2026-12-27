import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { WaitlistScene } from '@/components/art/waitlist-scene';
import { TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Callout } from '@/components/ui/notice';
import { QuestionScreen } from '@/components/ui/question';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { markSent } from '@/lib/just-sent';
import { land } from '@/lib/land';
import { firstUnfinished, type QuestionRoute } from '@/lib/questions';
import { moveSchool, saveSchool } from '@/lib/school-api';
import { useUploads } from '@/lib/uploads';
import { OPEN_STATE, stateName } from '@/lib/us-states';
import { useLargeText } from '@/lib/use-large-text';
import { useStep } from '@/lib/use-step';

const CHECKS: { label: string; icon: IconName }[] = [
  { label: 'Background check', icon: 'shield' },
  { label: 'State Do Not Hire list', icon: 'search' },
  { label: 'Interview and visit', icon: 'chat' },
  { label: 'Payroll forms', icon: 'card' },
];
const FINGERPRINTS = { label: 'State fingerprints first', icon: 'finger' } as const;

const ACCREDITED_NOTES: Record<string, string> = {
  yes: 'Fingerprints need state approval first.',
  no: 'No state fingerprints without accreditation.',
  unsure: 'We will treat you as not accredited for now.',
};

/** The last screen. In Texas it says what hiring takes, elsewhere it offers the waitlist. Both send. */
export default function SendQuestion() {
  const { account, saving, problem, save } = useStep();
  const uploads = useUploads();
  const largeText = useLargeText();
  const [missing, setMissing] = useState<QuestionRoute | null>(null);
  const school = account?.school;
  const open = school?.state === OPEN_STATE;

  async function send() {
    const unfinished = account && firstUnfinished(account);
    const gap = unfinished && unfinished.id !== 'send' ? unfinished.route : null;
    setMissing(gap);
    if (gap) return haptics.error();

    const sent = await save(async (current) => {
      if (!(await uploads.settled())) return false;
      await saveSchool(current, {
        // Only Texas asks about these, and they may have moved the address since.
        accreditation: open ? current.school!.accreditation : null,
        hiring_terms_accepted_at: open ? new Date().toISOString() : null,
      });
      await moveSchool(current.school!, 'in_review');
    });
    if (!sent) return;
    markSent();
    land(['/school/review']);
  }

  const shared = {
    problem: missing ? 'One question still needs an answer.' : problem,
    busy: saving,
    busyLabel: 'Sending',
    onContinue: send,
  };
  const fix = missing && <TextLink label="Go to it" onPress={() => router.push(missing)} />;

  if (!open) {
    const state = stateName(school?.state) ?? 'your state';
    return (
      <QuestionScreen
        {...shared}
        title={`We are not in ${state} yet`}
        lead={`Join the waitlist. We keep your answers, so you are ready when we open there.`}
        label="Join the waitlist"
        extra={fix}>
        <View style={styles.scene}>
          <WaitlistScene width={300} height={137} />
        </View>
      </QuestionScreen>
    );
  }

  const accreditation = school?.accreditation;
  const checks = accreditation === 'yes' ? [FINGERPRINTS, ...CHECKS] : CHECKS;
  return (
    <QuestionScreen
      {...shared}
      title="Before a sub works with kids"
      lead="Your school does these first."
      gap={16}
      label="Send for review"
      extra={
        <>
          {fix}
          <Text type="small" style={styles.center}>
            By sending you agree to this.
          </Text>
        </>
      }>
      <View style={styles.checks}>
        {checks.map(({ label, icon }) => (
          <Card key={label} style={[styles.check, largeText && styles.full, icon === 'finger' && styles.wide]}>
            <Icon name={icon} color={Colors.leaf} />
            <Text type="tile" style={styles.fill}>
              {label}
            </Text>
          </Card>
        ))}
      </View>
      {accreditation && <Text type="note">{ACCREDITED_NOTES[accreditation]}</Text>}
      <Callout icon="shield">Your school runs and pays for its own background checks.</Callout>
    </QuestionScreen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  scene: { alignItems: 'center', paddingTop: 12 },
  checks: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  check: {
    flexGrow: 1,
    flexBasis: '44%',
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 13,
    borderRadius: Radius.tile,
    boxShadow: 'none',
  },
  full: { flexBasis: '100%' },
  wide: { flexBasis: '100%', minHeight: 56, borderColor: Colors.sunSoftEdge, backgroundColor: Colors.sunSoft },
});
