import Constants from 'expo-constants';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Icons, type IconName } from '@/components/icon';
import { NavBar } from '@/components/nav-bar';
import { TAB_BAR_SPACE } from '@/components/tab-bar';
import { Avatar, Divider, Txt } from '@/components/primitives';
import { useToast } from '@/components/toast';
import { Colors, Radius, Space } from '@/constants/theme';
import { invalidate, useApi } from '@/hooks/use-api';
import { confirm } from '@/lib/actions';
import { API_URL, api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AFFILIATE_DISCLOSURE } from '@/lib/affiliate-disclosure';
import { formatBirthday } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { openOptions } from '@/lib/options';
import { pickAndUploadImage } from '@/lib/pick-image';
import { shareMyProfile } from '@/lib/social';
import type { User } from '@/lib/types';

const openWeb = (path: string) =>
  WebBrowser.openBrowserAsync(`${API_URL}${path}`, {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
    toolbarColor: Colors.bg,
    controlsColor: Colors.text,
  });

export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const { user: cached, signOut, updateUser } = useAuth();
  const { data, mutate } = useApi<User>('/api/profile');
  const { data: stats } = useApi<{ followersCount: number; followingCount: number }>('/api/follows/me?tab=stats');
  const user = data ?? cached;
  const toast = useToast();
  const [savingPhoto, setSavingPhoto] = useState(false);

  async function savePhoto(image: string | null) {
    await api('/api/profile', { method: 'PATCH', body: { image: image ?? '' } });
    if (data) mutate({ ...data, image });
    updateUser({ image });
    invalidate('/api/profile');
    haptic.success();
  }

  /** Pick a photo and frame it in the system cropper (square → the circle), or remove the current one. */
  async function changePhoto() {
    setSavingPhoto(true);
    try {
      const url = await pickAndUploadImage({ square: true });
      if (url) {
        await savePhoto(url);
        toast('Photo de profil mise à jour');
      }
    } catch (e) {
      Alert.alert('Erreur', errorMessage(e));
    } finally {
      setSavingPhoto(false);
    }
  }

  function editPhoto() {
    if (!user?.image) return void changePhoto();
    openOptions('Photo de profil', [
      // Wait for the options sheet to be gone: iOS won't present the picker over a closing modal.
      { label: 'Choisir une nouvelle photo', onPress: () => setTimeout(() => void changePhoto(), 450) },
      {
        label: 'Supprimer la photo',
        destructive: true,
        onPress: () =>
          void savePhoto(null)
            .then(() => toast('Photo supprimée'))
            .catch((e) => Alert.alert('Erreur', errorMessage(e))),
      },
    ]);
  }

  async function logout() {
    if (await confirm('Se déconnecter ?', 'Vous pourrez vous reconnecter à tout moment.', 'Se déconnecter', false)) await signOut();
  }

  return (
    <View style={{ flex: 1, backgroundColor: Colors.bg }}>
      <NavBar back={false} title="Profil" />
      <ScrollView
        style={{ backgroundColor: Colors.bg }}
        contentContainerStyle={{ paddingTop: Space.lg, paddingBottom: insets.bottom + TAB_BAR_SPACE, gap: Space.xxl }}>
        <View style={styles.identity}>
          <Pressable
            onPress={editPhoto}
            disabled={savingPhoto}
            accessibilityRole="button"
            accessibilityLabel="Changer la photo de profil"
            style={({ pressed }) => pressed && { opacity: 0.7 }}>
            <Avatar uri={user?.image} name={user?.name} size={56} />
            <View style={styles.photoBadge}>
              {savingPhoto ? <ActivityIndicator size="small" color={Colors.text} /> : <Icon name={Icons.photo} size={12} color={Colors.text} />}
            </View>
          </Pressable>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="headline">{user?.name ?? ''}</Txt>
            {!!user?.description && (
              <Txt variant="footnote" color="text2" numberOfLines={2}>
                {user.description}
              </Txt>
            )}
            {stats && (
              <Txt variant="footnote" color="text3">
                <Txt variant="footnote" color="text2" onPress={() => router.push({ pathname: '/followers', params: { tab: 'following' } })}>
                  {stats.followingCount} abonnements
                </Txt>
                {' · '}
                <Txt variant="footnote" color="text2" onPress={() => router.push({ pathname: '/followers', params: { tab: 'followers' } })}>
                  {stats.followersCount} abonnés
                </Txt>
              </Txt>
            )}
            <Txt variant="micro" color="text3" numberOfLines={1}>
              {user?.email}
            </Txt>
          </View>
        </View>

        <Section>
          <Row icon={Icons.share} label="Partager mon profil" onPress={() => void shareMyProfile(user?.slug)} />
          <Row
            icon={Icons.calendar}
            label={user?.birthday ? `Anniversaire · ${formatBirthday(user.birthday)}` : 'Ajouter mon anniversaire'}
            onPress={() => router.push('/birthday')}
          />
        </Section>

        <Section>
          <Row icon={Icons.gear} label="Paramètres du compte" onPress={() => router.push('/account-settings')} />
          <Row icon={Icons.hand} label="Utilisateurs bloqués" onPress={() => router.push('/blocked')} />
          {/* Import reads a file: done on the website (no file picker in the app yet). */}
          <Row icon={Icons.importFile} label="Importer depuis Listy" onPress={() => void openWeb('/settings#donnees')} />
          <Row icon={Icons.download} label="Exporter mes listes" onPress={() => router.push('/export')} />
          <Row icon={Icons.envelope} label="Aide et contact" onPress={() => void openWeb('/support')} />
          <Row icon={Icons.hand} label="Confidentialité" onPress={() => void openWeb('/privacy.html')} />
          <Row icon={Icons.hand} label="Conditions et mentions légales" onPress={() => void openWeb('/conditions')} />
        </Section>

        <Section>
          <Row icon={Icons.logout} label="Se déconnecter" onPress={logout} chevron={false} />
        </Section>

        <View style={{ alignItems: 'center', gap: Space.md, paddingTop: Space.x3 }}>
          <Txt variant="micro" color="text3" center>
            Envly {Constants.expoConfig?.version}
          </Txt>
          <Txt variant="micro" color="text3" center style={{ maxWidth: 320 }}>
            {AFFILIATE_DISCLOSURE}
          </Txt>
          {/* Deliberately away from "Se déconnecter", and it opens a screen, not a one-tap confirm. */}
          <Pressable onPress={() => router.push('/delete-account')} hitSlop={8} accessibilityRole="button">
            <Txt variant="footnote" color="text3" style={{ textDecorationLine: 'underline' }}>
              Supprimer mon compte
            </Txt>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

function Section({ children }: { children: React.ReactNode }) {
  const items = (Array.isArray(children) ? children : [children]).filter(Boolean);
  return (
    <View style={styles.section}>
      {items.map((child, i) => (
        <View key={i}>
          {i > 0 && <Divider style={{ marginLeft: 50 }} />}
          {child}
        </View>
      ))}
    </View>
  );
}

function Row({
  icon,
  label,
  onPress,
  danger,
  chevron = true,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  danger?: boolean;
  chevron?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: Colors.elevated }]}>
      <Icon name={icon} size={18} color={danger ? Colors.danger : Colors.text2} />
      <Txt variant="bodyMedium" style={{ flex: 1, color: danger ? Colors.danger : Colors.text }}>
        {label}
      </Txt>
      {chevron && <Icon name={Icons.chevronRight} size={13} color={Colors.text3} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  photoBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identity: { flexDirection: 'row', alignItems: 'center', gap: Space.lg, marginHorizontal: Space.lg },
  section: {
    marginHorizontal: Space.lg,
    backgroundColor: Colors.card,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.lg, paddingHorizontal: Space.lg, height: 52 },
});
