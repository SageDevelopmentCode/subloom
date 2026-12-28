import { router, type Href } from 'expo-router';
import { Linking, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { TimeChoice } from '@/components/chat/time-choice';
import { HirePath } from '@/components/match/hire-path';
import { Button, TextLink } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { addressOf, type Match } from '@/lib/match';
import { emailMatch, finishTime, pickTime, refuseTimes } from '@/lib/match-api';
import { report } from '@/lib/report';
import { canJoin, nextOf, offersLeft, stepsDone, stepsOf, videoName } from '@/lib/steps';
import { useLargeText } from '@/lib/use-large-text';
import { useMatchAction } from '@/lib/use-match-action';

const MAPS = Platform.OS === 'ios' ? 'https://maps.apple.com/?q=' : 'https://www.google.com/maps/search/?api=1&query=';

type NextSheetProps = { match: Match; now: number; open: boolean; onClose: () => void };

/** The whole path, what the next step is about, and every way to go on with it. It slides up from the bar over the chat. */
export function NextSheet({ match, now, open: isOpen, onClose }: NextSheetProps) {
  const { height } = useWindowDimensions();
  const largeText = useLargeText();
  const { doing, problem, run } = useMatchAction();
  const next = nextOf(match, now);
  if (!next) return null;
  const { kind, meeting } = next;
  const asSchool = !!match.sub;
  const time = meeting && match[meeting];
  const started = !!time?.picked && Date.parse(time.picked) <= now;
  const params = { id: match.id };

  /** Saves it, tells the other side, and gets out of the way. */
  async function act(name: string, place: string, work: () => Promise<void>) {
    const worked = await run(name, place, async () => {
      await work();
      emailMatch(match.id, 'news').catch((error) => report(error, 'emailing about a step'));
    });
    if (worked) onClose();
  }
  function go(to: Href) {
    onClose();
    router.push(to);
  }
  const plan = () => go({ pathname: '/chat/[id]/times', params: { ...params, kind: meeting! } });
  const check = () => go({ pathname: '/chat/[id]/check', params });
  const finish = () => act('done', `saying the ${meeting} happened`, () => finishTime(match.id, meeting!));
  const open = (link: string, place: string) => void Linking.openURL(link).catch((error) => report(error, place));
  const address = match.school && addressOf(match.school);

  const content = (
    <>
      <HirePath steps={stepsOf(match)} done={stepsDone(match)} />
      <Text type="lead" style={styles.center}>
        {kind === 'set' && meeting === 'visit' && address ? address : next.line}
      </Text>
      {kind === 'pick' && !asSchool && (
        <TimeChoice
          times={offersLeft(time, now)}
          now={now}
          busy={doing}
          onPick={(picked) => act(picked, `picking a time for the ${meeting}`, () => pickTime(match.id, meeting!, picked))}
        />
      )}
      {kind === 'set' && meeting === 'interview' && canJoin(time, now) && (
        <Button label={`Join on ${videoName(time!.link!)}`} style={styles.button} onPress={() => open(time!.link!, 'opening a video call')} />
      )}
      {problem && <Problem>{problem}</Problem>}

      {asSchool ? (
        <>
          {kind === 'offer' && <Button label="Pick times" style={styles.button} disabled={!!doing} onPress={plan} />}
          {kind === 'offer' && meeting === 'visit' && (
            <TextLink label="Skip the visit" busyLabel="One moment" busy={doing === 'skip'} onPress={() => act('skip', 'skipping a visit', () => finishTime(match.id, 'visit', true))} />
          )}
          {kind === 'pick' && <TextLink label="Change the times" onPress={plan} />}
          {kind === 'set' && !started && (
            // Two days before, a big button for this would only be tapped by mistake.
            <View style={styles.links}>
              <TextLink label="Change the time" onPress={plan} />
              <TextLink label={meeting === 'interview' ? 'We already talked' : 'They already came'} busyLabel="Saving" busy={doing === 'done'} onPress={finish} />
            </View>
          )}
          {(kind === 'over' || (kind === 'set' && started)) && (
            <View style={styles.two}>
              <Button kind="secondary" label="Change time" style={styles.half} disabled={!!doing} onPress={plan} />
              <Button
                kind={kind === 'over' ? 'primary' : 'secondary'}
                label={meeting === 'interview' ? 'We talked' : 'They visited'}
                busy={doing === 'done'}
                style={styles.half}
                onPress={finish}
              />
            </View>
          )}
          {kind === 'order' && <Button label="Start the check" style={styles.button} onPress={check} />}
          {kind === 'running' && <Button label="Save the result" style={styles.button} onPress={check} />}
          {kind === 'hire' && <Button label="Finish up" style={styles.button} onPress={() => go({ pathname: '/chat/[id]/hire', params })} />}
        </>
      ) : (
        <>
          {kind === 'pick' && <TextLink label="None of these work" busyLabel="One moment" busy={doing === 'refuse'} disabled={!!doing} onPress={() => act('refuse', 'saying no time works', () => refuseTimes(match.id, meeting!))} />}
          {kind === 'set' && (
            <View style={styles.links}>
              {address && <TextLink icon="pin" label="Directions" onPress={() => open(`${MAPS}${encodeURIComponent(address)}`, 'opening directions')} />}
              <TextLink label="I can't make it" busyLabel="One moment" busy={doing === 'refuse'} onPress={() => act('refuse', 'saying a time does not work', () => refuseTimes(match.id, meeting!))} />
            </View>
          )}
          {(kind === 'order' || kind === 'running') && (
            <Button kind={kind === 'running' ? 'primary' : 'secondary'} label="See how it works" style={styles.button} onPress={check} />
          )}
        </>
      )}
    </>
  );
  return (
    <Sheet open={isOpen} title={next.title} onClose={onClose}>
      {largeText ? (
        <ScrollView style={[styles.tall, { maxHeight: height * 0.6 }]} contentContainerStyle={styles.content} alwaysBounceVertical={false}>
          {content}
        </ScrollView>
      ) : (
        content
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  tall: { flexGrow: 0 },
  content: { gap: 14, paddingBottom: 6 },
  center: { textAlign: 'center' },
  button: { minHeight: 50 },
  two: { flexDirection: 'row', gap: 10 },
  half: { flex: 1, paddingHorizontal: 8 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 18 },
});
