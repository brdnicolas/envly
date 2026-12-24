import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Icon, Icons, type IconName } from '@/components/icon';
import { Colors, Fonts, Radius } from '@/constants/theme';
import { haptic } from '@/lib/haptics';

const H = 50;
const GAP = 8;
/** iOS-like ease-out: quick start, long soft landing. */
const EASE = Easing.bezier(0.32, 0.72, 0, 1);
const DURATION = 380;

/**
 * "Offrir ce cadeau" + shop icon. Tapping it splits the button into "Seul" / "À plusieurs" and turns the shop
 * icon into a close: one progress value (0 → 1) drives every width, fade and rotation, only on tap, so nothing
 * moves while the sheet opens. Web counterpart: the grid transition in components/wish-detail-dialog.tsx.
 */
export function OfferButtons({
  onAlone,
  onTogether,
  onShop,
  shopLabel,
}: {
  onAlone: () => void;
  onTogether: () => void;
  /** Null when the wish has no link: the right button only closes the choice. */
  onShop: (() => void) | null;
  shopLabel: string;
}) {
  const [width, setWidth] = useState(0);
  const [open, setOpen] = useState(false);
  const p = useSharedValue(0);

  const toggle = (next: boolean) => {
    haptic.select();
    setOpen(next);
    p.set(withTiming(next ? 1 : 0, { duration: DURATION, easing: EASE }));
  };

  // Closed: [ Offrir ce cadeau ········ ] [↗]   Open: [ Seul ] [ À plusieurs ] [✕]
  // Plain values only inside the animated styles (they run on the UI thread).
  const hasShop = !!onShop;
  const closedMain = Math.max(0, width - (hasShop ? H + GAP : 0));
  const half = Math.max(0, (width - (H + GAP) - GAP) / 2);

  const mainStyle = useAnimatedStyle(() => ({ width: interpolate(p.get(), [0, 1], [closedMain, half]) }));
  const secondStyle = useAnimatedStyle(() => ({
    width: interpolate(p.get(), [0, 1], [0, half]),
    marginLeft: interpolate(p.get(), [0, 1], [0, GAP]),
    opacity: interpolate(p.get(), [0, 0.35, 1], [0, 0, 1]),
    transform: [{ scale: interpolate(p.get(), [0, 1], [0.92, 1]) }],
  }));
  const offerLabel = useAnimatedStyle(() => ({
    opacity: interpolate(p.get(), [0, 0.4], [1, 0], 'clamp'),
    transform: [{ scale: interpolate(p.get(), [0, 0.4], [1, 0.94], 'clamp') }],
  }));
  const aloneLabel = useAnimatedStyle(() => ({
    opacity: interpolate(p.get(), [0.35, 0.8], [0, 1], 'clamp'),
    transform: [{ scale: interpolate(p.get(), [0.35, 1], [0.94, 1], 'clamp') }],
  }));
  const shopIcon = useAnimatedStyle(() => ({
    opacity: interpolate(p.get(), [0, 0.5], [1, 0], 'clamp'),
    transform: [{ rotate: `${interpolate(p.get(), [0, 1], [0, 90])}deg` }],
  }));
  const closeIcon = useAnimatedStyle(() => ({
    opacity: interpolate(p.get(), [0.5, 1], [0, 1], 'clamp'),
    transform: [{ rotate: `${interpolate(p.get(), [0, 1], [-90, 0])}deg` }],
  }));
  const sideStyle = useAnimatedStyle(() => ({
    // Without a shop link the close button grows in with the choice.
    opacity: hasShop ? 1 : p.get(),
    width: hasShop ? H : interpolate(p.get(), [0, 1], [0, H]),
    marginLeft: hasShop ? GAP : interpolate(p.get(), [0, 1], [0, GAP]),
  }));

  return (
    <View style={styles.row} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <>
          <Animated.View style={mainStyle}>
            <Pressable
              onPress={() => (open ? onAlone() : toggle(true))}
              accessibilityRole="button"
              accessibilityLabel={open ? 'Seul : je le réserve' : 'Offrir ce cadeau'}
              style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
              <Animated.View style={[styles.label, offerLabel]} pointerEvents="none">
                <Label icon={Icons.gift} text="Offrir ce cadeau" />
              </Animated.View>
              <Animated.View style={[styles.label, aloneLabel]} pointerEvents="none">
                <Label icon={Icons.gift} text="Seul" />
              </Animated.View>
            </Pressable>
          </Animated.View>

          <Animated.View style={[secondStyle, { overflow: 'hidden' }]} pointerEvents={open ? 'auto' : 'none'}>
            <Pressable
              onPress={onTogether}
              accessibilityRole="button"
              accessibilityLabel="À plusieurs : on se cotise"
              style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
              <View style={styles.label}>
                <Label icon={Icons.people} text="À plusieurs" />
              </View>
            </Pressable>
          </Animated.View>

          <Animated.View style={[sideStyle, { overflow: 'hidden' }]}>
            <Pressable
              onPress={() => (open ? toggle(false) : onShop?.())}
              accessibilityRole={open ? 'button' : 'link'}
              accessibilityLabel={open ? 'Retour' : shopLabel}
              style={({ pressed }) => [styles.side, pressed && styles.pressed]}>
              <Animated.View style={[styles.icon, shopIcon]} pointerEvents="none">
                <Icon name={Icons.arrowUpRight} size={20} color={Colors.text} />
              </Animated.View>
              <Animated.View style={[styles.icon, closeIcon]} pointerEvents="none">
                <Icon name={Icons.close} size={18} color={Colors.text} />
              </Animated.View>
            </Pressable>
          </Animated.View>
        </>
      )}
    </View>
  );
}

function Label({ icon, text }: { icon: IconName; text: string }) {
  return (
    <>
      <Icon name={icon} size={16} color={Colors.onPrimary} />
      <Text numberOfLines={1} style={styles.text}>
        {text}
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', height: H },
  primary: { height: H, borderRadius: Radius.md, backgroundColor: Colors.primary, overflow: 'hidden' },
  label: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  text: { fontFamily: Fonts.medium, fontSize: 15, color: Colors.onPrimary, letterSpacing: -0.1 },
  side: { width: H, height: H, borderRadius: Radius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.borderStrong },
  icon: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8 },
});
