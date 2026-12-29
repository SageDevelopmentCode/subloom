import { StyleSheet, View } from 'react-native';

import { WaitingScreen } from '@/components/sign-up/waiting';
import { Badge, Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Callout, Note } from '@/components/ui/notice';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { useInviters } from '@/lib/inviters';
import { useSession } from '@/lib/session';
import { stateName } from '@/lib/us-states';
import { and } from '@/lib/week';

export default function SubReview() {
  const { account } = useSession();
  const { inviters } = useInviters();
  const sub = account?.sub;

  if (sub?.status === 'waitlist') {
    return (
      <WaitingScreen
        side="sub"
        title="You are on the waitlist"
        lead={`We are not in ${stateName(sub.state) ?? 'your area'} yet. Your answers are saved.`}
        checking={{ label: 'Your state', icon: 'leaf' }}
      />
    );
  }

  const heard = account?.references.filter((one) => one.heard_at).length ?? 0;
  return (
    <WaitingScreen
      side="sub"
      title="We are checking you"
      lead="Usually 1 day. We will email you the answer."
      checking={{ label: 'Checks', icon: 'shield' }}>
      {!!inviters?.length && <Callout icon="school">{`${and(inviters.map(({ school }) => school))} ${inviters.length === 1 ? 'is' : 'are'} waiting for you. You can say yes as soon as you are checked.`}</Callout>}
      <Card style={styles.list}>
        <Check icon="id" label={sub?.id_by_video ? 'ID, on a video call' : 'ID and selfie'} />
        <Check icon="search" label="Offender list" />
        <Check icon="chat" label="References" heard={heard} />
      </Card>
      {sub?.id_by_video && <Note icon="video">We will call you on your mobile, so keep it close</Note>}
      {heard < 2 && <Note icon="chat">Let your references know to expect us. It goes faster.</Note>}
    </WaitingScreen>
  );
}

/** One thing the team looks at. We only say it is done when we know that, which is for references. */
function Check({ icon, label, heard }: { icon: IconName; label: string; heard?: number }) {
  return (
    <View style={styles.check} accessible>
      <Icon name={icon} size={24} color={Colors.leaf} />
      <Text type="bodyBold" style={styles.fill}>
        {label}
      </Text>
      <Badge label={heard ? `${heard} of 2 in` : 'Checking'} tone={heard === 2 ? 'done' : 'wait'} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { gap: 0, paddingVertical: 4 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50 },
});
