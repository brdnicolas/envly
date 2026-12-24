import { router } from 'expo-router';
import { createContext, use, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type DimensionValue,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type PanResponderGestureState,
  type ScrollViewProps,
} from 'react-native';
import Animated, {
  Easing,
  makeMutable,
  runOnJS,
  type SharedValue,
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

type SheetCtx = {
  close: (after?: () => void) => void;
  /** Scroll position of the sheet's content (0 = at the top), reported by SheetScrollView / useSheetScroll. */
  scrollY: SharedValue<number>;
  /** Content runs under the footer: the footer shows its top edge. */
  setCovered: (covered: boolean) => void;
  covered: boolean;
};

const SheetContext = createContext<SheetCtx>({ close: () => router.back(), scrollY: makeMutable(0), setCovered: () => {}, covered: false });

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
  const scrollY = useSharedValue(0);
  const [covered, setCovered] = useState(false);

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
        })
      );
    };
    return { close, scrollY, setCovered, covered };
  }, [backdrop, offset, screen, closing, covered, scrollY]);

  // Content-sized up to `maxHeight`; with the keyboard open the panel rides on it, so it gets that much shorter.
  const maxPx =
    typeof maxHeight === 'number'
      ? maxHeight
      : typeof maxHeight === 'string' && maxHeight.endsWith('%')
        ? (screen * parseFloat(maxHeight)) / 100
        : screen * 0.92;
  const top = insets.top + Space.sm;
  const fullH = screen - top; // expanded: up to just below the status bar
  const expand = useSharedValue(0); // 0 = content-sized, 1 = full screen
  const natural = useSharedValue(0); // panel height when not expanded

  /**
   * Native-like drags. The grabber: down closes, up pulls the sheet to full screen (and down from there brings
   * it back first). The content: scrolling comes first; only once it's back at the top does a downward drag
   * move the sheet, as in iOS sheets. Sideways moves and inputs are left alone.
   */
  const pan = useMemo(() => {
    const drag = { start: 0 };
    const range = () => Math.max(1, fullH - natural.get());
    const settle = (vy: number) => {
      if (offset.get() > 110 || (offset.get() > 20 && vy > 0.9)) return ctx.close();
      offset.set(withSpring(0, { damping: 22, stiffness: 260 }));
      backdrop.set(withTiming(1, { duration: 150 }));
      const open = vy < -0.5 || (expand.get() > 0.5 && vy < 0.5);
      expand.set(withSpring(open ? 1 : 0, { damping: 24, stiffness: 240 }));
    };
    const handlers = {
      onPanResponderGrant: () => {
        drag.start = expand.get();
      },
      onPanResponderMove: (_: unknown, g: PanResponderGestureState) => {
        const p = drag.start - g.dy / range();
        if (p >= 0) {
          expand.set(Math.min(1, p));
          offset.set(0);
          backdrop.set(1);
        } else {
          // Below the content-sized height: dismissing.
          const over = -p * range();
          expand.set(0);
          offset.set(over);
          backdrop.set(Math.max(0, 1 - over / 400));
        }
      },
      onPanResponderRelease: (_: unknown, g: PanResponderGestureState) => settle(g.vy),
      onPanResponderTerminate: (_: unknown, g: PanResponderGestureState) => settle(g.vy),
    };
    const vertical = (g: PanResponderGestureState) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5;
    return {
      grabber: PanResponder.create({ onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: (_, g) => vertical(g), ...handlers }),
      content: PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => vertical(g) && g.dy > 0 && scrollY.get() <= 0,
        ...handlers,
      }),
    };
  }, [ctx, offset, backdrop, expand, natural, fullH, scrollY]);

  const panelStyle = useAnimatedStyle(() => {
    const lift = Math.max(0, keyboard.height.get() - insets.bottom);
    const e = expand.get();
    const max = Math.min(maxPx + (fullH - maxPx) * e, fullH) - lift;
    return {
      // Follow the keyboard; its height already covers the home-indicator area.
      transform: [{ translateY: offset.get() - lift }],
      maxHeight: max,
      // An explicit height while expanding (a min height alone doesn't let the body stretch, so footers
      // would ride up with the top); back to the content's own height when collapsed.
      height: e > 0 ? Math.min(natural.get() + (fullH - natural.get()) * e, max) : 'auto',
    };
  });
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.get() }));

  return (
    <SheetContext value={ctx}>
      <View style={StyleSheet.absoluteFill}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => ctx.close()} accessibilityLabel="Fermer" />
        </Animated.View>
        <Animated.View
          onLayout={(e) => {
            if (expand.get() === 0) natural.set(e.nativeEvent.layout.height);
          }}
          style={[styles.panel, { paddingBottom: insets.bottom + Space.sm }, panelStyle]}>
          <View {...pan.grabber.panHandlers} style={styles.grabberZone}>
            <View style={styles.grabber} />
          </View>
          {/* Grows when the sheet is expanded; a [content, footer] pair keeps the footer at the bottom. */}
          <View {...pan.content.panHandlers} style={styles.body}>
            {children}
          </View>
        </Animated.View>
      </View>
    </SheetContext>
  );
}

