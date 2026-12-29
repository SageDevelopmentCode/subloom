import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { BenchGarden } from '@/components/art/bench-garden';
import { BenchGrid, type BenchRow } from '@/components/bench/bench-grid';
import { OnTheirWay } from '@/components/bench/on-their-way';
import { RenewCards } from '@/components/bench/renew-cards';
import { BenchTiles } from '@/components/bench/tiles';
import { HirePath } from '@/components/match/hire-path';
import { NewsCard } from '@/components/profile/news-card';
import { ProfileRow, RowGroup } from '@/components/profile/row';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Problem } from '@/components/ui/notice';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Gutter } from '@/constants/theme';
import type { Account } from '@/lib/account';
import { benchWords, findButton, greeting, isReady, onBench, onTheirWay, renewals, standing } from '@/lib/bench';
import { explainBriefly } from '@/lib/errors';
import { useFinding } from '@/lib/finding';
import { haptics } from '@/lib/haptics';
import { profileOf } from '@/lib/match';
import { useMatches } from '@/lib/matches';
import { dayOf } from '@/lib/month';
import { report } from '@/lib/report';
import { isWaiting } from '@/lib/schools';
import { firstName } from '@/lib/sub-options';
import { useMatchNews } from '@/lib/use-match-news';
import { useNow } from '@/lib/use-now';
import { useWatch } from '@/lib/use-watch';
import { daysWords, type Day } from '@/lib/week';

/** A school's own page: how full the bench is, who is on the way to it, and which days need someone. */
export function SchoolBench({ account }: { account: Account }) {
  const look = useWatch('/home');
  const { matches, invites, requests, opening, loadError, refresh } = useMatches();
  const { filters, setFilters } = useFinding();
  const { news, moving } = useMatchNews(account.profile.id);
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow();
  const name = firstName(account.profile.full_name);

  const today = dayOf(new Date(now));

  const bench = onBench(matches ?? []).flatMap((match): BenchRow[] => {
    const sub = profileOf(match);
    return sub ? [{ id: match.id, sub, how: standing(match, today) }] : [];
  });
  const ready = bench.filter(({ how }) => isReady(how)).map(({ sub }) => sub);
  const coming = onTheirWay(matches ?? [], now);
  // Whoever is in the news above is not here a second time.
  const rows = coming.filter(({ id }) => !news.some(({ href }) => href === `/chat/${id}`));
  const waiting = requests.filter((one) => isWaiting(one, now)).length;
  const going = coming.length + invites.length + waiting;
  const started = going > 0;
  const { title, line } = benchWords(bench.length, ready.length, started);
  const button = findButton(ready, started || bench.length > 0);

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
    <Screen
      gap={16}
      hero={
        <BenchGarden subs={bench.map(({ how }) => how)} sign={!!opening?.is_on}>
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
              onPress={() => router.push('/settings')}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Settings"
              style={({ pressed }) => [styles.account, pressed && { transform: [{ translateY: 2 }] }]}>
              <Icon name="sliders" color={Colors.leaf} />
            </Pressable>
          </View>
        </BenchGarden>
      }
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={Colors.leaf} colors={[Colors.leaf]} onRefresh={pull} />}>
      {news.length > 0 && <NewsCard news={news} moving={moving} />}
      {!!loadError && <Problem>{`We could not load your bench. ${explainBriefly(loadError)}`}</Problem>}

      {/* Not before we know, so nobody is told their bench is empty when it isn't. */}
      {matches && (
        <>
          <View style={styles.words} accessible>
            <Text type="title" style={styles.center}>
              {title}
            </Text>
            {line && (
              <Text type="lead" color="muted" style={styles.center}>
                {line}
              </Text>
            )}
          </View>
          {bench.length > 0 && <Button label="A teacher is out" onPress={() => router.push('/day/out')} />}
          <RenewCards matches={renewals(matches, today)} today={today} />
          <BenchGrid
            bench={bench}
            onOpen={(id) => router.push({ pathname: '/bench/[id]', params: { id } })}
            onDay={find}
            footer={<Button kind={button.quiet || bench.length > 0 ? 'secondary' : 'primary'} label={button.label} onPress={() => find(button.day)} />}
          />
          <BenchTiles order={bench.length > 1} going={going} />
          {rows.length > 0 && <OnTheirWay matches={rows} now={now} />}
          <RowGroup>
            <ProfileRow
              first
              name="listing"
              icon="pin"
              tint={opening?.is_on ? 4 : 0}
              label={opening?.is_on ? 'Subs can find you' : 'Let subs find us'}
              note={opening?.is_on ? `You need ${daysWords(opening.days)}` : 'Subs near you can ask to join your bench. You say yes or no.'}
              hint="Opens it so you can change it"
              onPress={() => router.push('/bench/listing')}
            />
          </RowGroup>
        </>
      )}

      {matches && bench.length === 0 && !started && (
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
  );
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
