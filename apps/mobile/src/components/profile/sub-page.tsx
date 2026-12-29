import { Fragment, type PropsWithChildren } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CardGarden } from '@/components/art/card-garden';
import { BadgeShelf } from '@/components/profile/badge-shelf';
import { PanelTitle } from '@/components/profile/panel';
import { FreeWeek } from '@/components/sub-card';
import { Badge } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Stars } from '@/components/ui/stars';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { credentialName, credentialState, GREAT_AT, optionOf, PLACE_KINDS, yearsWords } from '@/lib/profile-options';
import { checkedOf, resultLine, type SubView, type ViewPlace } from '@/lib/school-view';
import { agesWords, inLine, labelsOf, TRAINING } from '@/lib/sub-options';
import { starWords } from '@/lib/on-shift';
import { useLargeText } from '@/lib/use-large-text';
import { weekWords } from '@/lib/week';

const FACE = 104;
/** How much of the garden shows under the clock. */
const GARDEN = 152;

/** The top of the page: the garden behind the clock, with their face on its edge. */
export function SubHero({ name }: { name: string }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const height = insets.top + GARDEN;
  // The garden keeps its size, and what is over it is more sky.
  const tall = (height * 360) / width;
  return (
    <View style={styles.hero}>
      <View style={[styles.garden, { height }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <CardGarden viewBox={`0 ${124 - tall} 360 ${tall}`} width={width} height={height} />
      </View>
      <View style={styles.face} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text type="big" style={styles.initial} maxFontSizeMultiplier={1}>
          {name.charAt(0).toUpperCase()}
        </Text>
      </View>
    </View>
  );
}

type SubPageProps = { sub: SubView; today: string };

/**
 * A whole profile the way a school sees it, right on the page. It leaves out the ZIP code, credential numbers
 * and photos, and anything we could not confirm. Names of past places come after a yes, the last name on the bench.
 */
export function SubPage({ sub, today }: SubPageProps) {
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
    <View>
      <View style={styles.who}>
        <Text type="title" style={styles.name} numberOfLines={largeText ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {name}
        </Text>
        {top && (
          <Text type="lead" color="muted" style={styles.middle}>
            {top}
          </Text>
        )}
        {sub.rating ? (
          <View style={styles.rating}>
            <Stars count={sub.rating.stars} />
            <Text type="strong">{starWords(sub.rating)}</Text>
          </View>
        ) : (
          <View style={styles.new}>
            <Text type="smallHeavy" style={{ color: Colors.waitInk }} maxFontSizeMultiplier={1.4}>
              New to Subloom
            </Text>
          </View>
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

      <Section title="Free times">
        {largeText ? (
          <Text type="lead">
            {weekWords(sub)}
          </Text>
        ) : (
          <FreeWeek week={sub} reveal={false} plain />
        )}
      </Section>

      <Section title="Experience">
        {places.length === 0 ? (
          <Text type="body" color="muted">
            No past jobs added yet.
          </Text>
        ) : (
          places.map((place) => <PastJob key={place.id} place={place} />)
        )}
      </Section>

      <Section title="Checked by Subloom">
        <BadgeShelf badges={checked} checked left />
        {said.length > 0 && (
          <Text type="small">
            Also listed, not checked by us: {inLine(said)}
          </Text>
        )}
      </Section>

      {strengths.length > 0 && (
        <Section title="Great at">
          <BadgeShelf badges={strengths.map(({ value, label, icon }) => ({ key: value, label, icon }))} left />
        </Section>
      )}
    </View>
  );
}

/** One job. Where it was only comes with it once they said yes to this school. */
function PastJob({ place: { kind, title, years, age_groups, vouched, place_name } }: { place: ViewPlace }) {
  const option = optionOf(PLACE_KINDS, kind);
  return (
    <View style={styles.job} accessible>
      <View style={styles.jobIcon}>
        <Icon name={option?.icon ?? 'book'} size={22} color={Colors.leaf} />
      </View>
      <View style={styles.fill}>
        <View style={styles.jobTop}>
          <Text type="strong" style={styles.jobTitle}>
            {title}
          </Text>
          {vouched && <Badge label="Vouched" tone="done" />}
        </View>
        {place_name && <Text type="bodyBold">{place_name}</Text>}
        <Text type="body" color="muted">
          {[option?.label, yearsWords(years), agesWords(age_groups)].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </View>
  );
}

function Hairline({ upright = false }: { upright?: boolean }) {
  return <View style={upright ? styles.upright : styles.across} />;
}

function Section({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <>
      <Hairline />
      <View style={styles.section}>
        <PanelTitle>{title}</PanelTitle>
        {children}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  rating: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 8, paddingTop: 4 },
  fill: { flex: 1 },
  middle: { textAlign: 'center' },
  hero: { alignItems: 'center', marginBottom: 10 },
  garden: { alignSelf: 'stretch', overflow: 'hidden', borderBottomLeftRadius: 32, borderBottomRightRadius: 32, backgroundColor: '#C3E4F6' },
  new: { marginTop: 9, paddingVertical: 4, paddingHorizontal: 12, borderRadius: Radius.pill, backgroundColor: Colors.sunSoft },
  face: {
    width: FACE,
    height: FACE,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -FACE * 0.6,
    borderWidth: 5,
    borderColor: Colors.cream,
    borderRadius: FACE / 2,
    backgroundColor: Colors.sun,
  },
  // Baloo sits high in its line, so this brings the letter to the middle.
  initial: { paddingTop: 12, fontSize: 44, lineHeight: 52 },
  who: { alignItems: 'center', paddingBottom: 18 },
  name: { alignSelf: 'stretch', fontSize: 30, lineHeight: 38, textAlign: 'center' },
  hello: { paddingTop: 12, fontSize: 17, lineHeight: 25, textAlign: 'center' },
  across: { height: 1.5, backgroundColor: Colors.line },
  upright: { width: 1.5, marginVertical: 12, backgroundColor: Colors.line },
  figures: { flexDirection: 'row' },
  figure: { alignItems: 'center', justifyContent: 'center', paddingVertical: 13, paddingHorizontal: 4 },
  value: { fontSize: 25, lineHeight: 32, color: Colors.leaf, textAlign: 'center' },
  longValue: { fontSize: 16, lineHeight: 20, color: Colors.leaf, textAlign: 'center' },
  section: { gap: 14, paddingTop: 16, paddingBottom: 20 },
  job: { flexDirection: 'row', gap: 13 },
  jobIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: Colors.selected },
  jobTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 2 },
  jobTitle: { flexShrink: 1 },
});