/**
 * The sheet's scrolling content. Reports its position (a downward drag scrolls back up before it moves the
 * sheet) and whether something sits under the footer. No bounce at the top: past it, the drag is the sheet's.
 */
export function SheetScrollView({ onScroll, onLayout, onContentSizeChange, ...props }: ScrollViewProps) {
  const scroll = useSheetScroll();
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      alwaysBounceVertical={false}
      {...props}
      {...scroll}
      onScroll={(e) => {
        scroll.onScroll(e);
        onScroll?.(e);
      }}
      onLayout={(e) => {
        scroll.onLayout(e);
        onLayout?.(e);
      }}
      onContentSizeChange={(w, h) => {
        scroll.onContentSizeChange(w, h);
        onContentSizeChange?.(w, h);
      }}
    />
  );
}

/** Same as SheetScrollView, to spread on a FlatList / SectionList inside a sheet. */
export function useSheetScroll() {
  const { scrollY, setCovered } = useSheet();
  const box = useRef({ view: 0, content: 0 });
  const update = () => {
    const { view, content } = box.current;
    setCovered(content - view - scrollY.get() > 1);
  };
  return {
    scrollEventThrottle: 16,
    bounces: false,
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollY.set(e.nativeEvent.contentOffset.y);
      update();
    },
    onLayout: (e: { nativeEvent: { layout: { height: number } } }) => {
      box.current.view = e.nativeEvent.layout.height;
      update();
    },
    onContentSizeChange: (_w: number, h: number) => {
      box.current.content = h;
      update();
    },
  };
}

/**
 * The sheet's main action(s), pinned at the bottom whatever the length of the content. A hairline appears
 * on top only while content runs under it. Put it after the SheetScrollView, at the root of the sheet.
 */
export function SheetFooter({ children }: { children: ReactNode }) {
  const { covered } = useSheet();
  return <View style={[styles.footer, covered && styles.footerCovered]}>{children}</View>;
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
  body: { flexShrink: 1, flexGrow: 1, justifyContent: 'space-between' },
  header: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingTop: 2, paddingBottom: Space.md },
  closeBtn: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.muted },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.7)' },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    // Raised above the page (same black otherwise), with a faint light edge on top.
    backgroundColor: '#111111',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    // No overflow: 'hidden' here: on Android a WebView inside a clipped, rounded view crashes the app
    // (the add sheet reads shared pages in a hidden WebView).
  },
  footer: {
    gap: Space.sm,
    paddingHorizontal: Space.lg,
    paddingTop: Space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'transparent',
  },
  footerCovered: { borderTopColor: Colors.border },
  grabberZone: { alignItems: 'center', paddingTop: 10, paddingBottom: 10 },
  grabber: { width: 36, height: 5, borderRadius: 3, backgroundColor: Colors.borderStrong },
});
