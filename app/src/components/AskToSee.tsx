import { router } from 'expo-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useStore } from '../lib/store';
import { cardStyle, colors, space } from '../lib/theme';
import type { Access, AskableLovedOne } from '../lib/types';
import { Avatar } from './Avatar';
import { NameField } from './NameField';
import { Button, ErrorNote, Field, styles } from './ui';

/** The longest "how I knew them" the database accepts. */
const MAX_NOTE = 500;

const firstName = (name: string) => name.trim().split(/\s+/)[0] || 'them';

export const openLovedOne = (id: string) => router.push({ pathname: '/loved-one/[id]', params: { id } });

/** What to say once you've asked, or when you already can see their page. */
function standing(access: Access, first: string) {
  switch (access) {
    case 'asked':
      return `You asked to see ${first}’s page. Their family will decide, and if they let you in, ${first} will show up in your Loved ones.`;
    case 'allowed':
      return `${first}’s family let you in. You can see their page.`;
    case 'shared':
      return `${first}’s page is shared with you.`;
    default:
      return undefined;
  }
}

/**
 * A loved one whose family lets people who knew them ask to see their page: who they are, and either
 * a few words on how you knew them and "Ask to see their page", or how you stand. With `open`, the
 * form starts open (otherwise "Ask to see their page" opens it).
 */
export function AskToSee({ lovedOne, open: startOpen = false }: { lovedOne: AskableLovedOne; open?: boolean }) {
  const { askToSee, profile } = useStore();
  const [access, setAccess] = useState<Access>(lovedOne.access);
  const [open, setOpen] = useState(startOpen);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();
  const first = firstName(lovedOne.name);
  const needName = !profile?.displayName.trim();
  const said = standing(access, first);

  const ask = async () => {
    setSending(true);
    setError(undefined);
    setMessage(undefined);
    try {
      const { result } = await askToSee(lovedOne.id, note.trim());
      switch (result) {
        case 'asked':
        case 'allowed':
        case 'shared':
          setAccess(result);
          break;
        case 'need_note':
          setMessage(`Say a few words about how you knew ${first}.`);
          break;
        case 'need_name':
          setMessage('Add your name first, so their family knows who’s asking.');
          break;
        case 'too_many':
          setMessage('You’ve asked to see a lot of pages today. Try again tomorrow.');
          break;
        default:
          setMessage(`${first}’s family isn’t taking requests right now.`);
      }
    } catch (e) {
      console.warn('Could not ask', e);
      setError('Couldn’t send it. Check your connection and try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={local.card}>
      <Pressable
        style={local.who}
        onPress={access === 'allowed' || access === 'shared' ? () => openLovedOne(lovedOne.id) : undefined}
        accessibilityRole={access === 'allowed' || access === 'shared' ? 'link' : undefined}>
        <Avatar lovedOne={lovedOne} size={56} />
        <View style={{ flex: 1 }}>
          <Text style={local.name}>{lovedOne.name}</Text>
          {lovedOne.years ? <Text style={styles.muted}>{lovedOne.years}</Text> : null}
        </View>
      </Pressable>

      {said ? (
        <>
          <Text style={[styles.body, access === 'asked' && { color: colors.sage }]} accessibilityRole="alert">
            {said}
          </Text>
          {access === 'allowed' || access === 'shared' ? (
            <Button title="Open their page" variant="secondary" onPress={() => openLovedOne(lovedOne.id)} />
          ) : null}
        </>
      ) : !open ? (
        <Button title="Ask to see their page" icon="hand-left-outline" onPress={() => setOpen(true)} />
      ) : needName ? (
        <>
          <Text style={styles.body}>First, what should {first}’s family call you?</Text>
          <NameField label="Your name" />
        </>
      ) : (
        <>
          <Field
            label={`How did you know ${first}?`}
            placeholder="We worked together at the mill for twenty years…"
            hint={`${first}’s family sees your name, your photo and what you write here, and decides whether to let you in.`}
            value={note}
            onChangeText={setNote}
            maxLength={MAX_NOTE}
            multiline
          />
          {message ? <Text style={styles.body}>{message}</Text> : null}
          {error ? <ErrorNote message={error} /> : null}
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            {startOpen ? null : (
              <View style={{ flex: 1 }}>
                <Button title="Cancel" variant="secondary" onPress={() => setOpen(false)} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Button title={sending ? 'Sending…' : 'Ask to see their page'} onPress={ask} disabled={!note.trim() || sending} />
            </View>
          </View>
        </>
      )}
    </View>
  );
}

/**
 * For a loved one's page you can't see (or see only through a quote or story): when their family lets
 * people who knew them ask, the way to ask, after `intro` if you haven't asked yet. Otherwise
 * `fallback`, and `loading` while it's being looked up (both nothing unless given).
 */
export function AskToSeeById({
  id,
  intro,
  fallback = null,
  loading = null,
}: {
  id: string;
  intro?: string;
  fallback?: ReactNode;
  loading?: ReactNode;
}) {
  const { lovedOneToAsk, userId } = useStore();
  const [found, setFound] = useState<AskableLovedOne | null>();
  // Looked up once for each loved one and person, not again whenever anything else changes.
  const lookUp = useRef(lovedOneToAsk);
  lookUp.current = lovedOneToAsk;

  useEffect(() => {
    let current = true;
    setFound(undefined);
    if (!userId) return;
    lookUp.current(id).then(
      (result) => current && setFound(result ?? null),
      (e) => {
        console.warn('Could not look them up', e);
        if (current) setFound(null);
      },
    );
    return () => {
      current = false;
    };
  }, [id, userId]);

  if (!userId || found === null) return fallback;
  if (!found) return loading;
  return (
    <View style={{ gap: space.sm }}>
      {intro && found.access === 'none' ? <Text style={styles.body}>{intro}</Text> : null}
      <AskToSee lovedOne={found} />
    </View>
  );
}

/** "Find someone you knew": the way in, from the Loved ones tab. */
export function FindSomeoneButton() {
  return <Button title="Find someone you knew" icon="search-outline" variant="secondary" onPress={() => router.push('/find')} />;
}

const local = StyleSheet.create({
  card: { ...cardStyle, padding: space.md, gap: space.md },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  name: { fontSize: 17, fontWeight: '600', color: colors.ink },
});
