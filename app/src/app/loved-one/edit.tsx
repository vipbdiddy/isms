import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Avatar } from '../../components/Avatar';
import { KeyboardScroll } from '../../components/KeyboardAware';
import { sharedWithLabel } from '../../components/LovedOneRow';
import { SharingPicker } from '../../components/SharingPicker';
import { Button, DangerButton, Empty, ErrorNote, Field, TextButton, styles } from '../../components/ui';
import { canSeeLovedOne } from '../../lib/advice';
import { findPossibleDuplicates } from '../../lib/duplicates';
import { pickPhoto, type PickedPhoto } from '../../lib/photos';
import { COMMUNITY_OWNER } from '../../lib/seed';
import { useStore } from '../../lib/store';
import { cardStyle, colors, space } from '../../lib/theme';
import type { LovedOne, Visibility } from '../../lib/types';

export default function EditLovedOne() {
  // `groupId`: adding someone from a group's page shares them with that group to start with.
  const { id, groupId } = useLocalSearchParams<{ id?: string; groupId?: string }>();
  const { getLovedOne, userId, loaded } = useStore();
  const existing = id ? getLovedOne(id) : undefined;
  // Opened from a link, or after the page reloaded, they may still be loading. The form starts from
  // what's saved, so it waits for them.
  if (id && !existing) return <Empty title={loaded ? 'We couldn’t find this person.' : 'Loading…'} />;
  if (!userId || (existing && existing.ownerId !== userId)) return null;
  return <LovedOneForm key={existing?.id ?? 'new'} existing={existing} forGroup={groupId} userId={userId} />;
}

function LovedOneForm({ existing, forGroup, userId }: { existing?: LovedOne; forGroup?: string; userId: string }) {
  const { addLovedOne, updateLovedOne, deleteLovedOne, lovedOnes, viewer } = useStore();

  const [name, setName] = useState(existing?.name ?? '');
  const [relationship, setRelationship] = useState(existing?.relationship ?? '');
  const [years, setYears] = useState(existing?.years ?? '');
  const [about, setAbout] = useState(existing?.about ?? '');
  const [obituary, setObituary] = useState(existing?.obituary ?? '');
  // undefined: keep the current photo; null: remove it; a PickedPhoto: replace it.
  const [photo, setPhoto] = useState<PickedPhoto | null>();
  const [visibility, setVisibility] = useState<Visibility>(existing?.visibility ?? (forGroup ? 'group' : 'private'));
  const [groupId, setGroupId] = useState<string | undefined>(existing?.groupId ?? forGroup);
  const [allowContributions, setAllowContributions] = useState(existing?.allowContributions !== false);
  const [allowRequests, setAllowRequests] = useState(existing?.allowRequests === true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  // People they've said "No, this is someone else" to.
  const [notThem, setNotThem] = useState<string[]>([]);

  // When adding someone new, look for them among the people already here that this person may see.
  const lookalikes = useMemo(
    () =>
      existing
        ? []
        : findPossibleDuplicates(
            { name, years, obituary },
            lovedOnes.filter(
              (l) => l.ownerId !== COMMUNITY_OWNER && !notThem.includes(l.id) && canSeeLovedOne(l, viewer),
            ),
          ),
    [existing, name, years, obituary, lovedOnes, notThem, viewer],
  );

  const photoUri = photo === null ? undefined : (photo?.previewUri ?? existing?.photoUri);

  const choosePhoto = async () => {
    try {
      const picked = await pickPhoto();
      if (picked) setPhoto(picked);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t add that photo.');
    }
  };

  const save = async () => {
    const fields = {
      name: name.trim(),
      relationship: relationship.trim(),
      years: years.trim() || undefined,
      about: about.trim() || undefined,
      obituary: obituary.trim() || undefined,
      visibility,
      groupId: visibility === 'group' ? groupId : undefined,
      allowContributions,
      // Only when it changed, so saving works the same on a database from before people could ask.
      ...(allowRequests !== (existing?.allowRequests === true) ? { allowRequests } : {}),
    };
    setSaving(true);
    setError(undefined);
    try {
      if (existing) {
        await updateLovedOne(existing.id, fields, photo);
        // Back to where they came from. Opened from a link, or after the page reloaded, there's nowhere to go
        // back to, so open their page rather than leave the form sitting there.
        if (router.canGoBack()) router.back();
        else router.replace({ pathname: '/loved-one/[id]', params: { id: existing.id } });
      } else {
        const created = await addLovedOne(fields, photo ?? undefined);
        router.replace({ pathname: '/loved-one/[id]', params: { id: created.id } });
      }
    } catch (e) {
      console.warn('Could not save loved one', e);
      setError('Couldn’t save. Check your connection and try again.');
      setSaving(false);
    }
  };

  return (
    <KeyboardScroll style={styles.screen} contentContainerStyle={styles.content}>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Pressable onPress={choosePhoto} accessibilityRole="button" accessibilityLabel="Choose a photo">
          <Avatar lovedOne={{ name: name || '?', photoUri }} size={112} />
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 16 }}>
          <Text style={{ color: colors.accent, fontWeight: '600' }} onPress={choosePhoto}>
            {photoUri ? 'Change photo' : 'Add a photo'}
          </Text>
          {photoUri ? (
            <Text style={{ color: colors.muted }} onPress={() => setPhoto(null)}>
              Remove
            </Text>
          ) : null}
        </View>
      </View>
      <Field label="Name" placeholder="What you called them — Grandma Jo, Pops…" value={name} onChangeText={setName} />
      <Field label="Relationship" placeholder="Grandmother, best friend, dad…" value={relationship} onChangeText={setRelationship} />
      <Field label="Years (optional)" placeholder="1950 – 2022" value={years} onChangeText={setYears} />
      <Field
        label="About them (optional)"
        placeholder="A line or two about who they were"
        value={about}
        onChangeText={setAbout}
        multiline
      />
      <Field
        label="Obituary (optional)"
        placeholder="Paste or write their obituary"
        value={obituary}
        onChangeText={setObituary}
        multiline
        style={{ minHeight: 160 }}
      />

      <SharingPicker
        visibility={visibility}
        groupId={groupId}
        onChange={(nextVisibility, nextGroup) => {
          setVisibility(nextVisibility);
          setGroupId(nextGroup);
        }}
      />
      {visibility !== 'private' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Let others add memories</Text>
            <Text style={styles.hint}>
              People who can see {name.trim() || 'them'} can add their own quotes and stories, with their name. You can
              remove anything they add.
            </Text>
          </View>
          <Switch
            value={allowContributions}
            onValueChange={setAllowContributions}
            trackColor={{ true: colors.accent, false: colors.border }}
            thumbColor={colors.card}
            accessibilityLabel="Let others add memories"
          />
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Let people who knew them ask to see this page</Text>
          <Text style={styles.hint}>
            Friends of {name.trim() || 'theirs'} you may not know can find them by name and ask, saying how they knew
            them. They see only their name, years and photo until you let them in. You decide who gets in, and you can
            change your mind.
          </Text>
        </View>
        <Switch
          value={allowRequests}
          onValueChange={setAllowRequests}
          trackColor={{ true: colors.accent, false: colors.border }}
          thumbColor={colors.card}
          accessibilityLabel="Let people who knew them ask to see this page"
        />
      </View>

      {lookalikes.length > 0 && (
        <LookalikeCard
          people={lookalikes}
          userId={userId}
          onOpen={(id) => router.replace({ pathname: '/loved-one/[id]', params: { id } })}
          onNotThem={() => setNotThem((ids) => [...ids, ...lookalikes.map((l) => l.id)])}
        />
      )}

      {error ? <ErrorNote message={error} /> : null}
      <Button
        title={saving ? 'Saving…' : existing ? 'Save' : 'Add'}
        onPress={save}
        disabled={!name.trim() || saving || (visibility === 'group' && !groupId)}
      />
      {existing && (
        <DangerButton
          title="Remove"
          message={`Remove ${existing.name}? This deletes them and every quote and story added for them, including any other people added.`}
          confirmTitle="Remove"
          onConfirm={async () => {
            try {
              await deleteLovedOne(existing.id);
              // Their page is gone too, so close everything opened over the tabs and show the Loved ones tab.
              // Opened from a link, or after the page reloaded, there may be no tabs underneath: then it opens them.
              router.dismissTo('/people');
            } catch (e) {
              console.warn('Could not remove loved one', e);
              setError('Couldn’t remove them. Check your connection and try again.');
            }
          }}
        />
      )}
    </KeyboardScroll>
  );
}

