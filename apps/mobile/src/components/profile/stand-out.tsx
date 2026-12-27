import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { PART_LOOKS, PartFlower } from '@/components/profile/part-flower';
import { Tile, TileIcon } from '@/components/profile/tile';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Hues, Radius } from '@/constants/theme';
import type { Account } from '@/lib/account';
import { WORTH, type Part } from '@/lib/profile';
import { credentialName, GREAT_AT } from '@/lib/profile-options';
import { inLine, labelsOf } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';

type StandOutProps = { account: Account; done: readonly Part[]; /** Credentials that need them. */ toFix: number; /** Until the card at the top offers the same thing. */ preview: boolean };

/** The parts that make a school choose them. */
export function StandOut({ account: { places, credentials, sub }, done, toFix, preview }: StandOutProps) {
  const largeText = useLargeText();
  const strengths = labelsOf(GREAT_AT, sub!.great_at);
  const vouched = places.filter((place) => place.vouch?.vouched_at).length;

  const experience = places.length === 0 ? 'Places you worked with kids' : places.length === 1 ? places[0].title : `${places.length} places`;
  const trained = credentials.length === 0 ? 'Certificate, degree, CPR' : inLine(credentials.map(credentialName));
  const good = strengths.length === 0 ? 'Subjects and a hello' : inLine(strengths);

  const mark = (part: Part) => (done.includes(part) ? <Done /> : <Worth part={part} />);
  const said = (part: Part, note: string) => `${PART_LOOKS[part].name}. ${note}. ${done.includes(part) ? 'Done' : `Adds ${WORTH[part]} to your score`}`;

  return (
    <>
      <Tile name="experience" hue="purple" label={said('experience', experience)} onPress={() => router.push('/profile/experience')}>
        <View style={styles.wide}>
          <PartFlower part="experience" open={done.includes('experience')} size={58} />
          <View style={styles.words}>
            <Text type="big">Experience</Text>
            <Text type="body" color="muted">
              {experience}
            </Text>
            {vouched > 0 && (
              <View style={styles.vouched}>
                <Icon name="thumb" size={16} color={Hues.purple.ink} />
                <Text type="smallHeavy" style={{ color: Hues.purple.ink }}>
                  {vouched} vouched for you
                </Text>
              </View>
            )}
          </View>
          {mark('experience')}
        </View>
      </Tile>

      <View style={[styles.pair, largeText && styles.stacked]}>
        <Half
          name="credentials"
          part="credentials"
          title="Credentials"
          note={trained}
          label={toFix > 0 ? `Credentials. ${toFix} to look at` : said('credentials', trained)}
          open={done.includes('credentials')}
          aside={toFix > 0 ? <ToFix count={toFix} /> : mark('credentials')}
          onPress={() => router.push('/profile/credentials')}
        />
        <Half
          name="strengths"
          part="strengths"
          title="Great at"
          note={good}
          label={said('strengths', good)}
          open={done.includes('strengths')}
          aside={mark('strengths')}
          onPress={() => router.push('/profile/strengths')}
        />
      </View>

      {preview && (
        <Tile name="view" hue="white" label="See what schools see" onPress={() => router.push('/profile/view')}>
          <View style={styles.wide}>
            <TileIcon icon="eye" hue="white" />
            <Text type="strong" style={styles.words}>
              See what schools see
            </Text>
            <Icon name="forward" size={18} color={Colors.field} />
          </View>
        </Tile>
      )}
    </>
  );
}

type HalfProps = { name: string; part: Part; title: string; note: string; label: string; open: boolean; aside: ReactNode; onPress: () => void };

function Half({ name, part, title, note, label, open, aside, onPress }: HalfProps) {
  return (
    <Tile name={name} hue={PART_LOOKS[part].hue} label={label} onPress={onPress} style={styles.half}>
      <View style={styles.top}>
        <PartFlower part={part} open={open} size={46} />
        {aside}
      </View>
      <View style={styles.text}>
        <Text type="big">{title}</Text>
        <Text type="body" color="muted" numberOfLines={3}>
          {note}
        </Text>
      </View>
    </Tile>
  );
}

function Done() {
  return (
    <View style={styles.done}>
      <Icon name="check" size={17} strokeWidth={3.4} color={Colors.white} />
    </View>
  );
}

function ToFix({ count }: { count: number }) {
  return (
    <View style={[styles.worth, { backgroundColor: Colors.danger }]}>
      <Text type="smallHeavy" style={{ color: Colors.white }} maxFontSizeMultiplier={1.4}>
        {count} to fix
      </Text>
    </View>
  );
}

function Worth({ part }: { part: Part }) {
  return (
    <View style={styles.worth}>
      <Text type="smallHeavy" style={{ color: Hues[PART_LOOKS[part].hue].ink }} maxFontSizeMultiplier={1.4}>
        +{WORTH[part]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wide: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  words: { flex: 1, gap: 1 },
  vouched: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 4 },
  pair: { flexDirection: 'row', gap: 12 },
  stacked: { flexDirection: 'column' },
  half: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  text: { gap: 1 },
  done: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: Colors.leaf },
  worth: { paddingVertical: 4, paddingHorizontal: 11, borderRadius: Radius.pill, backgroundColor: Colors.white },
});
