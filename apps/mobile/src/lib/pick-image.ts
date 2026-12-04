import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { api } from '@/lib/api';

/**
 * Lets the user pick a photo from the library, shrinks it (1200 px wide, JPEG) and uploads it.
 * Returns the hosted image URL, or null if they cancelled.
 */
export async function pickAndUploadImage(): Promise<string | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  const asset = picked.canceled ? null : picked.assets[0];
  if (!asset) return null;

  const ctx = ImageManipulator.manipulate(asset.uri);
  if (asset.width > 1200) ctx.resize({ width: 1200 });
  const image = await (await ctx.renderAsync()).saveAsync({ compress: 0.8, format: SaveFormat.JPEG, base64: true });
  if (!image.base64) throw new Error('Impossible de lire cette photo.');

  const { cdnUrl } = await api<{ cdnUrl: string }>('/api/images/upload', {
    method: 'POST',
    body: { imageUrl: `data:image/jpeg;base64,${image.base64}` },
  });
  return cdnUrl;
}
