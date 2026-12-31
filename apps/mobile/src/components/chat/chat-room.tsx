import { router, useFocusEffect } from 'expo-router';
import { useMemo, useState, type ReactElement } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, View } from 'react-native';
import { KeyboardAvoidingView, useKeyboardState } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bubble } from '@/components/chat/bubble';
import { ChatMenu } from '@/components/chat/chat-menu';
import { Composer } from '@/components/chat/composer';
import { NextBar, StepsLine } from '@/components/chat/next-bar';
import { NextSheet } from '@/components/chat/next-sheet';
import { Message } from '@/components/match/invite-facts';
import { BackButton, Button } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { Callout, Problem } from '@/components/ui/notice';
import { Text } from '@/components/ui/text';
import { Colors, Gutter, MaxFormWidth } from '@/constants/theme';
import { linesOf } from '@/lib/chat';
import { explainBriefly } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { dayNames, isOpen, otherName, profileOf, whereItStands, type Match } from '@/lib/match';
import { shortDay } from '@/lib/month';
import { report } from '@/lib/report';
import { stepsDone, stepsOf } from '@/lib/steps';
import { firstName } from '@/lib/sub-options';
import { useChat, useDraft } from '@/lib/use-chat';
import { useLargeText } from '@/lib/use-large-text';
import { useNow } from '@/lib/use-now';

type ChatRoomProps = { match: Match; userId: string };

/** The two of them, from a yes on: how far they are and the next step in the bar, and what they wrote under it. */
export function ChatRoom({ match, userId }: ChatRoomProps) {
  const insets = useSafeAreaInsets();
  const now = useNow();
  const largeText = useLargeText();
  const keyboard = useKeyboardState((state) => state.isVisible);
  const [writing, setWriting] = useState(false);
  // Only for the box here. A keyboard that is still closing behind another screen doesn't count.
  const typing = keyboard && writing;
  const { messages, unsent, loaded, loadError, atStart, load, loadOlder, send, retry } = useChat(match);
  const { draft, setDraft, pickUp } = useDraft(match.id);
  const [asking, setAsking] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const explain = () => setExplaining(true);
  const [opened] = useState(() => Date.now());
  const lines = useMemo(() => linesOf(messages, unsent, now), [messages, unsent, now]);
  const open = isOpen(match);
  const name = otherName(match);
  const first = match.sub ? firstName(match.sub.name) : match.school!.person.split(' ')[0];
  const phone = match.status === 'bench' ? (profileOf(match)?.phone ?? match.school?.phone) : null;
  const bottom = Math.max(insets.bottom, 12);

  // Another screen can leave words here to send.
  useFocusEffect(pickUp);

  const call = () => void Linking.openURL(`tel:${phone}`).catch((error) => report(error, 'starting a call'));

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <BackButton fallback="/chat" />
        {match.status === 'talking' ? (
          <Pressable
            onPressIn={haptics.select}
            onPress={explain}
            accessibilityRole="button"
            accessibilityLabel={`${name}, ${stepsDone(match)} of ${stepsOf(match).length} steps done`}
            accessibilityHint="Shows every step"
            style={({ pressed }) => [styles.fill, pressed && { opacity: 0.6 }]}>
            <Text type="screenTitle" numberOfLines={1} style={styles.name}>
              {name}
            </Text>
            <StepsLine match={match} userId={userId} />
          </Pressable>
        ) : (
          <View style={styles.fill}>
            <Text type="screenTitle" numberOfLines={1} style={styles.name}>
              {name}
            </Text>
            {match.status === 'bench' && <Text type="note" style={styles.where}>{match.sub ? 'On your bench' : 'You are on their bench'}</Text>}
          </View>
        )}
        {phone && <Round icon="phone" label={`Call ${first}`} onPress={call} />}
        <Round icon="dots" label="More" onPress={() => setAsking(true)} />
      </View>
      {/* With large text the keyboard needs the room. */}
      {!(largeText && typing) && !match.unavailable && <NextBar match={match} now={now} onMore={explain} />}
      <View style={styles.edge} />

      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={8 - bottom} style={styles.fill}>
        <View style={styles.fill}>
          <FlatList
            data={lines}
            inverted
            keyExtractor={({ key }) => key}
            renderItem={({ item }) => <Bubble line={item} from={first} fresh={item.kind === 'message' && Date.parse(item.at) > opened} onRetry={retry} />}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            onEndReached={loadOlder}
            onEndReachedThreshold={0.6}
            // The list is upside down, so this is the very top.
            ListFooterComponent={atStart || (loaded && messages.length === 0) ? <Beginning match={match} from={first} /> : undefined}
            ListHeaderComponent={
              loadError ? (
                <View style={styles.problem}>
                  <Problem>{`We could not load the messages. ${explainBriefly(loadError)}`}</Problem>
                  <Button kind="secondary" label="Try again" onPress={load} />
                </View>
              ) : undefined
            }
          />
        </View>
        {open && match.unavailable ? (
          <View style={[styles.ended, { paddingBottom: bottom }]}>
            <Callout icon="leaf">{`${match.sub ? first : name} is not available right now. We can't share why. You can write again when that changes.`}</Callout>
          </View>
        ) : open ? (
          <Composer draft={draft} onDraft={setDraft} onSend={send} onWriting={setWriting} bottom={bottom} />
        ) : (
          <View style={[styles.ended, { paddingBottom: bottom }]}>
            <Callout icon="leaf">{`${whereItStands(match, now)}.${match.school ? ' Other schools can still find you.' : ''}`}</Callout>
            {match.sub && <Button label="Find someone else" onPress={() => router.navigate('/find')} />}
          </View>
        )}
      </KeyboardAvoidingView>
      <NextSheet match={match} now={now} open={explaining} onClose={() => setExplaining(false)} />
      <ChatMenu match={match} open={asking} onClose={() => setAsking(false)} />
    </View>
  );
}

