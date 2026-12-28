import { router } from 'expo-router';
import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';

import { PART_ACTIONS, SCHOOL_VIEW } from '@/components/profile/next-step';
import { Cell, Hairline, Panel, PanelTitle } from '@/components/profile/panel';
import { PartPicture } from '@/components/profile/part-picture';
import { TextLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import type { Account } from '@/lib/account';
import type { NextStep, Part } from '@/lib/profile';
import { credentialName, GREAT_AT } from '@/lib/profile-options';
import { inLine, labelsOf } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';

type Shown = Exclude<Part, 'basics'>;

const ORDER: readonly Shown[] = ['experience', 'credentials', 'strengths'];
const TITLES: Record<Shown, string> = { experience: 'Experience', credentials: 'Credentials', strengths: 'Great at' };

type StandOutProps = { account: Account; done: readonly Part[]; /** Credentials that need them. */ toFix: number; /** What the big button offers. It isn't offered twice. */ step: NextStep };

/** The parts that make a school choose them: what they added, and what they still can. */
export function StandOut({ account: { places, credentials, sub }, done, toFix, step }: StandOutProps) {
  const vouched = places.filter((place) => place.vouch?.vouched_at).length;
  const added: Record<Shown, string> = {
    experience: places.length === 1 ? places[0].title : `${places.length} places`,
    credentials: inLine(credentials.map(credentialName)),
    strengths: inLine(labelsOf(GREAT_AT, sub!.great_at)),
  };

  const parts = ORDER.filter((part) => !(step.kind === 'part' && step.part === part));
  return (
    <>
      <Panel>
        {parts.map((part, i) => (
          <Fragment key={part}>
            {i > 0 && <Hairline />}
            <PartCell
              part={part}
              done={done.includes(part)}
              added={added[part]}
              toFix={part === 'credentials' ? toFix : 0}
              vouched={part === 'experience' ? vouched : 0}
            />
          </Fragment>
        ))}
      </Panel>
      {step.kind !== 'done' && <TextLink icon="eye" label={SCHOOL_VIEW.label} onPress={() => router.push(SCHOOL_VIEW.route)} />}
    </>
  );
}

type PartCellProps = { part: Shown; done: boolean; added: string; toFix: number; vouched: number };

/** A picture and what to do, until the part is finished. Then what they added, with its flower in the picture. */
function PartCell({ part, done, added, toFix, vouched }: PartCellProps) {
  const largeText = useLargeText();
  // Something to fix is already on the list, so it is theirs to open rather than to add.
  const full = done || toFix > 0;
  const title = full ? TITLES[part] : PART_ACTIONS[part].label;
  const label = !full ? title : [title, added, vouched > 0 && `${vouched} vouched`, toFix > 0 ? `${toFix} to fix` : 'Done'].filter(Boolean).join('. ');
  return (
    <Cell name={part} label={label} onPress={() => router.push(full ? `/profile/${part}` : PART_ACTIONS[part].route)} style={styles.cell}>
      <PartPicture part={part} done={done} />
      <View style={styles.words}>
        <PanelTitle>{title}</PanelTitle>
        {full && (
          <Text type="body" color="muted" numberOfLines={largeText ? 3 : 1}>
            {added}
          </Text>
        )}
        {vouched > 0 && (
          <View style={styles.vouched}>
            <Icon name="thumb" size={15} color={Colors.leaf} />
            <Text type="smallHeavy" style={{ color: Colors.leaf }}>
              {vouched} vouched
            </Text>
          </View>
        )}
        {toFix > 0 && largeText && <ToFix count={toFix} />}
      </View>
      {toFix > 0 ? !largeText && <ToFix count={toFix} /> : <Icon name={done ? 'check' : 'plus'} size={22} strokeWidth={2.6} color={Colors.leaf} />}
    </Cell>
  );
}

function ToFix({ count }: { count: number }) {
  return (
    <View style={styles.toFix}>
      <Text type="smallHeavy" color="danger" maxFontSizeMultiplier={1.4}>
        {count} to fix
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cell: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingRight: 16 },
  words: { flex: 1, gap: 1 },
  vouched: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 3 },
  toFix: { alignSelf: 'flex-start', marginVertical: 4, paddingVertical: 4, paddingHorizontal: 11, borderRadius: Radius.pill, backgroundColor: Colors.dangerSoft },
});
