import { router } from 'expo-router';

export type OptionItem = { label: string; destructive?: boolean; onPress: () => void };

/**
 * Choices shown in the house bottom sheet (`/options`). Callbacks can't travel through route params,
 * so the sheet reads them from here.
 */
export type OptionsExtra = {
  /** Line under the title (confirmations). */
  message?: string;
  cancelLabel?: string;
  /** Called when the sheet closes without a choice ("Annuler", backdrop, back button). */
  onCancel?: () => void;
};

let pending: ({ title?: string; options: OptionItem[] } & OptionsExtra) | null = null;

export function openOptions(title: string | undefined, options: OptionItem[], extra: OptionsExtra = {}) {
  if (options.length === 0) return;
  pending = { title, options, ...extra };
  router.push('/options');
}

export const readOptions = () => pending;
