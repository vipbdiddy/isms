import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { RequestRow } from '../components/AccessRequests';
import { Avatar } from '../components/Avatar';
import { openGroup, openPerson } from '../components/SharedBy';
import { Button, Empty, ErrorNote, styles } from '../components/ui';
import type { ActivityItem, ActivityLink } from '../lib/activity';
import { useStore } from '../lib/store';
import { cardStyle, colors, space } from '../lib/theme';
import { timeAgo } from '../lib/time';

/** Where tapping something in your activity goes. */
function open(link: ActivityLink) {
  switch (link.to) {
    case 'ism':
      return router.push({ pathname: '/ism/[id]', params: { id: link.id } });
    case 'loved-one':
      return router.push({ pathname: '/loved-one/[id]', params: { id: link.id } });
    case 'loved-one-comments':
      return router.push({ pathname: '/loved-one/comments', params: { id: link.id } });
    case 'person':
      return openPerson(link.id);
    case 'group':
      return openGroup(link.id);
    case 'review':
      return router.push('/review');
  }
}

/** Your activity: what waits for your answer, then what happened lately, newest first. */
export default function ActivityScreen() {
  const { userId, activity, activitySeenAt, markActivitySeen, getLovedOne, loading, refresh } = useStore();
  // What's newer than when you last looked stands out, until you leave.
  const [seenBefore] = useState(activitySeenAt);
  const mark = useRef(markActivitySeen);
  mark.current = markActivitySeen;
  useFocusEffect(
    useCallback(() => {
      mark.current();
      // And again on the way out, so what came in while you were here doesn't count as new.
      return () => {
        mark.current();
      };
    }, []),
  );

  if (!userId) {
    return (
      <Empty title="Sign in to see who’s commented on, liked or added to your memories.">
        <Button title="Sign in or create an account" onPress={() => router.push('/account')} />
      </Empty>
    );
  }

  const { waiting, recent } = activity;
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={colors.accent} />}>
      {waiting.length > 0 ? (
        <>
          <Text style={styles.subheading}>Waiting for you</Text>
          {waiting.map((item) =>
            item.answer?.type === 'request' ? (
              <RequestRow
                key={item.key}
                request={item.answer.request}
                lovedOneName={getLovedOne(item.answer.request.lovedOneId)?.name ?? 'them'}
                showWhose
              />
            ) : (
              <ActivityRow key={item.key} item={item} />
            ),
          )}
        </>
      ) : null}

      <Text style={styles.subheading}>Lately</Text>
      {recent.length === 0 ? (
        <Text style={styles.muted}>
          Nothing yet. When someone comments on, likes or adds to your memories, you’ll see it here.
        </Text>
      ) : (
        recent.map((item) => <ActivityRow key={item.key} item={item} isNew={item.at > seenBefore} />)
      )}
    </ScrollView>
  );
}

/** One thing that happened, or that waits for your answer; tapping it opens what it's about. */
function ActivityRow({ item, isNew = false }: { item: ActivityItem; isNew?: boolean }) {
  const { photoOf, nameOf, getLovedOne, answerFriendRequest, answerGroupInvite } = useStore();
  const lovedOne = item.lovedOneId ? getLovedOne(item.lovedOneId) : undefined;
  const { link, answer } = item;
  return (
    <View style={[local.card, isNew && local.new]}>
      <Pressable
        style={({ pressed }) => [local.top, pressed && link && { opacity: 0.8 }]}
        onPress={link ? () => open(link) : undefined}
        accessibilityRole={link ? 'link' : undefined}
        accessibilityLabel={`${isNew ? 'New: ' : ''}${item.text}. ${timeAgo(item.at)}`}>
        {item.personId ? (
          <Avatar lovedOne={{ name: nameOf(item.personId) || '?', photoUri: photoOf(item.personId) }} size={44} />
        ) : lovedOne ? (
          <Avatar lovedOne={lovedOne} size={44} />
        ) : (
          <View style={local.icon}>
            <Ionicons name="shield-checkmark-outline" size={22} color={colors.accent} />
          </View>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[local.text, isNew && { fontWeight: '600' }]}>{item.text}</Text>
          {item.quote ? (
            <Text style={local.quote} numberOfLines={3}>
              “{item.quote}”
            </Text>
          ) : null}
          <View style={local.when}>
            {isNew ? <View style={local.dot} /> : null}
            <Text style={styles.hint}>{timeAgo(item.at)}</Text>
          </View>
        </View>
      </Pressable>
      {answer?.type === 'friend' ? (
        <Answer no="Decline" yes="Accept" onAnswer={(yes) => answerFriendRequest(answer.personId, yes)} />
      ) : answer?.type === 'group' ? (
        <Answer no="No thanks" yes="Join" onAnswer={(yes) => answerGroupInvite(answer.groupId, yes)} />
      ) : null}
    </View>
  );
}

/** Yes or no to a friend request or a group invitation. */
function Answer({ no, yes, onAnswer }: { no: string; yes: string; onAnswer: (yes: boolean) => Promise<void> }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const answer = async (accept: boolean) => {
    setSaving(true);
    setError(undefined);
    try {
      await onAnswer(accept);
    } catch (e) {
      console.warn('Could not answer', e);
      setError('Couldn’t save your answer. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <View style={local.row}>
        <View style={{ flex: 1 }}>
          <Button title={no} variant="secondary" onPress={() => answer(false)} disabled={saving} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title={saving ? 'Saving…' : yes} onPress={() => answer(true)} disabled={saving} />
        </View>
      </View>
      {error ? <ErrorNote message={error} /> : null}
    </>
  );
}

const local = StyleSheet.create({
  card: { ...cardStyle, padding: space.md, gap: space.sm },
  new: { borderColor: colors.accent },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontSize: 16, lineHeight: 22, color: colors.ink },
  quote: { fontSize: 15, lineHeight: 21, color: colors.muted, fontStyle: 'italic' },
  when: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  row: { flexDirection: 'row', gap: space.sm },
});
