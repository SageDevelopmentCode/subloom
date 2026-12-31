import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ProfileRow, RowGroup } from '@/components/profile/row';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Tints } from '@/constants/theme';
import type { Sub } from '@/lib/account';
import { useMatches } from '@/lib/matches';
import { KID_COUNTS, TEACHING_STYLES } from '@/lib/school-options';
import { useSession } from '@/lib/session';
import { inLine, labelsOf } from '@/lib/sub-options';
import { useIsHeld } from '@/lib/use-held';
import { useSignOut } from '@/lib/use-sign-out';
import { daysWords, weekWords, type Week } from '@/lib/week';

/** Their own settings: what others read about them, who is signed in, and the ways out. */
export default function Settings() {
  const { account } = useSession();
  return account?.sub ? <SubSettings sub={account.sub} /> : <SchoolSettings />;
}

function SchoolSettings() {
  const { session, account } = useSession();
  const { opening } = useMatches();
  // Nothing here can be changed while our team has them paused.
  const held = useIsHeld();
  const school = account?.school;
  const kids = KID_COUNTS.find(({ value }) => value === school?.kid_count)?.label;
  const ages = school?.age_min === school?.age_max ? `age ${school?.age_min}` : `ages ${school?.age_min} to ${school?.age_max}`;
  const address = [[school?.street, school?.street2].filter(Boolean).join(', '), [school?.city, [school?.state, school?.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean);

  return (
    <Screen gap={14} header={<PlainHeader title="Settings" back="/home" />}>
      {!held && <RowGroup>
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
      </RowGroup>}
      <Card style={styles.facts}>
        <Fact icon="school" tint={2} label={school?.name ?? 'Your school'} note={`${address.join('\n')}\nOur team checked these, so they can't be changed here.`} />
        <View style={styles.line} />
        <Fact icon="person" tint={3} label={account?.profile.full_name ?? 'Your account'} note={session?.user.email ?? ''} />
      </Card>
      <WaysOut />
    </Screen>
  );
}

/** What a sub changes most, without looking through their profile for it. */
function SubSettings({ sub }: { sub: Sub }) {
  const { session, account } = useSession();
  const held = useIsHeld();
  const cards = account?.credentials.length ?? 0;
  const week = weekWords({ mornings: sub.free_mornings, afternoons: sub.free_afternoons } as Week);
  return (
    <Screen gap={14} header={<PlainHeader title="Settings" back="/home" />}>
      {!held && <RowGroup>
        <ProfileRow first name="free" icon="calendar" tint={4} label="My week" note={week ?? 'Pick when you are free'} hint="Opens it so you can change it" onPress={() => router.push('/profile/free')} />
        <ProfileRow name="alerts" icon="bell" tint={0} label="Alerts" note={sub.early_alerts ? 'Quiet until 5:30 a.m.' : 'Quiet until 7 a.m.'} hint="Opens it so you can change it" onPress={() => router.push('/profile/alerts')} />
        <ProfileRow name="credentials" icon="award" tint={2} label="Credentials" note={cards === 0 ? 'None added yet' : `${cards} added`} hint="Opens them so you can change them" onPress={() => router.push('/profile/credentials')} />
      </RowGroup>}
      <Card style={styles.facts}>
        <Fact icon="person" tint={3} label={account?.profile.full_name ?? 'Your account'} note={session?.user.email ?? ''} />
        <View style={styles.line} />
        <Fact icon="id" tint={1} label="ID checked" note="Our team checked it, so it can't be changed here." />
      </Card>
      <WaysOut />
    </Screen>
  );
}

function WaysOut() {
  const { leaving, leave } = useSignOut();
  const { reports } = useMatches();
  const open = reports.filter(({ told_at }) => !told_at).length;
  return (
    <>
      {reports.length > 0 && (
        <RowGroup>
          <ProfileRow first name="reports" icon="shield" tint={2} label="My reports" note={open > 0 ? `We are looking into ${open === 1 ? 'one' : open}` : 'We looked into them'} onPress={() => router.push('/reported')} />
        </RowGroup>
      )}
      <View style={styles.out}>
        <Button kind="secondary" label="Sign out" busyLabel="Signing out" busy={leaving} onPress={leave} />
        <Text type="note" style={styles.center}>
          You need a code from your email to sign in again.
        </Text>
      </View>
      <Button kind="secondary" danger label="Delete account" hint="Tells you what goes first" disabled={leaving} onPress={() => router.push('/settings/delete')} />
    </>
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
