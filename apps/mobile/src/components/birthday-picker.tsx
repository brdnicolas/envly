import { type ReactNode, useRef } from 'react';
import { Pressable, ScrollView, type ScrollViewInstance, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Txt } from '@/components/primitives';
import { Colors, Fonts, Radius, Space } from '@/constants/theme';
import { haptic } from '@/lib/haptics';

const ACCENT = Colors.text; // black-and-white look (colour is kept for Secret Santa)

const MONTHS = ['Janv.', 'Févr.', 'Mars', 'Avril', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];

export type DayMonth = { day: number | null; month: number | null };

const GAP = 6;
const MONTH_W = 68;
const DAY = 44;
/** Horizontal padding of the sheet the picker sits in: the strips bleed to the sheet edges. */
const SIDE = Space.xl;

/**
 * Birthday without year: two compact horizontal strips (month, then day).
 * No typing, no format to guess, and only two rows tall.
 */
export function BirthdayPicker({ value, onChange }: { value: DayMonth; onChange: (v: DayMonth) => void }) {
  // 2024 is a leap year: 29 February stays possible.
  const days = value.month ? new Date(2024, value.month, 0).getDate() : 31;

  return (
    <View style={{ gap: Space.lg }}>
      <Strip
        label="Mois"
        count={12}
        cell={MONTH_W}
        selected={value.month ? value.month - 1 : null}
        render={(i, on) => (
          <Pressable
            key={i}
            onPress={() => {
              haptic.select();
              const month = i + 1;
              const max = new Date(2024, month, 0).getDate();
              onChange({ month, day: value.day && value.day > max ? max : value.day });
            }}
            style={[styles.month, on && styles.on]}>
            <Txt variant="callout" style={[styles.label, { color: on ? Colors.bg : Colors.text, fontFamily: on ? Fonts.semibold : Fonts.medium }]}>
              {MONTHS[i]}
            </Txt>
          </Pressable>
        )}
      />
      <Strip
        label="Jour"
        count={days}
        cell={DAY}
        selected={value.day ? value.day - 1 : null}
        render={(i, on) => (
          <Pressable
            key={i}
            onPress={() => {
              haptic.select();
              onChange({ ...value, day: i + 1 });
            }}
            style={[styles.day, on && styles.on]}>
            <Txt
              variant="callout"
              style={[
                styles.label,
                { color: on ? Colors.bg : Colors.text, fontFamily: on ? Fonts.semibold : Fonts.medium, fontVariant: ['tabular-nums'] },
              ]}>
              {i + 1}
            </Txt>
          </Pressable>
        )}
      />
    </View>
  );
}

function Strip({
  label,
  count,
  cell,
  selected,
  render,
}: {
  label: string;
  count: number;
  cell: number;
  selected: number | null;
  render: (i: number, on: boolean) => ReactNode;
}) {
  const ref = useRef<ScrollViewInstance>(null);
  const { width } = useWindowDimensions();
  // Bring the current value into view (centered) when the sheet opens.
  const centerOn = (i: number) => ref.current?.scrollTo({ x: Math.max(0, i * (cell + GAP) + cell / 2 - width / 2 + SIDE), animated: false });

  return (
    <View style={{ gap: Space.sm }}>
      <Txt variant="callout" color="text2">
        {label}
      </Txt>
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -SIDE }}
        contentContainerStyle={{ paddingHorizontal: SIDE, gap: GAP }}
        onLayout={() => selected != null && centerOn(selected)}>
        {Array.from({ length: count }, (_, i) => render(i, selected === i))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  month: {
    width: MONTH_W,
    height: 40,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  day: {
    width: DAY,
    height: DAY,
    borderRadius: DAY / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  // Centered for real on Android (no extra font padding).
  label: { lineHeight: 20, includeFontPadding: false, textAlignVertical: 'center', textAlign: 'center' },
  on: { backgroundColor: ACCENT, borderColor: ACCENT },
});
