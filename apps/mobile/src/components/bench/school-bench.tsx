import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { AccountSheet } from '@/components/account-sheet';
import { BenchScene } from '@/components/art/bench-scene';
import { BenchGrid, EmptyBed } from '@/components/bench/bench-grid';
import { HirePath } from '@/components/match/hire-path';
import { NewsCard } from '@/components/profile/news-card';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Problem } from '@/components/ui/notice';
import { Hero, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Gutter } from '@/constants/theme';
import type { Account } from '@/lib/account';
import { biggestGap, greeting } from '@/lib/bench';
import { explainBriefly } from '@/lib/errors';
import { useFinding } from '@/lib/finding';
import { haptics } from '@/lib/haptics';
import { otherName, profileOf, whereItStands, type Match } from '@/lib/match';
import { useMatches } from '@/lib/matches';
import { report } from '@/lib/report';
import { firstName } from '@/lib/sub-options';
import { useMatchNews } from '@/lib/use-match-news';
import { useNow } from '@/lib/use-now';
import { useWatch } from '@/lib/use-watch';
import type { Day } from '@/lib/week';

/** A school's own page: who is on the bench, the day that needs someone most, and one way to fix it. */
export function SchoolBench({ account }: { account: Account }) {
  const look = useWatch('/home');
  const { matches, loadError, refresh } = useMatches();
  const { filters, setFilters } = useFinding();
  const { news, moving } = useMatchNews(account.profile.id);
  const [asking, setAsking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow();
  const name = firstName(account.profile.full_name);

  const bench = (matches ?? []).filter(({ status }) => status === 'bench').flatMap((match) => profileOf(match) ?? []);
  const waiting = (matches ?? []).filter(({ status }) => status === 'invited').length;
  // Everyone on the way to the bench who isn't in the news above, with the one next thing.
  const talking = (matches ?? []).filter(({ id, status }) => status === 'talking' && !news.some(({ href }) => href === `/chat/${id}`));
  const started = waiting > 0 || (matches ?? []).some(({ status }) => status === 'talking');
  const gap = biggestGap(bench);

  function find(day?: Day) {
    if (day) setFilters({ ...filters, days: [day] });
    router.navigate('/find');
  }

  async function pull() {
    setRefreshing(true);
    try {
      await Promise.all([look(), refresh()]);
    } catch (error) {
      report(error, 'looking for news on the bench');
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <>
      <Screen
        gap={16}
        hero={
          <Hero scene={BenchScene} ratio={362 / 212} height={180}>
            <View style={styles.top}>
              <View style={styles.fill}>
                <Text type="note" style={styles.hello}>
                  {greeting(name, new Date().getHours())}
                </Text>
                <Text type="title" style={styles.title}>
                  My bench
                </Text>
              </View>
              <Pressable
                onPressIn={haptics.press}
                onPress={() => setAsking(true)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="My account"
                style={({ pressed }) => [styles.account, pressed && { transform: [{ translateY: 2 }] }]}>
                <Icon name="school" color={Colors.leaf} />
              </Pressable>
            </View>
          </Hero>
        }
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={Colors.leaf} colors={[Colors.leaf]} onRefresh={pull} />}>
        {news.length > 0 && <NewsCard news={news} moving={moving} />}
        {!!loadError && <Problem>{`We could not load your bench. ${explainBriefly(loadError)}`}</Problem>}

        {bench.length === 0 ? (
          <>
            <EmptyBed />
            <View style={styles.words}>
              <Text type="title" style={styles.center}>
                Ready to grow your bench?
              </Text>
              <Text type="lead" color="muted" style={styles.center}>
                Find someone you trust now, so a sick day is one tap. Each day they are free shows up here as a flower.
              </Text>
            </View>
            <Button label={started ? 'Find another sub' : 'Find your first sub'} onPress={() => find()} />
          </>
        ) : (
          <>
            <BenchGrid bench={bench} onOpen={(sub) => router.push({ pathname: '/find/sub/[id]', params: { id: sub.id } })} />
            {gap ? (
              <>
                <Text type="lead" style={styles.center}>
                  {gap.line}
                </Text>
                <Button label={gap.label} onPress={() => find(gap.day)} />
              </>
            ) : (
              <>
                <Text type="lead" style={styles.center}>
                  At least two people are free every day.
                </Text>
                <Button kind="secondary" label="Find more subs" onPress={() => find()} />
              </>
            )}
          </>
        )}

        {talking.map((match) => (
          <TextLink
            key={match.id}
            icon="chat"
            label={nextWords(match, now)}
            onPress={() => router.push({ pathname: '/chat/[id]', params: { id: match.id } })}
          />
        ))}
        {waiting > 0 && (
          <TextLink
            icon="chat"
            label={waiting === 1 ? '1 invite is waiting for an answer' : `${waiting} invites are waiting for an answer`}
            onPress={() => router.navigate('/chat')}
          />
        )}

        {bench.length === 0 && !started && (
          <Card style={styles.how}>
            <Text type="strong" style={styles.center}>
              How it works
            </Text>
            <HirePath done={0} label="Invite, interview, check, visit" />
            <Text type="body" color="muted" style={styles.center}>
              You choose who joins, and you can stop at any step.
            </Text>
          </Card>
        )}
      </Screen>
      <AccountSheet open={asking} title={account.school?.name ?? 'My school'} onClose={() => setAsking(false)}>
        {`Signed in as ${account.profile.full_name ?? 'the school'}.`}
      </AccountSheet>
    </>
  );
}

/** The one next thing, with whose it is. */
function nextWords(match: Match, now: number): string {
  const name = firstName(otherName(match));
  const words = whereItStands(match, now);
  return words.includes(name) ? words : `${name}: ${words}`;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 8, paddingHorizontal: Gutter },
  hello: { color: Colors.ink },
  title: { fontSize: 32, lineHeight: 40 },
  account: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.skyEdge,
    borderRadius: 23,
    backgroundColor: Colors.white,
    boxShadow: `0 2px 0 ${Colors.skyEdge}`,
  },
  words: { gap: 6, paddingTop: 2 },
  center: { textAlign: 'center' },
  how: { gap: 12, marginTop: 4 },
});