/** "Is this who you're looking for?": people already in Isms who look like the one being added. */
function LookalikeCard({
  people,
  userId,
  onOpen,
  onNotThem,
}: {
  people: LovedOne[];
  userId: string;
  onOpen: (id: string) => void;
  onNotThem: () => void;
}) {
  const { sharedBy } = useStore();
  const one = people.length === 1;
  return (
    <View style={local.card} accessibilityRole="alert">
      <Text style={local.title}>{one ? 'Is this who you’re looking for?' : 'Is one of these who you’re looking for?'}</Text>
      {people.map((person) => {
        const mine = person.ownerId === userId;
        return (
          <View key={person.id} style={local.person}>
            <Avatar lovedOne={person} size={48} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={local.name}>{person.name}</Text>
              {person.relationship || person.years ? (
                <Text style={styles.muted}>{[person.relationship, person.years].filter(Boolean).join(' · ')}</Text>
              ) : null}
              <Text style={local.whose}>
                {mine ? `You already added them · ${sharedWithLabel(person)}` : sharedBy(person.ownerId)}
              </Text>
              <TextButton
                title={
                  mine
                    ? 'Yes, open their page'
                    : person.allowContributions !== false
                      ? 'Yes, add your memories to their page'
                      : 'Yes, see their memories'
                }
                onPress={() => onOpen(person.id)}
              />
            </View>
          </View>
        );
      })}
      <Button title={one ? 'No, this is someone else' : 'No, none of these'} variant="secondary" onPress={onNotThem} />
    </View>
  );
}

const local = StyleSheet.create({
  card: { ...cardStyle, padding: space.lg, gap: space.md, borderColor: colors.accent, borderWidth: 2 },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  person: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  name: { fontSize: 16, fontWeight: '600', color: colors.ink },
  whose: { fontSize: 13, color: colors.accent, fontWeight: '500' },
});
