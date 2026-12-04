import { File, Paths } from 'expo-file-system';
import { ActionSheetIOS, Alert, Linking, Platform, Share } from 'react-native';

import { invalidate } from '@/hooks/use-api';
import { API_URL, api, authHeaders, errorMessage, productLink, publicCollectionUrl } from '@/lib/api';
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

/**
 * Shares a list. Private lists must become public first (asks).
 * Returns true if the list was made public on the way.
 */
export async function shareCollection(c: { id: string; name: string; slug: string; isPublic: boolean }, canPublish: boolean) {
  const share = () =>
    shareLink(publicCollectionUrl(c.slug));
  if (c.isPublic) {
    await share();
    return false;
  }
  if (!canPublish) {
    Alert.alert('Collection privée', 'Seul le propriétaire peut rendre cette collection publique.');
    return false;
  }
  const ok = await confirm('Partager cette collection ?', 'Elle est privée. Pour la partager, elle doit devenir publique.', 'Rendre publique', false);
  if (!ok) return false;
  try {
    await setCollectionPublic(c.id, true);
    await share();
    return true;
  } catch (e) {
    Alert.alert('Erreur', errorMessage(e));
    return false;
  }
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
