import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Sprout } from '@/components/art/step-marks';
import { DayChips } from '@/components/find/day-chips';
import { EmptyResult, SubResult } from '@/components/sub-result';
import { Button, TextLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Problem } from '@/components/ui/notice';
import { Tabs } from '@/components/ui/tabs';
import { Text } from '@/components/ui/text';
import { Colors, Gutter, MaxFormWidth, Radius } from '@/constants/theme';
import { explainBriefly } from '@/lib/errors';
import { filterWords, foundWords, subsWords } from '@/lib/find';
import { useFinding, useSaved, useSearch } from '@/lib/finding';
import { haptics } from '@/lib/haptics';
import { openMatchWith } from '@/lib/match';
import { useMatches } from '@/lib/matches';
import { dayOf } from '@/lib/month';
import type { SubView } from '@/lib/school-view';
import { isWaiting } from '@/lib/schools';
import { useSettled } from '@/lib/use-settled';

type Tab = 'near' | 'saved';
const MARKS: Record<string, string> = { invited: 'Invited', talking: 'Said yes', bench: 'On your bench' };

/** Subs near the school, the best fit first, and the ones it put a heart on. */
export default function FindSubs() {
  const insets = useSafeAreaInsets();
  const { filters, setFilters, toggleSaved, saveProblem } = useFinding();
  const { matches, requests } = useMatches();
  const [tab, setTab] = useState<Tab>('near');
  const [pulling, setPulling] = useState(false);
  const search = useSearch();
  const { saved, problem: savedProblem, again: loadSaved } = useSaved(true);
  const slow = useSettled(search.searching);
  const today = dayOf(new Date());

  // A different list starts at its top.
  const list = useRef<FlatList<SubView>>(null);
  useEffect(() => list.current?.scrollToOffset({ offset: 0, animated: false }), [tab, filters]);

  const near = tab === 'near';
  const subs = near ? search.subs : saved;
  const problem = near ? search.problem : savedProblem;
  const again = near ? search.again : loadSaved;

  async function pull() {
    setPulling(true);
    await again();
    setPulling(false);
  }

  const open = (sub: SubView) => router.push({ pathname: '/find/sub/[id]', params: { id: sub.id } });

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.top}>
        <Text type="title" style={styles.title}>
          Find subs
        </Text>
        <Tabs<Tab>
          tabs={[
            { value: 'near', label: 'Near you' },
            { value: 'saved', label: saved?.length ? `Saved (${saved.length})` : 'Saved' },
          ]}
          selected={tab}
          onSelect={setTab}
        />
        {near && (
          <Pressable
            onPressIn={haptics.press}
            onPress={() => router.push('/find/filters')}
            accessibilityRole="button"
            accessibilityLabel={`Filters. ${filterWords(filters)}`}
            style={({ pressed }) => [styles.filters, pressed ? styles.pressed : styles.raised]}>
            <Icon name="sliders" size={20} color={Colors.leaf} />
            <Text type="bodyBold" style={styles.fill} numberOfLines={1} maxFontSizeMultiplier={1.6}>
              {filterWords(filters)}
            </Text>
            <Icon name="down" size={18} color={Colors.field} />
          </Pressable>
        )}
      </View>

      <FlatList
        ref={list}
        data={subs ?? []}
        keyExtractor={({ id }) => id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={pulling} tintColor={Colors.leaf} colors={[Colors.leaf]} onRefresh={pull} />}
        onEndReachedThreshold={0.6}
        onEndReached={near ? search.loadMore : undefined}
        ListHeaderComponent={
          <View style={styles.header}>
            {near && <DayChips selected={filters.days} onChange={(days) => setFilters({ ...filters, days })} />}
            {!problem && saveProblem && <Problem>{saveProblem}</Problem>}
            {!!problem && (
              <>
                <Problem>{explainBriefly(problem)}</Problem>
                <Button kind="secondary" label="Try again" busyLabel="Looking" busy={pulling} onPress={pull} />
              </>
            )}
            {near && !!subs?.length && (
              <Text type="note" accessibilityLiveRegion="polite">
                {slow ? 'Looking' : foundWords(search.total, filters.days)}
              </Text>
            )}
            {!near && (saved?.length ?? 0) > 1 && (
              <Button kind="secondary" label="Compare side by side" onPress={() => router.push('/find/compare')} />
            )}
          </View>
        }
        renderItem={({ item }) => (
          // What was found before stays readable while the next answer comes.
          <View style={near && slow && styles.old}>
            <SubResult
              sub={item}
              today={today}
              mark={MARKS[openMatchWith(matches ?? [], item.id)?.status ?? ''] ?? (requests.some((one) => one.sub?.id === item.id && isWaiting(one, Date.now())) ? 'Asked you' : undefined)}
              onPress={() => open(item)}
              onHeart={() => toggleSaved(item)}
            />
          </View>
        )}
        ItemSeparatorComponent={Gap}
        ListEmptyComponent={
          problem ? undefined : !subs || (near && search.searching) ? (
            <Loading />
          ) : near ? (
            <NobodyNear offer={search.offer} />
          ) : (
            <NobodySaved onLook={() => setTab('near')} />
          )
        }
        ListFooterComponent={
          near && search.more !== 'idle' ? (
            <View style={styles.footer}>
              {search.more === 'loading' ? (
                <ActivityIndicator color={Colors.leaf} accessibilityLabel="Loading more" />
              ) : (
                <TextLink label="Could not load more. Try again" onPress={search.loadMore} />
              )}
            </View>
          ) : undefined
        }
      />
    </View>
  );
}

