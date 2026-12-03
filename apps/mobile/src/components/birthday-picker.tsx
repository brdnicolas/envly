import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Txt } from '@/components/primitives';
import { Colors, Fonts, Radius, Space } from '@/constants/theme';
import { haptic } from '@/lib/haptics';

const GOLD = '#E8C872';
const MONTHS = ['Janv.', 'Févr.', 'Mars', 'Avril', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];

export type DayMonth = { day: number | null; month: number | null };

/** Birthday without year: tap a month, then a day. No typing, no format to guess. */
const GAP = 6;
/** Horizontal padding of the sheet the picker sits in (Space.xl on each side). */
const SIDE = Space.xl * 2;

export function BirthdayPicker({ value, onChange }: { value: DayMonth; onChange: (v: DayMonth) => void }) {
  // Exact cell sizes from the screen width: percentage widths + aspectRatio don't hold in a wrapping
  // row on Android (cells were squashed into clipped ovals).
  const { width } = useWindowDimensions();
  const inner = width - SIDE;
  const monthW = Math.floor((inner - GAP * 3) / 4);
  const dayW = Math.floor((inner - GAP * 6) / 7);
  // 2024 is a leap year: 29 February stays possible.
  const days = value.month ? new Date(2024, value.month, 0).getDate() : 31;

  return (
    <View style={{ gap: Space.lg }}>
      <View style={{ gap: Space.sm }}>
        <Txt variant="callout" color="text2">
          Mois
        </Txt>
        <View style={styles.grid}>
          {MONTHS.map((label, i) => {
            const on = value.month === i + 1;
            return (
              <Pressable
                key={label}
                onPress={() => {
                  haptic.select();
                  const month = i + 1;
                  const max = new Date(2024, month, 0).getDate();
                  onChange({ month, day: value.day && value.day > max ? max : value.day });
                }}
                style={[styles.month, { width: monthW }, on && styles.on]}>
                <Txt variant="callout" style={[styles.label, { color: on ? Colors.bg : Colors.text, fontFamily: on ? Fonts.semibold : Fonts.medium }]}>
                  {label}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={{ gap: Space.sm }}>
        <Txt variant="callout" color="text2">
          Jour
        </Txt>
        <View style={styles.grid}>
          {Array.from({ length: days }, (_, i) => i + 1).map((d) => {
            const on = value.day === d;
            return (
              <Pressable
                key={d}
                onPress={() => {
                  haptic.select();
                  onChange({ ...value, day: d });
                }}
                style={[styles.day, { width: dayW, height: dayW, borderRadius: dayW / 2 }, on && styles.on]}>
                <Txt variant="callout" style={[styles.label, { color: on ? Colors.bg : Colors.text, fontFamily: on ? Fonts.semibold : Fonts.medium, fontVariant: ['tabular-nums'] }]}>
                  {d}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  month: {
    height: 42,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  day: { alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.card },
  // Centered for real on Android (no extra font padding, line height = font size + a little).
  label: { lineHeight: 20, includeFontPadding: false, textAlignVertical: 'center', textAlign: 'center' },
  on: { backgroundColor: GOLD, borderColor: GOLD },
});
