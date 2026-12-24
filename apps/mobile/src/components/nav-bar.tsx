import { router } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icons } from '@/components/icon';
import { IconButton, Txt } from '@/components/primitives';
import { Space } from '@/constants/theme';

/**
 * Back chevron · title · optional right-side actions. Tabs pass back={false}: a large title instead.
 * Screens with their own large title pass `titleVisible` (false until it scrolled away): the small centered title
 * then fades in, as in iOS apps.
 */
export function NavBar({ title, right, back = true, titleVisible }: { title?: string; right?: ReactNode; back?: boolean; titleVisible?: boolean }) {
  const insets = useSafeAreaInsets();
  const fades = titleVisible !== undefined;
  const opacity = useSharedValue(titleVisible === false ? 0 : 1);
  useEffect(() => {
    opacity.set(withTiming(titleVisible === false ? 0 : 1, { duration: 180 }));
  }, [titleVisible, opacity]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <View style={[styles.bar, { paddingTop: insets.top }]}>
      {back && <IconButton icon={Icons.chevronLeft} label="Retour" onPress={() => router.back()} />}
      <Animated.View style={[{ flex: 1 }, fades && fade]}>
        <Txt variant={back ? 'headline' : 'title2'} numberOfLines={1} style={[back ? styles.title : styles.large, fades && styles.centered]}>
          {title ?? ''}
        </Txt>
      </Animated.View>
      {right ?? <View style={{ width: 36 }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Space.xs, paddingBottom: Space.xs, gap: Space.xs },
  title: { fontSize: 18, lineHeight: 24 },
  centered: { textAlign: 'center', fontSize: 16, lineHeight: 22 },
  large: { fontSize: 26, lineHeight: 32, paddingLeft: Space.md, paddingVertical: Space.xs },
});
