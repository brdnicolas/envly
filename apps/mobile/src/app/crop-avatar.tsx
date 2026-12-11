import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, PanResponder, Pressable, StyleSheet, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Txt } from '@/components/primitives';
import { Fonts, Space } from '@/constants/theme';
import { readCrop, settleCrop } from '@/lib/crop';

const MAX_ZOOM = 5;
const HOLE = 2000; // border width of the dark mask around the circle

/** Profile photo framing: move and pinch the photo inside a circle, as it will be shown. */
export default function CropAvatarScreen() {
  const source = readCrop();
  const insets = useSafeAreaInsets();
  const { width: screen } = useWindowDimensions();
  const D = screen - Space.xxl * 2; // circle diameter
  const w = source?.width || 1;
  const h = source?.height || 1;
  const base = Math.max(D / w, D / h); // the photo covers the circle at zoom 1

  const scale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const [saving, setSaving] = useState(false);

  // Leaving without choosing (or a crop that never had a photo) settles as "cancelled".
  useEffect(() => () => settleCrop(null), []);
  useEffect(() => {
    if (!source) router.back();
  }, [source]);

  const pan = useMemo(() => {
    // Last touch state, compared with the next move (one finger: drag; two: pinch around their middle).
    const prev = { n: 0, x: 0, y: 0, dist: 0 };
    const read = (e: GestureResponderEvent) => {
      const t = e.nativeEvent.touches;
      if (t.length >= 2) {
        const [a, b] = [t[0], t[1]];
        return { n: 2, x: (a.pageX + b.pageX) / 2, y: (a.pageY + b.pageY) / 2, dist: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) };
      }
      return { n: t.length, x: t[0]?.pageX ?? 0, y: t[0]?.pageY ?? 0, dist: 0 };
    };
    // Keep the circle inside the photo.
    const clamp = (s: number, x: number, y: number) => {
      const mx = Math.max(0, (w * base * s - D) / 2);
      const my = Math.max(0, (h * base * s - D) / 2);
      tx.set(Math.min(mx, Math.max(-mx, x)));
      ty.set(Math.min(my, Math.max(-my, y)));
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        Object.assign(prev, read(e));
      },
      onPanResponderMove: (e) => {
        const cur = read(e);
        const p = { ...prev };
        Object.assign(prev, cur);
        if (cur.n !== p.n || cur.n === 0) return; // finger added or lifted: start again from here
        let s = scale.get();
        let x = tx.get();
        let y = ty.get();
        if (cur.n === 2 && p.dist > 0) {
          const next = Math.min(MAX_ZOOM, Math.max(1, s * (cur.dist / p.dist)));
          x *= next / s;
          y *= next / s;
          s = next;
          scale.set(s);
        }
        clamp(s, x + cur.x - p.x, y + cur.y - p.y);
      },
    });
  }, [w, h, base, D, scale, tx, ty]);

  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: scale.get() }],
  }));

  async function choose() {
    if (!source) return;
    setSaving(true);
    try {
      const sc = base * scale.get();
      const size = Math.min(w, h, D / sc);
      const originX = Math.min(w - size, Math.max(0, w / 2 - tx.get() / sc - size / 2));
      const originY = Math.min(h - size, Math.max(0, h / 2 - ty.get() / sc - size / 2));
      const ctx = ImageManipulator.manipulate(source.uri);
      ctx.crop({ originX, originY, width: size, height: size });
      ctx.resize({ width: 512, height: 512 });
      const image = await (await ctx.renderAsync()).saveAsync({ compress: 0.85, format: SaveFormat.JPEG, base64: true });
      settleCrop(image.base64 ?? null);
      router.back();
    } catch {
      setSaving(false);
    }
  }

  if (!source) return <View style={styles.screen} />;

  return (
    <View style={styles.screen}>
      <View style={StyleSheet.absoluteFill} {...pan.panHandlers}>
        <View style={styles.center} pointerEvents="none">
          <Animated.View style={[{ width: w * base, height: h * base }, imageStyle]}>
            <Image source={source.uri} style={StyleSheet.absoluteFill} contentFit="cover" alt="" />
          </Animated.View>
        </View>
        {/* Dark mask with a round hole: a huge border around the circle. */}
        <View style={styles.center} pointerEvents="none">
          <View
            style={{
              width: D + HOLE * 2,
              height: D + HOLE * 2,
              borderRadius: D / 2 + HOLE,
              borderWidth: HOLE,
              borderColor: 'rgba(0,0,0,0.62)',
            }}
          />
          <View style={[styles.ring, { width: D, height: D, borderRadius: D / 2 }]} />
        </View>
      </View>

      <Txt variant="headline" center style={[styles.title, { top: insets.top + Space.lg }]} pointerEvents="none">
        Placez votre photo
      </Txt>
      <Txt variant="footnote" color="text2" center style={[styles.hint, { bottom: insets.bottom + 96 }]} pointerEvents="none">
        Déplacez et pincez pour cadrer
      </Txt>

      <View style={[styles.bar, { paddingBottom: insets.bottom + Space.lg }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} disabled={saving}>
          <Txt variant="bodyMedium" color="text2">
            Annuler
          </Txt>
        </Pressable>
        <Pressable onPress={() => void choose()} hitSlop={12} disabled={saving} style={styles.choose}>
          {saving ? <ActivityIndicator color="#171717" /> : <Txt style={{ color: '#171717', fontFamily: Fonts.semibold }}>Choisir</Txt>}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ring: { position: 'absolute', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.85)' },
  title: { position: 'absolute', left: 0, right: 0 },
  hint: { position: 'absolute', left: 0, right: 0 },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space.xxl,
    paddingTop: Space.lg,
  },
  choose: {
    height: 44,
    minWidth: 110,
    paddingHorizontal: Space.xl,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
