import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { api } from '@/lib/api';
import { cropToCircle } from '@/lib/crop';

/**
 * Lets the user pick a photo from the library, shrinks it (JPEG) and uploads it.
 * `square`: profile photo, framed by the user in our round cropper (move + pinch), 512 px.
 * Returns the hosted image URL, or null if they cancelled.
 */
export async function pickAndUploadImage({ square = false }: { square?: boolean } = {}): Promise<string | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
  });
  const asset = picked.canceled ? null : picked.assets[0];
  if (!asset) return null;

  if (square) {
    // Let the picker finish closing before presenting the crop screen.
    if (Platform.OS === 'ios') await new Promise((r) => setTimeout(r, 300));
    const base64 = await cropToCircle({ uri: asset.uri, width: asset.width, height: asset.height });
    if (!base64) return null;
    return upload(base64);
  }

  const maxWidth = 1200;
  const ctx = ImageManipulator.manipulate(asset.uri);
  if (asset.width > maxWidth) ctx.resize({ width: maxWidth });
  const image = await (await ctx.renderAsync()).saveAsync({ compress: 0.8, format: SaveFormat.JPEG, base64: true });
  if (!image.base64) throw new Error('Impossible de lire cette photo.');

  return upload(image.base64);
}

async function upload(base64: string) {
  const { cdnUrl } = await api<{ cdnUrl: string }>('/api/images/upload', {
    method: 'POST',
    body: { imageUrl: `data:image/jpeg;base64,${base64}` },
  });
  return cdnUrl;
}
