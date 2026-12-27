import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { FactTile, Tile, TileIcon } from '@/components/profile/tile';
import { FreeWeek } from '@/components/sub-card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Hues } from '@/constants/theme';
import type { Sub } from '@/lib/account';
import { agesWords, EXPERIENCE, inLine, labelsOf } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';
import { weekWords, type Week } from '@/lib/week';

/** What changes from month to month: when they are free, for how much, and how far away. */
export function MyWeek({ sub }: { sub: Sub }) {
  const largeText = useLargeText();
  const week = { mornings: sub.free_mornings, afternoons: sub.free_afternoons } as Week;
  const words = weekWords(week) ?? 'Pick when you are free';
  const pair = [styles.pair, largeText && styles.stacked];
  const work = inLine(labelsOf(EXPERIENCE, sub.experience));

  return (
    <>
      <Tile name="free" hue="blue" label={`When I am free. ${words}`} onPress={() => router.push('/profile/free')}>
        <View style={styles.top}>
          <Text type="big" style={styles.fill}>
            When I am free
          </Text>
          <Icon name="forward" size={18} color={Hues.blue.ink} />
        </View>
        <View style={styles.week}>{largeText ? <Text type="lead">{words}</Text> : <FreeWeek week={week} reveal={false} plain />}</View>
      </Tile>
      <View style={pair}>
        <FactTile name="rate" hue="gold" icon="card" value={`$${sub.hourly_rate}`} label="An hour" onPress={() => router.push('/profile/rate')} />
        <FactTile name="miles" hue="teal" icon="far" value={`${sub.miles} miles`} label="How far I go" onPress={() => router.push('/profile/miles')} />
      </View>
      <View style={pair}>
        <FactTile
          name="ages"
          hue="purple"
          icon="blocks"
          value={agesWords(sub.age_groups)?.replace(/^Ages /, '') ?? 'Pick ages'}
          label="Ages I enjoy"
          onPress={() => router.push('/profile/ages')}
        />
        <FactTile
          name="alerts"
          hue="coral"
          icon="bell"
          value={sub.early_alerts ? 'On' : 'Off'}
          label="Early alerts"
          onPress={() => router.push('/profile/alerts')}
        />
      </View>
      <Tile name="work" hue="white" label={`My work with kids. ${work}`} onPress={() => router.push('/profile/work')}>
        <View style={styles.top}>
          <TileIcon icon="heart" hue="white" />
          <View style={styles.fill}>
            <Text type="strong">My work with kids</Text>
            <Text type="body" color="muted">
              {work}
            </Text>
          </View>
          <Icon name="forward" size={18} color={Colors.field} />
        </View>
      </Tile>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  week: { paddingVertical: 12, paddingHorizontal: 13, borderRadius: 16, backgroundColor: Colors.white },
  pair: { flexDirection: 'row', gap: 12 },
  stacked: { flexDirection: 'column' },
});
