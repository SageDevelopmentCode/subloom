import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { useFinding } from '@/lib/finding';
import { haptics } from '@/lib/haptics';
import { dayOf } from '@/lib/month';
import { headline } from '@/lib/profile';
import { credentialState } from '@/lib/profile-options';
import { shiftPay } from '@/lib/rate';
import { dayStates, type SubView } from '@/lib/school-view';
import { agesWords, firstName, toggle } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';
import { weekWords } from '@/lib/week';

const MOST = 3;

/** Two or three saved subs next to each other, one question to a row. */
export default function Compare() {
  const { known } = useFinding();
  const largeText = useLargeText();
  const saved = [...known.values()].filter((sub) => sub.saved);
  const [picked, setPicked] = useState(() => saved.slice(0, MOST).map(({ id }) => id));
  const subs = saved.filter(({ id }) => picked.includes(id));
  const today = dayOf(new Date());

  function pick(id: string) {
    const next = toggle(picked, id);
    // Someone new takes the place of whoever was picked first.
    setPicked(next.length > MOST ? next.slice(1) : next);
  }

  const has = (sub: SubView, kind: string) => sub.credentials.some((one) => one.kind === kind && credentialState(one, today) === 'checked');
  const rows: { title: string; cell: (sub: SubView) => React.ReactNode }[] = [
    { title: 'Pay', cell: (sub) => <Words strong={`$${sub.rate} an hour`} rest={`${shiftPay(sub.rate, 7)} a day`} /> },
    { title: 'Distance', cell: (sub) => <Words strong={sub.miles === null ? 'Not known' : `${sub.miles} ${sub.miles === 1 ? 'mile' : 'miles'}`} /> },
    { title: 'Days', cell: (sub) => (largeText ? <Words rest={weekWords(sub) ?? ''} /> : <Week sub={sub} />) },
    { title: 'Ages', cell: (sub) => <Words rest={agesWords(sub.age_groups)?.replace(/^Ages /, '') ?? ''} /> },
    { title: 'Work', cell: (sub) => <Words rest={headline(sub.places) ?? 'Not added'} /> },
    { title: 'Certificate', cell: (sub) => <Checked on={has(sub, 'certificate')} /> },
    { title: 'CPR', cell: (sub) => <Checked on={has(sub, 'cpr')} /> },
    // Left out when it has nothing to tell them apart.
    ...(subs.some(({ places }) => places.some(({ vouched }) => vouched)) ? [{ title: 'Vouched for by', cell: (sub: SubView) => <Vouched count={sub.places.filter(({ vouched }) => vouched).length} /> }] : []),
  ];
  const open = (sub: SubView) => router.push({ pathname: '/find/sub/[id]', params: { id: sub.id } });

  return (
    <Screen header={<PlainHeader title="Compare" back="/find" />}>
      {saved.length > MOST && (
        <View style={styles.people}>
          <Text type="note">Pick up to {MOST}</Text>
          <View style={styles.chips}>
            {saved.map(({ id, name }) => {
              const on = picked.includes(id);
              return (
                <Pressable
                  key={id}
                  onPressIn={haptics.select}
                  onPress={() => pick(id)}
                  accessibilityRole="checkbox"
                  accessibilityLabel={name}
                  accessibilityState={{ checked: on }}
                  style={[styles.chip, on && styles.on]}>
                  <Text type="label" color={on ? 'white' : 'ink'}>
                    {name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {largeText ? (
        // Three columns don't fit, so each sub gets a card with the same questions in the same order.
        subs.map((sub) => (
          <Card key={sub.id} style={styles.stack}>
            <Text type="title">{sub.name}</Text>
            {rows.map(({ title, cell }) => (
              <View key={title} accessible style={styles.stackRow}>
                <Text type="note">{title}</Text>
                {cell(sub)}
              </View>
            ))}
            <Button kind="secondary" label={`See ${firstName(sub.name)}`} onPress={() => open(sub)} />
          </Card>
        ))
      ) : (
        <Card style={styles.table}>
          <View style={[styles.line, styles.names]}>
            {subs.map((sub) => (
              <View key={sub.id} style={styles.cell}>
                <View style={styles.face}>
                  <Text type="big" style={styles.initial} maxFontSizeMultiplier={1}>
                    {sub.name.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <Text type="label" numberOfLines={1}>
                  {sub.name}
                </Text>
              </View>
            ))}
          </View>
          {rows.map(({ title, cell }) => (
            <View key={title} style={styles.row}>
              <Text type="small" style={styles.question}>
                {title}
              </Text>
              <View style={styles.line}>
                {subs.map((sub) => (
                  <View key={sub.id} style={styles.cell} accessible>
                    {cell(sub)}
                  </View>
                ))}
              </View>
            </View>
          ))}
          <View style={[styles.line, styles.row, styles.buttons]}>
            {subs.map((sub) => (
              <View key={sub.id} style={styles.cell}>
                <Pressable
                  onPressIn={haptics.press}
                  onPress={() => open(sub)}
                  accessibilityRole="button"
                  accessibilityLabel={`See ${sub.name}`}
                  style={({ pressed }) => [styles.see, pressed && { transform: [{ translateY: 2 }] }]}>
                  <Text type="label" color="white" maxFontSizeMultiplier={1.2} numberOfLines={1}>
                    {firstName(sub.name)}
                  </Text>
                  <Icon name="forward" size={15} strokeWidth={3} color={Colors.white} />
                </Pressable>
              </View>
            ))}
          </View>
        </Card>
      )}
    </Screen>
  );
}

function Words({ strong, rest }: { strong?: string; rest?: string }) {
  const largeText = useLargeText();
  return (
    <>
      {strong && (
        <Text type="label" style={!largeText && styles.center}>
          {strong}
        </Text>
      )}
      {rest && (
        <Text type="body" style={!largeText && styles.center}>
          {rest}
        </Text>
      )}
    </>
  );
}

function Checked({ on }: { on: boolean }) {
  if (!on) return <Text type="small">Not checked</Text>;
  return (
    <View style={styles.check} accessible accessibilityLabel="Checked">
      <Icon name="check" size={15} strokeWidth={3.6} color={Colors.white} />
    </View>
  );
}

function Vouched({ count }: { count: number }) {
  if (count === 0) return <Text type="small">Nobody yet</Text>;
  return <Text type="label">{count === 1 ? '1 person' : `${count} people`}</Text>;
}

function Week({ sub }: { sub: SubView }) {
  return (
    <View style={styles.week} accessible accessibilityLabel={weekWords(sub) ?? ''}>
      {dayStates(sub).map(({ day, letter, free }) => (
        <View key={day} style={styles.day}>
          <Text type="smallHeavy" style={{ color: free === 'none' ? Colors.idleInk : Colors.doneInk }} maxFontSizeMultiplier={1}>
            {letter}
          </Text>
          <View style={[styles.dot, styles[free]]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  people: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 15, borderWidth: 2, borderColor: Colors.line, borderRadius: Radius.pill, backgroundColor: Colors.white },
  on: { borderColor: Colors.leafDark, backgroundColor: Colors.leaf },
  table: { paddingHorizontal: 8, paddingBottom: 12 },
  line: { flexDirection: 'row', gap: 6 },
  names: { paddingBottom: 12 },
  row: { gap: 5, paddingVertical: 11, borderTopWidth: 1, borderTopColor: Colors.lineSoft },
  question: { textAlign: 'center' },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 2 },
  face: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', marginBottom: 4, borderRadius: 26, backgroundColor: Colors.sun },
  // Baloo sits high in its line, so this brings the letter to the middle.
  initial: { paddingTop: 5 },
  buttons: { gap: 6, paddingBottom: 2 },
  see: { minHeight: 44, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 8, borderRadius: Radius.pill, backgroundColor: Colors.leaf },
  check: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: Colors.leaf },
  week: { flexDirection: 'row', gap: 4 },
  day: { alignItems: 'center', gap: 2, width: 16 },
  dot: { width: 13, height: 13, borderRadius: 7 },
  all: { backgroundColor: Colors.leaf },
  half: { backgroundColor: Colors.leafSoft },
  none: { backgroundColor: Colors.track },
  stack: { gap: 12 },
  stackRow: { gap: 1 },
});
