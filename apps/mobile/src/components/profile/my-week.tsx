import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Cell, Figure, Hairline, Panel, PanelTitle } from '@/components/profile/panel';
import { StillRight } from '@/components/profile/still-right';
import { PausePart } from '@/components/profile/pause-part';
import { FreeWeek } from '@/components/sub-card';
import { Text } from '@/components/ui/text';
import type { Account } from '@/lib/account';
import { daysOff, daysOffWords } from '@/lib/days-off';
import { dayOf } from '@/lib/month';
import { agesWords, EXPERIENCE, inLine, labelsOf } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';
import { weekWords, type Week } from '@/lib/week';

/** What changes from month to month: when they are free, for how much, and how far away. */
export function MyWeek({ account }: { account: Account }) {
  const sub = account.sub!;
  const today = dayOf(new Date());
  const largeText = useLargeText();
  const week = { mornings: sub.free_mornings, afternoons: sub.free_afternoons } as Week;
  const words = weekWords(week) ?? 'Pick when you are free';
  const pair = largeText ? undefined : styles.pair;
  const work = inLine(labelsOf(EXPERIENCE, sub.experience));

  const off = daysOffWords(daysOff(week, account.days, today), today);

  return (
    <Panel>
      <StillRight sub={sub}>
        {(watered) => (
          <Cell name="free" label={`Free times. ${words}`} onPress={() => router.push('/profile/free')} editable style={styles.free}>
            <PanelTitle>Free times</PanelTitle>
            {largeText ? <Text type="lead">{words}</Text> : <FreeWeek week={week} reveal={false} plain watered={watered} />}
          </Cell>
        )}
      </StillRight>
      <Hairline />
      <Cell name="days" label={`Days off. ${off ?? 'None coming up'}`} onPress={() => router.push('/profile/days')} editable style={styles.work}>
        <PanelTitle>Days off</PanelTitle>
        <Text type="body" color="muted">
          {off ?? 'None coming up. Tap to take one.'}
        </Text>
      </Cell>
      <Hairline />
      <View style={pair}>
        <Figure name="rate" value={`$${sub.hourly_rate}`} label="Per hour" onPress={() => router.push('/profile/rate')} />
        <Hairline upright={!largeText} />
        <Figure name="miles" value={`${sub.miles} miles`} label="Travel" onPress={() => router.push('/profile/miles')} />
      </View>
      <Hairline />
      <View style={pair}>
        <Figure name="ages" value={agesWords(sub.age_groups)?.replace(/^Ages /, '') ?? 'Pick ages'} label="Ages" onPress={() => router.push('/profile/ages')} />
        <Hairline upright={!largeText} />
        <Figure name="alerts" value={sub.early_alerts ? 'On' : 'Off'} label="Early alerts" onPress={() => router.push('/profile/alerts')} />
      </View>
      <Hairline />
      <Cell name="work" label={`Work with kids. ${work}`} onPress={() => router.push('/profile/work')} editable style={styles.work}>
        <PanelTitle>Work with kids</PanelTitle>
        <Text type="body" color="muted">
          {work}
        </Text>
      </Cell>
      <Hairline />
      <PausePart sub={sub} />
    </Panel>
  );
}

const styles = StyleSheet.create({
  free: { gap: 12, paddingBottom: 16 },
  pair: { flexDirection: 'row' },
  work: { gap: 1, paddingBottom: 14 },
});
