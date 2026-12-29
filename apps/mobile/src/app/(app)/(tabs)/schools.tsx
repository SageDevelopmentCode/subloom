import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { NearScene } from '@/components/art/near-scene';
import { Sprout } from '@/components/art/step-marks';
import { SchoolResult } from '@/components/schools/school-result';
import { SchoolSheet } from '@/components/schools/school-sheet';
import { EmptyResult } from '@/components/sub-result';
import { Button, TextLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Callout, Note, Problem } from '@/components/ui/notice';
import { Hero, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Gutter, Radius } from '@/constants/theme';
import type { Sub } from '@/lib/account';
import { explainBriefly } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { dayNames, timeLeft, type Match } from '@/lib/match';
import { useMatches } from '@/lib/matches';
import { report } from '@/lib/report';
import { askState, isWaiting, milesWords, REQUESTS_MAX, withAsked } from '@/lib/schools';
import { useSession } from '@/lib/session';
import { useNow } from '@/lib/use-now';
import { useSchools } from '@/lib/use-schools';
import type { Week } from '@/lib/week';

/** More than this is a long way to scroll, and slower to open. */
const PAGE = 20;
const FARTHEST = 20;
/** How long the petals over a card take. */
const PETALS = 1600;

/** Schools near a sub that are looking for one. */
export default function SchoolsScreen() {
  const { account } = useSession();
  if (!account) return null;
  if (!account.sub) return <Redirect href="/home" />;
  return <SchoolsNearMe sub={account.sub} />;
}

function SchoolsNearMe({ sub }: { sub: Sub }) {
  const { matches, requests, refresh } = useMatches();
  const { schools: found, problem, look } = useSchools();
  const now = useNow();
  const [pulling, setPulling] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  useEffect(() => {
    if (!fresh) return;
    const timer = setTimeout(() => setFresh(null), PETALS);
    return () => clearTimeout(timer);
  }, [fresh]);

  const week = { mornings: sub.free_mornings, afternoons: sub.free_afternoons } as Week;
  const schools = found && withAsked(found, requests, now);
  const invites = matches?.filter(({ status }) => status === 'invited') ?? [];
  const waiting = requests.filter((one) => isWaiting(one, now)).length;
  const open = schools?.find(({ id }) => id === openId) ?? null;
  const stateOf = (school: NonNullable<typeof schools>[number]) => askState(school, requests, week, now);

  async function pull() {
    setPulling(true);
    try {
      await Promise.all([look(), refresh()]);
    } catch (error) {
      report(error, 'looking for schools again');
    } finally {
      setPulling(false);
    }
  }

  return (
    <View style={styles.fill}>
      <Screen
        gap={13}
        hero={
          <Hero scene={NearScene} ratio={402 / 150} height={34}>
            <View style={styles.top}>
              <Pressable
                onPressIn={haptics.select}
                onPress={() => router.push('/profile/miles')}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={`Within ${milesWords(sub.miles ?? 0)}`}
                accessibilityHint="Changes how far you want to go"
                style={({ pressed }) => [styles.within, pressed && { opacity: 0.6 }]}>
                <Icon name="pin" size={16} color={Colors.leaf} />
                <Text type="note" style={styles.withinWords}>{`Within ${milesWords(sub.miles ?? 0)}`}</Text>
                <Icon name="down" size={14} color={Colors.leaf} />
              </Pressable>
              <Text type="title" style={styles.title}>
                Schools near me
              </Text>
            </View>
          </Hero>
        }
        refreshControl={<RefreshControl refreshing={pulling} tintColor={Colors.leaf} colors={[Colors.leaf]} onRefresh={pull} />}>
        {invites.map((match) => (
          <InviteCard key={match.id} match={match} now={now} />
        ))}
        {sub.paused_at && <Callout icon="pause">Your profile is paused. You can look around, and ask when you are back.</Callout>}
        {!!problem && (
          <>
            <Problem>{explainBriefly(problem)}</Problem>
            <Button kind="secondary" label="Try again" busyLabel="Looking" busy={pulling} onPress={pull} />
          </>
        )}

        {!schools && !problem && (
          <View style={styles.loading} accessible accessibilityLabel="Looking for schools">
            <EmptyResult opacity={1} />
            <EmptyResult opacity={0.7} />
            <EmptyResult opacity={0.4} />
          </View>
        )}
        {schools && schools.length > 0 && (
          <>
            <View style={styles.heading}>
              <Text type="strong" accessibilityRole="header" style={styles.headingWords}>
                Looking for subs
              </Text>
              {waiting > 0 && <Text type="note">{`${waiting} of ${REQUESTS_MAX} asked`}</Text>}
            </View>
            {schools.slice(0, shown).map((school) => (
              <SchoolResult key={school.id} school={school} week={week} state={stateOf(school)} now={now} fresh={fresh === school.id} onPress={() => setOpenId(school.id)} />
            ))}
            {schools.length > shown && <TextLink label="Show more schools" onPress={() => setShown(shown + PAGE)} />}
            <Note icon="shield">Our team checked every school here. Green is a day they need when you are free.</Note>
          </>
        )}
        {schools?.length === 0 && !problem && <NobodyLooking miles={sub.miles ?? 0} />}
      </Screen>
      <SchoolSheet
        school={open}
        state={open && stateOf(open)}
        week={week}
        rate={sub.hourly_rate ?? 0}
        paused={!!sub.paused_at}
        waiting={waiting}
        now={now}
        onClose={() => setOpenId(null)}
        onAsked={setFresh}
      />
    </View>
  );
}

