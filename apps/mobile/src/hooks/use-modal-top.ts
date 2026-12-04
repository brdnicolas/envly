import { Platform, StatusBar } from 'react-native';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Safe-area insets for screens presented as `modal` / `fullScreenModal`.
 * On Android these are truly full screen (edge-to-edge) and, inside them, the safe-area context can report
 * 0 at the top and bottom: fall back to the status bar height and the window insets measured at launch,
 * so headers clear the status bar and footers clear the navigation / gesture bar.
 */
export function useModalInsets() {
  const insets = useSafeAreaInsets();
  if (Platform.OS !== 'android') return { top: insets.top, bottom: insets.bottom };
  const initial = initialWindowMetrics?.insets;
  return {
    top: Math.max(insets.top, StatusBar.currentHeight ?? 0, initial?.top ?? 0),
    bottom: Math.max(insets.bottom, initial?.bottom ?? 0),
  };
}

/** Header offset of a `modal` screen: none on iOS (a page sheet already starts below the status bar). */
export function useModalTop() {
  const { top } = useModalInsets();
  return Platform.OS === 'android' ? top : 0;
}
