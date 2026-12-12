import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { AskToSee } from '../components/AskToSee';
import { KeyboardScroll } from '../components/KeyboardAware';
import { Button, Empty, ErrorNote, styles } from '../components/ui';
import { useStore } from '../lib/store';
import { colors, radius, space } from '../lib/theme';
import type { AskableLovedOne } from '../lib/types';

/** Wait this long after the last letter typed before searching. */
const SEARCH_DELAY_MS = 300;

/**
 * "Find someone you knew": loved ones whose families let people who knew them ask to see their page,
 * found by name, and the way to ask.
 */
export default function FindScreen() {
  const { userId, findLovedOnes } = useStore();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AskableLovedOne[]>();
  const [error, setError] = useState<string>();
  const latestSearch = useRef(0);
  // Searched once for each name typed, not again whenever anything else changes.
  const search = useRef(findLovedOnes);
  search.current = findLovedOnes;

  const term = query.trim();
  useEffect(() => {
    const current = ++latestSearch.current;
    if (term.length < 2) {
      setResults(undefined);
      return;
    }
    const timer = setTimeout(() => {
      search.current(term).then(
        (found) => current === latestSearch.current && setResults(found),
        (e) => {
          console.warn('Could not search', e);
          if (current === latestSearch.current) setError('Couldn’t search. Check your connection and try again.');
        },
      );
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [term]);

  if (!userId) {
    return (
      <Empty title="Sign in to find someone you knew and ask to see their page.">
        <Button title="Sign in or create an account" onPress={() => router.push('/account')} />
      </Empty>
    );
  }

  return (
    <KeyboardScroll style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.body}>
        Knew someone, but not their family? If their family lets people ask, you can find them here and ask to see the
        memories on their page.
      </Text>
      <View style={local.search}>
        <Ionicons name="search" size={20} color={colors.muted} />
        <TextInput
          style={local.searchInput}
          placeholder="Their name"
          placeholderTextColor={colors.muted}
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setError(undefined);
          }}
          autoCorrect={false}
          autoComplete="off"
          autoFocus
          returnKeyType="search"
          accessibilityLabel="Their name"
        />
        {query ? (
          <Ionicons name="close-circle" size={20} color={colors.muted} onPress={() => setQuery('')} accessibilityLabel="Clear" />
        ) : null}
      </View>
      {error ? <ErrorNote message={error} /> : null}
      {results === undefined ? (
        <Text style={styles.muted}>
          Only people whose families have chosen to let others ask show up here. You’ll see their name, years and photo.
        </Text>
      ) : results.length === 0 ? (
        <Text style={styles.muted}>
          No one called “{term}” whose family lets people ask. Their family may not have added them, or may keep their
          page to people they know.
        </Text>
      ) : (
        results.map((lovedOne) => <AskToSee key={lovedOne.id} lovedOne={lovedOne} />)
      )}
    </KeyboardScroll>
  );
}

const local = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
  },
  searchInput: { flex: 1, fontSize: 16, color: colors.ink, paddingVertical: 12 },
});