/** How it started. */
function Beginning({ match, from }: { match: Match; from: string }): ReactElement {
  const asSchool = !!match.sub;
  return (
    <View style={styles.beginning}>
      <Text type="note" style={styles.center}>
        {match.asked
          ? asSchool ? `${from} asked to join your bench, for ${dayNames(match.days)}` : `You asked to join their bench, for ${dayNames(match.days)}`
          : match.known
          ? asSchool ? `You asked ${from} to join your bench` : `${from} asked you to join their bench`
          : asSchool ? `You asked ${from} to sub on ${dayNames(match.days)}` : `${from} asked you to sub on ${dayNames(match.days)}`}
      </Text>
      {!match.known && !match.asked && <Message from={asSchool ? 'You wrote' : `${from} wrote`}>{match.message}</Message>}
      <Text type="note" style={styles.center}>
        {`${asSchool === !!match.asked ? 'You' : from} said yes${match.answered_at ? ` on ${shortDay(new Date(match.answered_at))}` : ''}`}
      </Text>
    </View>
  );
}

function Round({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.round, pressed ? { transform: [{ translateY: 2 }] } : { boxShadow: `0 2px 0 ${Colors.line}` }]}>
      <Icon name={icon} size={21} color={Colors.leaf} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  screen: { flex: 1, backgroundColor: Colors.cream },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 4, paddingHorizontal: Gutter, paddingBottom: 10 },
  // Baloo sits high in its line.
  name: { paddingLeft: 4, paddingTop: 2 },
  where: { paddingLeft: 4 },
  round: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.line,
    borderRadius: 23,
    backgroundColor: Colors.white,
  },
  edge: { height: 1.5, backgroundColor: Colors.line },
  list: { width: '100%', maxWidth: MaxFormWidth, alignSelf: 'center', paddingHorizontal: Gutter, paddingVertical: 8 },
  problem: { gap: 10, paddingTop: 12 },
  beginning: { gap: 10, paddingTop: 12, paddingBottom: 4 },
  ended: { width: '100%', maxWidth: MaxFormWidth, alignSelf: 'center', gap: 12, paddingTop: 8, paddingHorizontal: Gutter },
});
