import { Redirect, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ProfileRow, RowGroup } from '@/components/profile/row';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Tints } from '@/constants/theme';
import { useMatches } from '@/lib/matches';
import { KID_COUNTS, TEACHING_STYLES } from '@/lib/school-options';
import { useSession } from '@/lib/session';
import { inLine, labelsOf } from '@/lib/sub-options';
import { useSignOut } from '@/lib/use-sign-out';
import { daysWords } from '@/lib/week';

/** A school's own settings: what subs read about it, who is signed in, and the ways out. */
export default function Settings() {
  const { session, account } = useSession();
  const { opening } = useMatches();
  const { leaving, leave } = useSignOut();
  if (account && !account.school) return <Redirect href="/home" />;
  const school = account?.school;
  const kids = KID_COUNTS.find(({ value }) => value === school?.kid_count)?.label;
  const ages = school?.age_min === school?.age_max ? `age ${school?.age_min}` : `ages ${school?.age_min} to ${school?.age_max}`;
  const address = [[school?.street, school?.street2].filter(Boolean).join(', '), [school?.city, [school?.state, school?.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean);

  return (
    <Screen gap={14} header={<PlainHeader title="Settings" back="/home" />}>
      <RowGroup>
        <ProfileRow
          first
          name="details"
          icon="blocks"
          tint={4}
          label="Kids and teaching"
          note={[kids && `${kids} kids, ${ages}`, inLine(labelsOf(TEACHING_STYLES, school?.teaching_styles ?? []))].filter(Boolean).join('. ')}
          hint="Opens it so you can change it"
          onPress={() => router.push('/settings/school')}
        />
        <ProfileRow name="teachers" icon="person" tint={2} label="My teachers" note="Rooms, hours and day plans" hint="Opens it so you can change it" onPress={() => router.push('/day/teachers')} />
        <ProfileRow
          name="listing"
          icon="pin"
          tint={0}
          label="Let subs find us"
          note={opening?.is_on ? `On, for ${daysWords(opening.days)}` : 'Off'}
          hint="Opens it so you can change it"
          onPress={() => router.push('/bench/listing')}
        />
      </RowGroup>
      <Card style={styles.facts}>
        <Fact icon="school" tint={2} label={school?.name ?? 'Your school'} note={`${address.join('\n')}\nOur team checked these, so they can't be changed here.`} />
        <View style={styles.line} />
        <Fact icon="person" tint={3} label={account?.profile.full_name ?? 'Your account'} note={session?.user.email ?? ''} />
      </Card>
      <View style={styles.out}>
        <Button kind="secondary" label="Sign out" busyLabel="Signing out" busy={leaving} onPress={leave} />
        <Text type="note" style={styles.center}>
          You need a code from your email to sign in again.
        </Text>
      </View>
      <Button kind="secondary" danger label="Delete account" hint="Tells you what goes first" disabled={leaving} onPress={() => router.push('/settings/delete')} />
    </Screen>
  );
}

/** Something to read. It looks different from a row that opens. */
function Fact({ icon, tint, label, note }: { icon: IconName; tint: number; label: string; note: string }) {
  const { bg, ink } = Tints[tint];
  return (
    <View style={styles.fact} accessible>
      <View style={[styles.badge, { backgroundColor: bg }]}>
        <Icon name={icon} size={23} color={ink} />
      </View>
      <View style={styles.fill}>
        <Text type="strong">{label}</Text>
        <Text type="body" color="muted">
          {note}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, gap: 1 },
  center: { textAlign: 'center' },
  facts: { gap: 12 },
  fact: { flexDirection: 'row', gap: 13 },
  badge: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  line: { height: 1, backgroundColor: Colors.lineSoft },
  out: { gap: 8, paddingTop: 10 },
});
