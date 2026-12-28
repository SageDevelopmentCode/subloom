import { Fragment, type PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';

import { CardGarden } from '@/components/art/card-garden';
import { BadgeShelf } from '@/components/profile/badge-shelf';
import { Hairline, PanelTitle } from '@/components/profile/panel';
import { FreeWeek } from '@/components/sub-card';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { credentialName, credentialState, GREAT_AT, yearsWords } from '@/lib/profile-options';
import { checkedOf, resultLine, type SubView } from '@/lib/school-view';
import { agesWords, inLine, labelsOf, TRAINING } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';
import { weekWords } from '@/lib/week';

type SchoolCardProps = { sub: SubView; today: string };

const FACE = 92;

/**
 * A whole profile the way a school sees it before the two are connected. It leaves out the last name,
 * ZIP code, names of past places, credential numbers and photos, and anything we could not confirm.
 */
export function SchoolCard({ sub, today }: SchoolCardProps) {
  const largeText = useLargeText();
  const { name, places, credentials } = sub;
  const top = resultLine(places, sub.experience);
  const checked = checkedOf(credentials, today);
  const said = [
    ...credentials.filter((one) => ['added', 'waiting'].includes(credentialState(one, today))).map(credentialName),
    // From the sign-up, unless a card for it says more.
    ...labelsOf(TRAINING, sub.training.filter((kind) => kind !== 'none' && !credentials.some((one) => one.kind === kind))),
  ];
  const vouches = places.filter((place) => place.vouched).length;
  const strengths = GREAT_AT.filter(({ value }) => sub.great_at.includes(value));
  const ages = agesWords(sub.age_groups)?.replace(/^Ages /, '').replace(' and up', '+');

  const figures = [
    { value: `$${sub.rate}`, label: 'Per hour' },
    ...(sub.miles !== null ? [{ value: `${sub.miles} mi`, label: 'Away' }] : []),
    ...(ages ? [{ value: ages, label: 'Ages' }] : []),
    ...(vouches > 0 ? [{ value: `${vouches}`, label: 'Vouched' }] : []),
  ];

  return (
    <Card style={styles.card}>
      <View style={styles.banner}>
        <CardGarden width="100%" height="100%" />
        <View style={styles.new}>
          <Text type="smallHeavy" maxFontSizeMultiplier={1.4}>
            New
          </Text>
        </View>
      </View>
      <View style={styles.face}>
        <Text type="big" style={styles.initial} maxFontSizeMultiplier={1}>
          {name.charAt(0).toUpperCase()}
        </Text>
      </View>

      <View style={styles.who}>
        <Text type="title" style={styles.name} numberOfLines={largeText ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {name}
        </Text>
        {top && (
          <Text type="lead" color="muted" style={styles.middle}>
            {top}
          </Text>
        )}
        {sub.hello && (
          <Text type="lead" style={styles.hello}>
            {`“${sub.hello}”`}
          </Text>
        )}
      </View>

      <Hairline />
      <View style={!largeText && styles.figures}>
        {figures.map(({ value, label }, i) => (
          <Fragment key={label}>
            {i > 0 && <Hairline upright={!largeText} />}
            <View style={[styles.figure, !largeText && styles.fill]} accessible accessibilityLabel={`${label}: ${value}`}>
              {/* Several age groups are too long for one large line. */}
              <Text type="big" style={value.length > 10 ? styles.longValue : styles.value}>
                {value}
              </Text>
              <Text type="note" style={styles.middle}>
                {label}
              </Text>
            </View>
          </Fragment>
        ))}
      </View>

      <Section title="Checked by Subloom">
        <BadgeShelf badges={checked} checked />
        {said.length > 0 && (
          <Text type="small" style={styles.middle}>
            Also listed, not checked by us: {inLine(said)}
          </Text>
        )}
      </Section>

      {strengths.length > 0 && (
        <Section title="Great at">
          <BadgeShelf badges={strengths.map(({ value, label, icon }) => ({ key: value, label, icon }))} />
        </Section>
      )}

      {/* One place is already the line under their name. */}
      {places.length > 1 && (
        <Section title="Experience">
          <View style={styles.places}>
            {places.map((place) => (
              <View key={place.id} style={!largeText && styles.place} accessible>
                <Text type="bodyBold" style={!largeText && styles.fill}>
                  {place.title}
                </Text>
                <Text type="body" color="muted">
                  {yearsWords(place.years)}
                </Text>
              </View>
            ))}
          </View>
        </Section>
      )}

      <Section title="Free times">
        {largeText ? (
          <Text type="lead" style={styles.middle}>
            {weekWords(sub)}
          </Text>
        ) : (
          <FreeWeek week={sub} reveal={false} plain />
        )}
      </Section>
    </Card>
  );
}

function Section({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <>
      <Hairline />
      <View style={styles.section}>
        <View style={styles.sectionTitle}>
          <PanelTitle>{title}</PanelTitle>
        </View>
        {children}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  middle: { textAlign: 'center' },
  card: { paddingVertical: 0, paddingHorizontal: 6, paddingBottom: 8 },
  // Its own corners, a little tighter than the card's, so the card can keep its shadow.
  banner: {
    height: 124,
    marginHorizontal: -6,
    overflow: 'hidden',
    borderTopLeftRadius: Radius.card - 1.5,
    borderTopRightRadius: Radius.card - 1.5,
    backgroundColor: '#C3E4F6',
  },
  new: { position: 'absolute', top: 12, right: 12, paddingVertical: 4, paddingHorizontal: 12, borderRadius: Radius.pill, backgroundColor: Colors.white },
  face: {
    width: FACE,
    height: FACE,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -FACE * 0.62,
    borderWidth: 5,
    borderColor: Colors.white,
    borderRadius: FACE / 2,
    backgroundColor: Colors.sun,
  },
  // Baloo sits high in its line, so this brings the letter to the middle.
  initial: { paddingTop: 11, fontSize: 40, lineHeight: 48 },
  who: { alignItems: 'center', paddingTop: 8, paddingBottom: 18, paddingHorizontal: 14 },
  name: { alignSelf: 'stretch', fontSize: 30, lineHeight: 38, textAlign: 'center' },
  hello: { paddingTop: 12, fontSize: 17, lineHeight: 25, textAlign: 'center' },
  figures: { flexDirection: 'row' },
  figure: { alignItems: 'center', justifyContent: 'center', paddingVertical: 13, paddingHorizontal: 4 },
  value: { fontSize: 25, lineHeight: 32, color: Colors.leaf, textAlign: 'center' },
  longValue: { fontSize: 16, lineHeight: 20, color: Colors.leaf, textAlign: 'center' },
  section: { gap: 14, paddingTop: 14, paddingBottom: 18, paddingHorizontal: 10 },
  sectionTitle: { alignItems: 'center' },
  places: { gap: 10 },
  place: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
});
