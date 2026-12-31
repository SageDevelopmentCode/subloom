import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import Animated, { FadeIn, LayoutAnimationConfig } from 'react-native-reanimated';

import { DayTabs } from '@/components/bench/day-tabs';
import { flowerOf } from '@/components/bench/flowers';
import { OrderList, waveLength, type OrderRow } from '@/components/bench/order-list';
import { EmptyResult } from '@/components/sub-result';
import { Button } from '@/components/ui/button';
import { Callout, Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { callOrder, changedOrders, onBench, ordersOf, standing, type Orders } from '@/lib/bench';
import { setCallOrder } from '@/lib/bench-api';
import { explainBriefly } from '@/lib/errors';
import { useFinding } from '@/lib/finding';
import { haptics } from '@/lib/haptics';
import { profileOf } from '@/lib/match';
import { useMatches } from '@/lib/matches';
import { dayOf } from '@/lib/month';
import { soft } from '@/lib/soft';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { useMatchAction } from '@/lib/use-match-action';
import { DAYS, type Day } from '@/lib/week';

/** Who gets asked first, for each day. Nothing is saved until they say so, and then all five days at once. */
export default function CallOrder() {
  const { day: asked } = useLocalSearchParams<{ day?: string }>();
  const { matches, loadError, refresh } = useMatches();
  const { doing, problem, run } = useMatchAction();
  const { filters, setFilters } = useFinding();
  const [today] = useState(() => dayOf(new Date()));
  const [day, setDay] = useState<Day>(() => DAYS.find(({ value }) => value === asked)?.value ?? firstDay(matches ?? []));
  // Only what they moved. Everything else follows the bench, also when someone joins while this is open.
  const [moved, setMoved] = useState<Partial<Orders>>({});
  const [bloom, setBloom] = useState(false);

  const bench = onBench(matches ?? []);
  const saved = ordersOf(matches ?? []);
  /** Their order, without anyone who left and with anyone new at the end. */
  const orderOf = (one: Day) => {
    const mine = moved[one]?.filter((id) => saved[one].includes(id));
    return mine ? [...mine, ...saved[one].filter((id) => !mine.includes(id))] : saved[one];
  };
  const now = Object.fromEntries(DAYS.map(({ value }) => [value, orderOf(value)])) as Orders;
  const changes = changedOrders(saved, now);
  const changed = Object.keys(changes) as Day[];
  useLeaveGuard(changed.length > 0 && !bloom, 'The new order will be lost.');

  const name = DAYS.find(({ value }) => value === day)!.name;
  const rows = now[day].flatMap((id): OrderRow[] => {
    const match = bench.find((one) => one.id === id);
    const sub = match && profileOf(match);
    if (!match || !sub) return [];
    const how = standing(match, today);
    const [morning, afternoon] = [sub.mornings.includes(day), sub.afternoons.includes(day)];
    const when = morning && afternoon ? 'All day' : morning ? 'Morning only' : 'Afternoon only';
    return [{ id, name: sub.name, flower: flowerOf(bench.indexOf(match)), note: how === 'paused' ? 'Paused, so not asked' : how === 'away' ? 'On a break, so not asked' : how === 'unavailable' ? 'Not available right now' : how === 'ran_out' ? 'Needs a new check' : when }];
  });

  async function save() {
    if (changed.length === 0) return router.back();
    if (!(await run('save', 'saving the call order', () => setCallOrder(changes)))) return;
    setBloom(true);
    haptics.success();
    AccessibilityInfo.announceForAccessibility('The call order is saved');
    setTimeout(() => router.back(), waveLength(rows.length));
  }

  function find() {
    setFilters({ ...filters, days: [day] });
    router.dismissTo('/home');
    router.navigate('/find');
  }

  return (
    <Screen
      gap={16}
      header={<PlainHeader title="Who gets asked first?" back="/home" />}
      footer={
        bench.length > 0 ? (
          <>
            {problem && <Problem>{problem}</Problem>}
            <Button label="Save" busyLabel="Saving" busy={doing === 'save'} done={bloom ? 'Saved' : null} onPress={save} />
          </>
        ) : undefined
      }>
      <DayTabs selected={day} changed={bloom ? [] : changed} onSelect={setDay} />
      {!matches ? (
        loadError ? (
          <>
            <Problem>{explainBriefly(loadError)}</Problem>
            {/* eslint-disable-next-line no-restricted-syntax -- refresh reports it, and the problem above stays. */}
            <Button kind="secondary" label="Try again" onPress={() => void refresh().catch(() => {})} />
          </>
        ) : (
          <EmptyResult opacity={1} />
        )
      ) : rows.length > 0 ? (
        <Animated.View key={day} entering={soft(FadeIn.duration(160))}>
          {/* The numbers move within a day, not when another day opens. */}
          <LayoutAnimationConfig skipEntering skipExiting>
            <OrderList rows={rows} bloom={bloom} disabled={!!doing || bloom} onChange={(ids) => setMoved((all) => ({ ...all, [day]: ids }))} />
          </LayoutAnimationConfig>
        </Animated.View>
      ) : (
        <>
          <Callout icon="leaf">{`Nobody on your bench is free on ${name}s yet.`}</Callout>
          <Button kind="secondary" label={`Find a ${name} sub`} onPress={find} />
        </>
      )}
      {rows.length > 1 && <Note icon="grip">{`Drag a row, or tap the arrow. On ${name}s we ask number 1 first.`}</Note>}
      {rows.length === 1 && <Text type="body" color="muted">{`Only ${rows[0].name} is free on ${name}s, so there is nothing to put in order.`}</Text>}
    </Screen>
  );
}

/** Opens on a day that has something to put in order. */
const firstDay = (matches: Parameters<typeof callOrder>[0]): Day =>
  (DAYS.find(({ value }) => callOrder(matches, value).length > 1) ?? DAYS[0]).value;
