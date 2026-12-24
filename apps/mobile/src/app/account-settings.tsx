import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Icon, Icons } from '@/components/icon';
import { Button, ErrorText, Field, KeyboardDoneBar, Txt } from '@/components/primitives';
import { Sheet, SheetFooter, SheetScrollView, useSheet } from '@/components/sheet';
import { useToast } from '@/components/toast';
import { Colors, Space } from '@/constants/theme';
import { invalidate, useApi } from '@/hooks/use-api';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { haptic } from '@/lib/haptics';
import type { User } from '@/lib/types';

/** Same rules as the API: lowercase letters, digits and dashes. */
const cleanSlug = (v: string) => v.toLowerCase().replace(/[^a-z0-9-]/g, '');

type SlugState = 'idle' | 'checking' | 'available' | 'taken';

/** Name, public link (pseudo) and bio: the profile fields of the website's settings page. */
function AccountSettingsContent() {
  const toast = useToast();
  const { close } = useSheet();
  const { user: cached, updateUser } = useAuth();
  const { data } = useApi<User>('/api/profile');
  const profile = data ?? cached;

  const [name, setName] = useState(profile?.name ?? '');
  const [slug, setSlug] = useState(profile?.slug ?? '');
  const [bio, setBio] = useState(profile?.description ?? '');
  // The full profile may arrive after the sheet opened (the cached user has no bio): fill in once.
  const [synced, setSynced] = useState(!!data);
  if (!synced && data) {
    setSynced(true);
    setName(data.name ?? '');
    setSlug(data.slug ?? '');
    setBio(data.description ?? '');
  }

  const slugChanged = slug !== (profile?.slug ?? '');
  // Last answer of the availability check; the state shown is derived from it.
  const [checked, setChecked] = useState<{ slug: string; available: boolean } | null>(null);
  const needsCheck = slugChanged && slug.length >= 3;
  const slugState: SlugState = !needsCheck ? 'idle' : checked?.slug !== slug ? 'checking' : checked.available ? 'available' : 'taken';
  useEffect(() => {
    if (!needsCheck) return;
    const timer = setTimeout(() => {
      api<{ available: boolean }>(`/api/profile/check-slug?slug=${encodeURIComponent(slug)}`)
        .then((r) => setChecked({ slug, available: r.available }))
        .catch(() => setChecked({ slug, available: true })); // offline: the save will tell
    }, 400);
    return () => clearTimeout(timer);
  }, [slug, needsCheck]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = name !== (profile?.name ?? '') || slugChanged || bio !== (profile?.description ?? '');
  const slugInvalid = slugChanged && (slug.length < 3 || slugState === 'taken');

  async function save() {
    if (slugInvalid) return setError(slug.length < 3 ? 'Le pseudo doit faire au moins 3 caractères.' : 'Ce pseudo est déjà pris.');
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, unknown> = { name: name.trim(), description: bio.trim() };
      if (slugChanged) body.slug = slug;
      const updated = await api<User>('/api/profile', { method: 'PATCH', body });
      updateUser({ name: updated.name, slug: updated.slug, description: updated.description });
      invalidate('/api/profile');
      haptic.success();
      toast('Profil mis à jour');
      close();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  const slugHint =
    slugState === 'checking' ? (
      <ActivityIndicator size="small" color={Colors.text3} style={styles.fieldIcon} />
    ) : slugState === 'available' ? (
      <View style={styles.fieldIcon}>
        <Icon name={Icons.check} size={14} color={Colors.success} />
      </View>
    ) : slugState === 'taken' ? (
      <View style={styles.fieldIcon}>
        <Icon name={Icons.close} size={13} color={Colors.danger} />
      </View>
    ) : null;

  return (
    <>
      <KeyboardDoneBar />
      <SheetScrollView alwaysBounceVertical={false} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={{ gap: Space.xs }}>
          <Txt variant="title2">Paramètres du compte</Txt>
          <Txt variant="subhead" color="text2">
            Ce que vos proches voient sur votre profil.
          </Txt>
        </View>

        <Field label="Nom" value={name} onChangeText={setName} placeholder="Votre nom" autoComplete="name" textContentType="name" maxLength={50} />

        <View style={{ gap: Space.sm }}>
          <Field
            label="Pseudo"
            value={slug}
            onChangeText={(v) => {
              setSlug(cleanSlug(v));
              setError(null);
            }}
            placeholder="votre-pseudo"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={30}
            right={slugHint}
          />
          <Txt variant="footnote" color={slugState === 'taken' ? 'danger' : 'text3'}>
            {slugState === 'taken' ? 'Ce pseudo est déjà pris.' : `Votre profil : envly.fr/u/${slug || 'votre-pseudo'}`}
          </Txt>
        </View>

        <Field label="Bio" value={bio} onChangeText={setBio} placeholder="Une courte bio" multiline maxLength={300} />
      </SheetScrollView>
      <SheetFooter>
        <ErrorText message={error} />
        <Button title="Enregistrer" onPress={() => void save()} loading={saving} disabled={!changed || slugInvalid || slugState === 'checking'} />
      </SheetFooter>
    </>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: Space.xl, paddingTop: Space.md, paddingBottom: Space.md, gap: Space.xl },
  fieldIcon: { width: 22, alignItems: 'center', justifyContent: 'center' },
});

export default function AccountSettingsScreen() {
  return (
    <Sheet>
      <AccountSettingsContent />
    </Sheet>
  );
}
