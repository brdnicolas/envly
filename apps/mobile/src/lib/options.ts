import { router } from 'expo-router';

export type OptionItem = { label: string; destructive?: boolean; onPress: () => void };

/**
 * Choices shown in the house bottom sheet (`/options`). Callbacks can't travel through route params,
 * so the sheet reads them from here.
 */
let pending: { title?: string; options: OptionItem[] } | null = null;

export function openOptions(title: string | undefined, options: OptionItem[]) {
  if (options.length === 0) return;
  pending = { title, options };
  router.push('/options');
}

export const readOptions = () => pending;
