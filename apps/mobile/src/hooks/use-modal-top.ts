import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Top padding for screens presented as `modal`: on iOS they're page sheets that start below the status bar,
 * on Android they're truly full screen (edge-to-edge), so the header must clear the status bar itself.
 */
export function useModalTop() {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'android' ? insets.top : 0;
}
