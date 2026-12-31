import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { useAlertsState } from '@/lib/alerts';
import { soft } from '@/lib/soft';

/** Until alerts are on. Ten minutes go fast without them. */
export function AlertsCard({ school }: { school: boolean }) {
  const { state, turnOn } = useAlertsState();
  if (state === null || state === 'on') return null;
  const off = state === 'off';
  return (
    <Animated.View entering={soft(FadeInDown.duration(240))} exiting={FadeOut.duration(160)}>
      <Card style={styles.card}>
        <View style={styles.row} accessible>
          <Icon name="bell" size={24} color={Colors.waitInk} />
          <View style={styles.fill}>
            <Text type="strong">{off ? 'Alerts are off' : 'Turn on alerts'}</Text>
            <Text type="body" style={{ color: Colors.waitInk }}>
              {off ? 'Turn them on in your phone\'s settings.' : school ? 'Know the moment someone says yes.' : 'Same-day jobs go in 10 minutes.'}
            </Text>
          </View>
        </View>
        <Button kind={school ? 'secondary' : 'primary'} label={off ? 'Open settings' : 'Turn on'} onPress={() => void turnOn()} />
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  card: { gap: 11, borderColor: Colors.sunSoftEdge, backgroundColor: Colors.sunSoft, boxShadow: `0 3px 0 ${Colors.sunSoftEdge}` },
});