const Gap = () => <View style={styles.gap} />;

function Loading() {
  return (
    <View style={styles.loading} accessible accessibilityLabel="Looking for subs">
      <EmptyResult opacity={1} />
      <EmptyResult opacity={0.7} />
      <EmptyResult opacity={0.4} />
    </View>
  );
}

/** Never a dead end: it offers the smallest change that finds someone. */
function NobodyNear({ offer }: { offer: ReturnType<typeof useSearch>['offer'] }) {
  const { setFilters } = useFinding();
  return (
    <View style={styles.empty}>
      <Sprout width={88} height={88} />
      <Text type="title" style={styles.center}>
        Nobody fits all of that yet
      </Text>
      {offer ? (
        <>
          <Text type="lead" color="muted" style={styles.center}>
            Asking for a little less finds {subsWords(offer.total)}.
          </Text>
          <Button label={offer.way.label} style={styles.wide} onPress={() => setFilters(offer.way.filters)} />
        </>
      ) : (
        <Text type="lead" color="muted" style={styles.center}>
          We are new near you, and subs join every week. Look again soon.
        </Text>
      )}
    </View>
  );
}

function NobodySaved({ onLook }: { onLook: () => void }) {
  return (
    <View style={styles.empty}>
      <Sprout width={88} height={88} />
      <Text type="title" style={styles.center}>
        Nobody saved yet
      </Text>
      <Text type="lead" color="muted" style={styles.center}>
        Tap a heart to keep someone here. Save two or more to compare them.
      </Text>
      <Button kind="secondary" label="Look at subs" style={styles.wide} onPress={onLook} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  screen: { flex: 1, backgroundColor: Colors.cream },
  top: { width: '100%', maxWidth: MaxFormWidth, alignSelf: 'center', gap: 12, paddingTop: 8, paddingHorizontal: Gutter, paddingBottom: 10 },
  title: { fontSize: 30, lineHeight: 38 },
  filters: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    marginBottom: 3,
    paddingHorizontal: 17,
    borderWidth: 1.5,
    borderColor: Colors.line,
    borderRadius: Radius.pill,
    backgroundColor: Colors.white,
  },
  raised: { boxShadow: `0 3px 0 ${Colors.lineShade}` },
  pressed: { transform: [{ translateY: 3 }] },
  list: { flexGrow: 1, width: '100%', maxWidth: MaxFormWidth, alignSelf: 'center', paddingHorizontal: Gutter, paddingBottom: 24 },
  header: { gap: 14, paddingBottom: 12 },
  gap: { height: 13 },
  old: { opacity: 0.5 },
  loading: { gap: 13 },
  footer: { minHeight: 60, alignItems: 'center', justifyContent: 'center' },
  empty: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 8, paddingBottom: 48 },
  center: { textAlign: 'center' },
  wide: { alignSelf: 'stretch', marginTop: 10 },
});
