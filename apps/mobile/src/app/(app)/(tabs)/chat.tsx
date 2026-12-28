import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Sprout } from '@/components/art/step-marks';
import { EmptyResult } from '@/components/sub-result';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Problem } from '@/components/ui/notice';
import { Text } from '@/components/ui/text';
import { Colors, Gutter, MaxFormWidth, Radius } from '@/constants/theme';
import { lastWords } from '@/lib/chat';
import { explainBriefly } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { inOrder, isOpen, isYourTurn, lastMoved, otherName, whereItStands, type Match } from '@/lib/match';
import { useMatches } from '@/lib/matches';
import { report } from '@/lib/report';
import { useSession } from '@/lib/session';
import { useLargeText } from '@/lib/use-large-text';
import { useNow } from '@/lib/use-now';
import { agoWords } from '@/lib/when';

/** Every invite and chat, what needs an answer first. */
export default function ChatList() {
  const insets = useSafeAreaInsets();
  const { account } = useSession();
  const { matches, loadError, refresh } = useMatches();
  const [pulling, setPulling] = useState(false);
  const school = account?.profile.role === 'school';
  const now = useNow();
  const { open, over } = inOrder(matches ?? [], now);
  const sections = [
    { title: '', data: open },
    { title: 'Past', data: over },
  ].filter(({ data }) => data.length > 0);

  async function pull() {
    setPulling(true);
    try {
      await refresh();
    } catch (error) {
      report(error, 'looking for new invites');
    } finally {
      setPulling(false);
    }
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <SectionList
        sections={sections}
        keyExtractor={({ id }) => id}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={pulling} tintColor={Colors.leaf} colors={[Colors.leaf]} onRefresh={pull} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text type="title" style={styles.title}>
              Chat
            </Text>
            {!!loadError && (
              <>
                <Problem>{explainBriefly(loadError)}</Problem>
                <Button kind="secondary" label="Try again" busy={pulling} onPress={pull} />
              </>
            )}
          </View>
        }
        renderSectionHeader={({ section: { title } }) =>
          title ? (
            <Text type="note" style={styles.section} accessibilityRole="header">
              {title}
            </Text>
          ) : null
        }
        renderItem={({ item }) => <ChatRow match={item} now={now} />}
        ItemSeparatorComponent={Gap}
        ListEmptyComponent={
          matches ? (
            <View style={styles.empty}>
              <Sprout width={88} height={88} />
              <Text type="title" style={styles.center}>
                {school ? 'Nobody to talk to yet' : 'No invites yet'}
              </Text>
              <Text type="lead" color="muted" style={styles.center}>
                {school
                  ? 'When you invite a sub, you can follow it here.'
                  : 'Schools near you can find you now. When one wants you on their bench, it shows up here and we email you.'}
              </Text>
              {school ? (
                <Button label="Find subs" style={styles.wide} onPress={() => router.navigate('/find')} />
              ) : (
                <Button kind="secondary" label="See what schools see" style={styles.wide} onPress={() => router.push('/profile/view')} />
              )}
            </View>
          ) : loadError ? undefined : (
            <View style={styles.loading} accessible accessibilityLabel="Loading">
              <EmptyResult opacity={0.8} />
              <EmptyResult opacity={0.4} />
            </View>
          )
        }
      />
    </View>
  );
}

const Gap = () => <View style={styles.gap} />;

function ChatRow({ match, now }: { match: Match; now: number }) {
  const largeText = useLargeText();
  const name = otherName(match);
  const said = isOpen(match) ? lastWords(match) : null;
  const yours = isYourTurn(match, now);
  const when = agoWords(lastMoved(match), now);
  const line = whereItStands(match, now);
  const going = isOpen(match);
  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={() => router.push({ pathname: '/chat/[id]', params: { id: match.id } })}
      accessibilityRole="button"
      accessibilityLabel={[match.unseen && 'New', name, yours && 'Your turn', line, said, when].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.row, !going && styles.over, match.unseen && going && styles.unseen, pressed && styles.pressed]}>
      <View style={[styles.face, !going && styles.pale]}>
        {match.school ? (
          <Icon name="school" size={23} color={going ? Colors.waitInk : Colors.muted} />
        ) : (
          <Text type="big" style={styles.initial} maxFontSizeMultiplier={1.1}>
            {name.charAt(0).toUpperCase()}
          </Text>
        )}
      </View>
      <View style={styles.fill}>
        <View style={styles.line}>
          <Text type="strong" numberOfLines={largeText ? 2 : 1} style={styles.fill}>
            {name}
          </Text>
          {!largeText && <Text type="small">{when}</Text>}
        </View>
        <Text type={yours || match.unseen ? 'bodyBold' : 'body'} color={yours ? 'leaf' : match.unseen ? 'ink' : 'muted'} numberOfLines={2}>
          {line}
        </Text>
        {said && (
          <Text type={match.unseen ? 'bodyBold' : 'body'} color={match.unseen ? 'ink' : 'muted'} numberOfLines={1}>
            {said}
          </Text>
        )}
      </View>
      {match.unseen && <View style={styles.dot} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  screen: { flex: 1, backgroundColor: Colors.cream },
  list: { flexGrow: 1, width: '100%', maxWidth: MaxFormWidth, alignSelf: 'center', paddingHorizontal: Gutter, paddingBottom: 24 },
  header: { gap: 12, paddingTop: 8, paddingBottom: 14 },
  title: { fontSize: 30, lineHeight: 38 },
  section: { paddingTop: 22, paddingBottom: 10 },
  gap: { height: 11 },
  row: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1.5,
    borderColor: Colors.line,
    borderRadius: Radius.card,
    backgroundColor: Colors.white,
    boxShadow: `0 3px 0 ${Colors.lineShade}`,
  },
  unseen: { borderColor: Colors.mintEdge, backgroundColor: Colors.selected, boxShadow: `0 3px 0 ${Colors.mintEdge}` },
  over: { backgroundColor: 'transparent', boxShadow: 'none' },
  pressed: { transform: [{ translateY: 3 }], boxShadow: 'none' },
  face: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: Colors.sun },
  pale: { backgroundColor: Colors.idle },
  // Baloo sits high in its line, so this brings the letter to the middle.
  initial: { paddingTop: 5 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  dot: { width: 13, height: 13, borderRadius: 7, backgroundColor: Colors.danger },
  loading: { gap: 11 },
  empty: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 8, paddingBottom: 64 },
  center: { textAlign: 'center' },
  wide: { alignSelf: 'stretch', marginTop: 10 },
});
