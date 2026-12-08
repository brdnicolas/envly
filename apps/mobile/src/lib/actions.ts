import { File, Paths } from 'expo-file-system';
import { ActionSheetIOS, Alert, Linking, Platform, Share } from 'react-native';

import { invalidate } from '@/hooks/use-api';
import { API_URL, api, authHeaders, errorMessage, privateCollectionUrl, productLink, publicCollectionUrl } from '@/lib/api';
import { haptic } from '@/lib/haptics';
import { openOptions } from '@/lib/options';

/**
 * Share a link so it is copied/sent exactly once: on iOS passing both a message containing the link and
 * `url` produces two links (e.g. "Copier" copies both). iOS gets `url` (rich preview), Android the text.
 */
export function shareLink(url: string, text?: string) {
  if (Platform.OS === 'ios') return Share.share(text ? { message: `${text} ${url}` } : { url });
  return Share.share({ message: text ? `${text} ${url}` : url });
}

/** Native alert on iOS, the house bottom sheet on Android (the Material dialog looks out of place). */
export function confirm(title: string, message: string, confirmLabel: string, destructive = true, cancelLabel = 'Annuler'): Promise<boolean> {
  return new Promise((resolve) => {
    haptic.warning();
    if (Platform.OS === 'android') {
      openOptions(title, [{ label: confirmLabel, destructive, onPress: () => resolve(true) }], {
        message: message || undefined,
        cancelLabel,
        onCancel: () => resolve(false),
      });
      return;
    }
    Alert.alert(title, message, [
      { text: cancelLabel, style: 'cancel', onPress: () => resolve(false) },
      { text: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ]);
  });
}

export type SheetOption = { label: string; destructive?: boolean; onPress: () => void };

/** Native action sheet on iOS, the house bottom sheet on Android. */
export function actionSheet(title: string | undefined, options: SheetOption[]) {
  if (Platform.OS === 'ios') {
    const destructiveIndex = options.findIndex((o) => o.destructive);
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        options: [...options.map((o) => o.label), 'Annuler'],
        cancelButtonIndex: options.length,
        destructiveButtonIndex: destructiveIndex >= 0 ? destructiveIndex : undefined,
      },
      (i) => options[i]?.onPress()
    );
  } else {
    openOptions(title, options);
  }
}

export function openProduct(url: string) {
  void Linking.openURL(productLink(url));
}

export async function setCollectionPublic(id: string, isPublic: boolean) {
  await api(`/api/collections/${id}`, { method: 'PATCH', body: { isPublic } });
  invalidate('/api/collections');
  haptic.success();
}

export async function deleteCollection(id: string) {
  await api(`/api/collections/${id}`, { method: 'DELETE' });
  invalidate('/api/collections');
  haptic.success();
}

/** Private list: turn its secret link on ("on" keeps an existing one), replace it ("reset") or turn it off. */
export async function setShareLink(id: string, action: 'on' | 'reset' | 'off') {
  const { shareKey } = await api<{ shareKey: string | null }>(`/api/collections/${id}`, { method: 'PATCH', body: { shareLink: action } });
  invalidate('/api/collections');
  haptic.success();
  return shareKey;
}

type ShareResult = { isPublic?: boolean; shareKey?: string | null } | null;

/**
 * Shares a list. A private one is shared either by its secret link (it stays private: off the profile,
 * visible to whoever has the link) or by making it public. Returns what changed on the list.
 */
export async function shareCollection(
  c: { id: string; name: string; slug: string; isPublic: boolean; shareKey?: string | null },
  canPublish: boolean
): Promise<ShareResult> {
  if (c.isPublic) {
    await shareLink(publicCollectionUrl(c.slug));
    return null;
  }
  if (!canPublish) {
    Alert.alert('Collection privée', 'Seul le propriétaire peut partager cette collection.');
    return null;
  }
  const choice = await new Promise<'link' | 'public' | null>((resolve) =>
    openOptions(
      'Partager cette collection',
      [
        { label: 'Partager un lien privé', onPress: () => resolve('link') },
        { label: 'Rendre publique et partager', onPress: () => resolve('public') },
      ],
      {
        message:
          'Lien privé : la liste reste privée (absente de votre profil), mais toute personne qui a le lien peut la voir et réserver, même sans compte.',
        onCancel: () => resolve(null),
      }
    )
  );
  try {
    if (choice === 'link') {
      const shareKey = await setShareLink(c.id, 'on');
      if (shareKey) await shareLink(privateCollectionUrl(c.slug, shareKey));
      return { shareKey };
    }
    if (choice === 'public') {
      await setCollectionPublic(c.id, true);
      await shareLink(publicCollectionUrl(c.slug));
      return { isPublic: true };
    }
  } catch (e) {
    Alert.alert('Erreur', errorMessage(e));
  }
  return null;
}

export async function updateWish(id: string, patch: Record<string, unknown>) {
  const updated = await api<Record<string, unknown>>(`/api/wishes/${id}`, { method: 'PATCH', body: patch });
  invalidate('/api/collections');
  return updated;
}

export async function deleteWish(id: string) {
  await api(`/api/wishes/${id}`, { method: 'DELETE' });
  invalidate('/api/collections');
  haptic.success();
}

/**
 * Story image of a public list (1080×1920, rendered by the website), shared as a file:
 * the iOS share sheet offers Instagram / WhatsApp stories. Android shares the link instead.
 */
export async function shareCollectionStory(c: { name: string; slug: string; isPublic: boolean }) {
  if (!c.isPublic) {
    Alert.alert('Collection privée', 'Rendez-la publique pour la partager en story.');
    return;
  }
  try {
    const dest = new File(Paths.cache, `envly-story-${c.slug}.png`);
    if (dest.exists) dest.delete();
    const file = await File.downloadFileAsync(`${API_URL}/w/${c.slug}/story`, dest);
    if (Platform.OS === 'ios') await Share.share({ url: file.uri });
    else await shareLink(publicCollectionUrl(c.slug));
  } catch (e) {
    Alert.alert('Erreur', errorMessage(e));
  }
}

/** Download all my lists (JSON or CSV) and hand the file to the share sheet (Files, Mail…). */
export async function exportMyData(format: 'json' | 'csv') {
  try {
    const dest = new File(Paths.cache, `envly-export.${format}`);
    if (dest.exists) dest.delete();
    const file = await File.downloadFileAsync(`${API_URL}/api/account/export?format=${format}`, dest, { headers: authHeaders() });
    await Share.share(Platform.OS === 'ios' ? { url: file.uri } : { message: file.textSync().slice(0, 100_000) });
  } catch (e) {
    Alert.alert('Erreur', errorMessage(e));
  }
}
