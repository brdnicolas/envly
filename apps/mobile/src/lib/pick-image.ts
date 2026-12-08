import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { api } from '@/lib/api';

/**
 * Lets the user pick a photo from the library, shrinks it (JPEG) and uploads it.
 * `square`: profile photo, framed by the user in the system cropper (move + pinch), 512 px.
 * Returns the hosted image URL, or null if they cancelled.
 */
export async function pickAndUploadImage({ square = false }: { square?: boolean } = {}): Promise<string | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
    ...(square && { allowsEditing: true, aspect: [1, 1] as [number, number] }),
  });
  const asset = picked.canceled ? null : picked.assets[0];
  if (!asset) return null;

  const maxWidth = square ? 512 : 1200;
  const ctx = ImageManipulator.manipulate(asset.uri);
  if (asset.width > maxWidth) ctx.resize({ width: maxWidth });
  const image = await (await ctx.renderAsync()).saveAsync({ compress: 0.8, format: SaveFormat.JPEG, base64: true });
  if (!image.base64) throw new Error('Impossible de lire cette photo.');

  const { cdnUrl } = await api<{ cdnUrl: string }>('/api/images/upload', {
    method: 'POST',
    body: { imageUrl: `data:image/jpeg;base64,${image.base64}` },
  });
  return cdnUrl;
}
