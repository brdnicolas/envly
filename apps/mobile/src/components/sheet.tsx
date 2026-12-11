import { router } from 'expo-router';
import { createContext, use, useEffect, useMemo, type ReactNode } from 'react';
import { PanResponder, Pressable, StyleSheet, useWindowDimensions, View, type DimensionValue } from 'react-native';
import Animated, {
  Easing,
  LinearTransition,
  runOnJS,
  useAnimatedKeyboard,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Icon, Icons } from '@/components/icon';
import { Txt } from '@/components/primitives';
import { Colors, Space } from '@/constants/theme';
import { useModalInsets } from '@/hooks/use-modal-top';

const SheetContext = createContext<{ close: (after?: () => void) => void }>({ close: () => router.back() });

/** Close the surrounding sheet with its slide-out animation. */
export const useSheet = () => use(SheetContext);

const OPEN = { duration: 320, easing: Easing.out(Easing.cubic) };
const CLOSE = { duration: 220, easing: Easing.in(Easing.cubic) };

/**
 * Bottom sheet attached to the screen edge (iOS 26 system sheets float above it).
 * Use as the root of a route presented with `presentation: 'transparentModal', animation: 'none'`.
 * The panel paints down to the very bottom; the home-indicator area is inner padding.
 */
export function Sheet({ children, maxHeight = '92%' }: { children: ReactNode; maxHeight?: DimensionValue }) {
  // Sheets are (transparent) modals: on Android the safe-area context can report 0 there.
  const insets = useModalInsets();
  const { height: screen } = useWindowDimensions();
  const offset = useSharedValue(screen); // translateY of the panel
  const backdrop = useSharedValue(0);
  const keyboard = useAnimatedKeyboard();
  const closing = useSharedValue(false);

  useEffect(() => {
    offset.set(withTiming(0, OPEN));
    backdrop.set(withTiming(1, OPEN));
  }, [offset, backdrop]);

  const ctx = useMemo(() => {
    const close = (after?: () => void) => {
      if (closing.get()) return;
      closing.set(true);
      const done = () => {
        router.back();
        after?.();
      };
      backdrop.set(withTiming(0, CLOSE));
      offset.set(
        withTiming(screen, CLOSE, (finished) => {
          if (finished) runOnJS(done)();
        }),
      );
    };
    return { close };
  }, [backdrop, offset, screen, closing]);

  // Drag down to dismiss (only claims clearly vertical, downward moves so inputs and lists keep working).
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
        onPanResponderMove: (_, g) => {
          offset.set(Math.max(0, g.dy));
          backdrop.set(Math.max(0, 1 - g.dy / 400));
        },
        onPanResponderRelease: (_, g) => {
          if (g.dy > 110 || g.vy > 0.9) ctx.close();
          else {
            offset.set(withSpring(0, { damping: 22, stiffness: 260 }));
            backdrop.set(withTiming(1, { duration: 150 }));
          }
        },
      }),
    [ctx, offset, backdrop],
  );

  // Content-sized up to `maxHeight`; with the keyboard open the panel rides on it, so it gets that much shorter.
  const maxPx =
    typeof maxHeight === 'number'
      ? maxHeight
      : typeof maxHeight === 'string' && maxHeight.endsWith('%')
        ? (screen * parseFloat(maxHeight)) / 100
        : screen * 0.92;
  const top = insets.top + Space.sm;
  const panelStyle = useAnimatedStyle(() => {
    const lift = Math.max(0, keyboard.height.get() - insets.bottom);
    return {
      // Follow the keyboard; its height already covers the home-indicator area.
      transform: [{ translateY: offset.get() - lift }],
      maxHeight: Math.min(maxPx, screen - top - lift),
    };
  });
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.get() }));

  return (
    <SheetContext value={ctx}>
      <View style={StyleSheet.absoluteFill}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => ctx.close()} accessibilityLabel="Fermer" />
        </Animated.View>
        <Animated.View layout={LinearTransition.duration(220)} style={[styles.panel, { paddingBottom: insets.bottom + Space.sm }, panelStyle]}>
          <View {...pan.panHandlers} style={styles.grabberZone}>
            <View style={styles.grabber} />
          </View>
          <View {...pan.panHandlers} style={{ flexShrink: 1 }}>
            {children}
          </View>
        </Animated.View>
      </View>
    </SheetContext>
  );
}

/** Sheet title row: title on the left, a round close button on the right. */
export function SheetHeader({ title, subtitle, onClose }: { title: string; subtitle?: string; onClose?: () => void }) {
  const { close } = useSheet();
  return (
    <View style={styles.header}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="headline" style={{ fontSize: 19 }}>
          {title}
        </Txt>
        {subtitle ? (
          <Txt variant="footnote" color="text3">
            {subtitle}
          </Txt>
        ) : null}
      </View>
      <Pressable onPress={onClose ?? (() => close())} hitSlop={10} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Fermer">
        <Icon name={Icons.close} size={12} color={Colors.text2} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingTop: 2, paddingBottom: Space.md },
  closeBtn: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.muted },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.7)' },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    // Raised above the page (same black otherwise), with a faint light edge on top.
    backgroundColor: Colors.elevated,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
  },
  grabberZone: { alignItems: 'center', paddingTop: 8, paddingBottom: 8 },
  grabber: { width: 36, height: 5, borderRadius: 3, backgroundColor: Colors.borderStrong },
});