/** A school that wants this sub goes before every school that might. */
function InviteCard({ match, now }: { match: Match; now: number }) {
  const { name = '', miles = null } = match.school ?? {};
  const line = [miles !== null && milesWords(miles), match.days.length > 0 && dayNames(match.days)].filter(Boolean).join(' · ');
  const words = line.charAt(0).toUpperCase() + line.slice(1);
  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={() => router.push({ pathname: '/chat/[id]', params: { id: match.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${name} wants you. ${words}. ${timeLeft(match, now)}`}
      accessibilityHint="Opens the invite"
      style={({ pressed }) => [styles.invite, pressed ? styles.down : { boxShadow: `0 4px 0 ${Colors.sunEdge}` }]}>
      <View style={styles.fill}>
        <Text type="big">{`${name} wants you`}</Text>
        <Text type="bodyBold" style={{ color: Colors.waitInk }}>
          {words}
        </Text>
        <Text type="body" style={{ color: Colors.waitInk }}>
          {timeLeft(match, now)}
        </Text>
      </View>
      <View style={styles.see}>
        <Icon name="forward" size={22} strokeWidth={3} color={Colors.white} />
      </View>
    </Pressable>
  );
}

/** Never a dead end. Schools find subs too, so there is always something that helps. */
function NobodyLooking({ miles }: { miles: number }) {
  const farther = miles < FARTHEST;
  return (
    <View style={styles.empty}>
      <Sprout width={88} height={88} />
      <Text type="title" style={styles.center}>
        No school is looking yet
      </Text>
      <Text type="lead" color="muted" style={styles.center}>
        {`We are new near you, and schools join every week. They can also find you, so ${farther ? 'going a little farther helps' : 'a full profile helps'}.`}
      </Text>
      {farther ? (
        <Button label="Look farther" style={styles.wide} onPress={() => router.push('/profile/miles')} />
      ) : (
        <Button label="Make my profile stand out" style={styles.wide} onPress={() => router.navigate('/home')} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  top: { gap: 2, paddingTop: 10, paddingHorizontal: Gutter },
  within: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5 },
  withinWords: { color: Colors.ink },
  // Beside the schoolhouse, not over it.
  title: { fontSize: 32, lineHeight: 40, paddingRight: 90 },
  loading: { gap: 13 },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, paddingTop: 4 },
  headingWords: { fontSize: 19, lineHeight: 25 },
  invite: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 6,
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderWidth: 1.5,
    borderColor: Colors.sunEdge,
    borderRadius: Radius.card,
    backgroundColor: Colors.sun,
  },
  down: { transform: [{ translateY: 3 }] },
  see: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 23, backgroundColor: Colors.leaf },
  empty: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingTop: 12, paddingBottom: 24 },
  wide: { alignSelf: 'stretch', marginTop: 10 },
});
