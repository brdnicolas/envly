import { Platform, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Top padding for screens presented as `modal` / `fullScreenModal`: on iOS a modal is a page sheet that starts
 * below the status bar; on Android it is truly full screen (edge-to-edge), so the header must clear the status bar.
 * Inside an Android modal the safe-area context reports a top inset of 0, so read the status bar height directly.
 */
export function useModalTop() {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'android' ? Math.max(insets.top, StatusBar.currentHeight ?? 0) : 0;
}
