import { Pressable, StyleSheet, View } from 'react-native';

import { Txt } from '@/components/primitives';
import { Colors, Fonts, Radius, Space } from '@/constants/theme';
import { haptic } from '@/lib/haptics';

const GOLD = '#E8C872';
const MONTHS = ['Janv.', 'Févr.', 'Mars', 'Avril', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];

export type DayMonth = { day: number | null; month: number | null };

/** Birthday without year: tap a month, then a day. No typing, no format to guess. */
export function BirthdayPicker({ value, onChange }: { value: DayMonth; onChange: (v: DayMonth) => void }) {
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
                style={[styles.month, on && styles.on]}>
                <Txt variant="callout" style={{ color: on ? Colors.bg : Colors.text, fontFamily: on ? Fonts.semibold : Fonts.medium }}>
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
                style={[styles.day, on && styles.on]}>
                <Txt variant="callout" style={{ color: on ? Colors.bg : Colors.text, fontFamily: on ? Fonts.semibold : Fonts.medium, fontVariant: ['tabular-nums'] }}>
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
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  month: {
    width: '23.5%',
    height: 40,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  day: {
    width: '12.9%',
    aspectRatio: 1,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.card,
  },
  on: { backgroundColor: GOLD, borderColor: GOLD },
});
