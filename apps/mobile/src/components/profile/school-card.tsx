import { StyleSheet, View } from 'react-native';

import { Fact, FreeWeek } from '@/components/sub-card';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import type { Account } from '@/lib/account';
import { monthWords } from '@/lib/month';
import { headline } from '@/lib/profile';
import { CREDENTIAL_KINDS, credentialName, credentialState, GREAT_AT, optionOf, yearsWords } from '@/lib/profile-options';
import { agesWords, inLine, labelsOf, publicName, TRAINING } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';
import { weekWords, type Week } from '@/lib/week';

type SchoolCardProps = { account: Account; today: string };

/**
 * A whole profile the way a school sees it before the two are connected. It leaves out the last name,
 * ZIP code, names of past places, credential numbers and photos, and anything we could not confirm.
 */
export function SchoolCard({ account: { profile, sub, places, credentials }, today }: SchoolCardProps) {
  const largeText = useLargeText();
  if (!sub) return null;
  const name = publicName(profile.full_name);
  const week = { mornings: sub.free_mornings, afternoons: sub.free_afternoons } as Week;
  const top = headline(places);
  const checked = credentials.filter((one) => credentialState(one, today) === 'checked');
  const said = [
    ...credentials.filter((one) => ['added', 'waiting'].includes(credentialState(one, today))).map(credentialName),
    // From the sign-up, unless a card for it says more.
    ...labelsOf(TRAINING, sub.training.filter((kind) => kind !== 'none' && !credentials.some((one) => one.kind === kind))),
  ];
  const vouches = places.filter((place) => place.vouch?.vouched_at).length;
  const strengths = GREAT_AT.filter(({ value }) => sub.great_at.includes(value));
  const ages = agesWords(sub.age_groups);

  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <View style={styles.face}>
          <Text type="big" style={styles.initial} maxFontSizeMultiplier={1.1}>
            {name.charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.fill}>
          <Text type="big">{name}</Text>
          {top && <Text type="body">{top}</Text>}
        </View>
        <Text type="big">${sub.hourly_rate}/h</Text>
      </View>

      <View style={styles.pills}>
        <Pill icon="person" words="New" />
        <Pill icon="id" words="ID matched" good />
        {checked.map((one) => (
          <Pill
            key={one.id}
            icon={optionOf(CREDENTIAL_KINDS, one.kind)?.icon ?? 'award'}
            words={one.good_until ? `${credentialName(one)} to ${monthWords(one.good_until)}` : credentialName(one)}
            good
          />
        ))}
        {vouches > 0 && <Pill icon="thumb" words={vouches === 1 ? '1 person vouched' : `${vouches} people vouched`} good />}
      </View>

      {sub.hello && (
        <View style={styles.hello}>
          <Text type="lead">{`“${sub.hello}”`}</Text>
        </View>
      )}

      {!largeText && <FreeWeek week={week} reveal={false} />}
      <View style={styles.facts}>
        {largeText && <Fact icon="calendar">{weekWords(week)}</Fact>}
        {/* One place is already the line under their name. */}
        {places.length > 1 && places.map((place) => (
          <Fact key={place.id} icon="book">{`${place.title}, ${yearsWords(place.years).toLowerCase()}`}</Fact>
        ))}
        {ages && <Fact icon="blocks">{ages}</Fact>}
        {said.length > 0 && <Fact icon="heart">{`Not checked by us: ${inLine(said)}`}</Fact>}
      </View>

      {strengths.length > 0 && (
        <View style={styles.pills}>
          {strengths.map(({ value, label, icon }) => (
            <Pill key={value} icon={icon} words={label} />
          ))}
        </View>
      )}
    </Card>
  );
}

/** A small fact. The green ones are what our team stands behind. */
function Pill({ icon, words, good }: { icon: IconName; words: string; good?: boolean }) {
  const ink = good ? Colors.doneInk : Colors.ink;
  return (
    <View style={[styles.pill, good && { backgroundColor: Colors.done }]}>
      <Icon name={icon} size={16} color={ink} />
      <Text type="smallHeavy" style={{ color: ink, flexShrink: 1 }} maxFontSizeMultiplier={1.6}>
        {words}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { gap: 14 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  face: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 27, backgroundColor: Colors.sun },
  // Baloo sits high in its line, so this brings the letter to the middle.
  initial: { paddingTop: 5 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 5,
    paddingLeft: 9,
    paddingRight: 12,
    borderRadius: Radius.pill,
    backgroundColor: Colors.idle,
  },
  hello: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: Radius.tile, backgroundColor: Colors.selected },
  facts: { gap: 9 },
});
