import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icons } from '@/components/icon';
import { IconButton, Txt } from '@/components/primitives';
import { Space } from '@/constants/theme';

/** Back chevron · title · optional right-side actions. Tabs pass back={false}: a large title instead. */
export function NavBar({ title, right, back = true }: { title?: string; right?: ReactNode; back?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: insets.top }]}>
      {back && <IconButton icon={Icons.chevronLeft} label="Retour" onPress={() => router.back()} />}
      <Txt variant={back ? 'headline' : 'title2'} numberOfLines={1} style={back ? styles.title : styles.large}>
        {title ?? ''}
      </Txt>
      {right ?? <View style={{ width: 36 }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Space.xs, paddingBottom: Space.xs, gap: Space.xs },
  title: { flex: 1, fontSize: 18, lineHeight: 24 },
  large: { flex: 1, fontSize: 26, lineHeight: 32, paddingLeft: Space.md, paddingVertical: Space.xs },
});
