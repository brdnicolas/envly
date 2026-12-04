import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Txt } from '@/components/primitives';
import { Sheet, useSheet } from '@/components/sheet';
import { Colors, Radius, Space } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { readOptions } from '@/lib/options';

/** House action sheet: a list of choices (long-press menus and "…" menus on Android). */
function OptionsContent() {
  const { close } = useSheet();
  const data = readOptions();
  const options = data?.options ?? [];
  // Closed without picking (Annuler, backdrop, back button): let the caller know (e.g. confirm() → false).
  const chosen = useRef(false);
  useEffect(() => () => void (!chosen.current && data?.onCancel?.()), [data]);

  return (
    <View style={styles.container}>
      {data?.title || data?.message ? (
        <View style={{ gap: Space.xs, paddingHorizontal: Space.xs }}>
          {data?.title ? (
            <Txt variant="headline" numberOfLines={2}>
              {data.title}
            </Txt>
          ) : null}
          {data?.message ? (
            <Txt variant="subhead" color="text2">
              {data.message}
            </Txt>
          ) : null}
        </View>
      ) : null}
      <View style={styles.group}>
        {options.map((o, i) => (
          <Pressable
            key={o.label}
            accessibilityRole="button"
            onPress={() => {
              haptic.select();
              chosen.current = true;
              close(o.onPress);
            }}
            style={({ pressed }) => [styles.row, i > 0 && styles.divider, pressed && { backgroundColor: Colors.border }]}>
            <Txt variant="body" style={{ color: o.destructive ? Colors.danger : Colors.text }}>
              {o.label}
            </Txt>
          </Pressable>
        ))}
      </View>
      <Pressable accessibilityRole="button" onPress={() => close()} style={({ pressed }) => [styles.group, styles.row, pressed && { opacity: 0.7 }]}>
        <Txt variant="body" color="text2" center>
          {data?.cancelLabel ?? 'Annuler'}
        </Txt>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: Space.md, gap: Space.md },
  group: { backgroundColor: Colors.card, borderRadius: Radius.lg, overflow: 'hidden' },
  row: { paddingHorizontal: Space.lg, paddingVertical: 15, alignItems: 'center' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
});

export default function OptionsScreen() {
  return (
    <Sheet>
      <OptionsContent />
    </Sheet>
  );
}
