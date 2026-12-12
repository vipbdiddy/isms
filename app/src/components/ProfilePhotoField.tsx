import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { pickPhoto, PROFILE_PHOTO_LONGEST } from '../lib/photos';
import { useStore } from '../lib/store';
import { colors, space } from '../lib/theme';
import { Avatar } from './Avatar';
import { ErrorNote, TextButton, styles } from './ui';

/** Your own photo, which shows with your name: add one, change it, or take it off. */
export function ProfilePhotoField() {
  const { profile, setMyPhoto } = useStore();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  if (!profile) return null;
  const hasPhoto = !!profile.photoPath;

  const save = async (change: () => Promise<void>) => {
    setError(undefined);
    try {
      await change();
    } catch (e) {
      console.warn('Could not save your photo', e);
      // A photo that can't be used says so itself; anything else is most likely the connection.
      setError(
        e instanceof Error && e.message.startsWith('Couldn’t use')
          ? e.message
          : 'Couldn’t save your photo. Check your connection and try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  const choose = () =>
    save(async () => {
      const picked = await pickPhoto(PROFILE_PHOTO_LONGEST);
      if (!picked) return;
      setSaving(true);
      await setMyPhoto(picked);
    });

  const remove = () =>
    save(async () => {
      setSaving(true);
      await setMyPhoto(null);
    });

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <Pressable
        onPress={saving ? undefined : choose}
        accessibilityRole="button"
        accessibilityLabel={hasPhoto ? 'Change your photo' : 'Add a photo of you'}>
        <Avatar lovedOne={{ name: profile.displayName || '?', photoUri: profile.photoUri }} size={72} />
      </Pressable>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.label}>Your photo</Text>
        <Text style={styles.hint}>
          It shows with your name, to the people who see your name. If you let people find you, they see it when they
          search for you too.
        </Text>
        {saving ? (
          <Text style={[styles.muted, { paddingVertical: space.xs }]}>Saving…</Text>
        ) : (
          <View style={{ flexDirection: 'row', gap: space.lg }}>
            <TextButton title={hasPhoto ? 'Change photo' : 'Add a photo'} onPress={choose} />
            {hasPhoto ? <TextButton title="Remove" color={colors.muted} onPress={remove} /> : null}
          </View>
        )}
        {error ? <ErrorNote message={error} /> : null}
      </View>
    </View>
  );
}
