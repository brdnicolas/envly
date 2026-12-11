import { router } from 'expo-router';

export type CropSource = { uri: string; width: number; height: number };
type Pending = CropSource & { resolve: (base64: string | null) => void };

let pending: Pending | null = null;

/**
 * Opens the round crop screen (`/crop-avatar`) for a picked photo.
 * Resolves with the cropped 512 px JPEG (base64), or null if the user cancelled.
 */
export function cropToCircle(source: CropSource): Promise<string | null> {
  pending?.resolve(null);
  return new Promise((resolve) => {
    pending = { ...source, resolve };
    router.push('/crop-avatar');
  });
}

export const readCrop = () => pending;

/** Settles the open crop once (the screen calls it on "Choisir" and when it closes). */
export function settleCrop(base64: string | null) {
  const p = pending;
  pending = null;
  p?.resolve(base64);
}
