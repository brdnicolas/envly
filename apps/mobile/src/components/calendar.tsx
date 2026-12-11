import { useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, Icons } from '@/components/icon';
import { Txt } from '@/components/primitives';
import { Colors, Fonts, Radius, Space } from '@/constants/theme';
import { haptic } from '@/lib/haptics';

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * Month calendar drawn in React Native. Used on Android instead of the Jetpack Compose picker,
 * whose native view could cover the screen with a grey, untappable layer.
 */
export function Calendar({
  value,
  onChange,
  min,
  accent = Colors.text,
  style,
}: {
  value: Date;
  onChange: (d: Date) => void;
  /** First selectable day (inclusive). */
  min?: Date;
  accent?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const [month, setMonth] = useState(() => new Date(value.getFullYear(), value.getMonth(), 1));
  const minDay = min ? startOfDay(min) : null;
  const today = new Date();

  // Monday-first grid: blanks before the 1st, then every day of the month.
  const lead = (month.getDay() + 6) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: days }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1)),
  ];
  while (cells.length % 7) cells.push(null);

  const canGoBack = !minDay || new Date(month.getFullYear(), month.getMonth(), 0) >= minDay;
  const shift = (n: number) => {
    haptic.select();
    setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  };
  const label = month.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  return (
    <View style={[styles.box, style]}>
      <View style={styles.head}>
        <Txt variant="bodyMedium" style={{ flex: 1, textTransform: 'capitalize' }}>
          {label}
        </Txt>
        <Pressable onPress={() => shift(-1)} disabled={!canGoBack} hitSlop={8} style={[styles.arrow, !canGoBack && { opacity: 0.3 }]} accessibilityLabel="Mois précédent">
          <Icon name={Icons.chevronLeft} size={14} color={Colors.text} />
        </Pressable>
        <Pressable onPress={() => shift(1)} hitSlop={8} style={styles.arrow} accessibilityLabel="Mois suivant">
          <Icon name={Icons.chevronRight} size={14} color={Colors.text} />
        </Pressable>
      </View>

      <View style={styles.row}>
        {WEEKDAYS.map((d, i) => (
          <Txt key={i} variant="micro" color="text3" center style={styles.cell}>
            {d}
          </Txt>
        ))}
      </View>

      {Array.from({ length: cells.length / 7 }, (_, r) => (
        <View key={r} style={styles.row}>
          {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
            if (!d) return <View key={i} style={styles.cell} />;
            const disabled = !!minDay && d < minDay;
            const selected = sameDay(d, value);
            const isToday = sameDay(d, today);
            return (
              <Pressable
                key={i}
                disabled={disabled}
                onPress={() => {
                  haptic.select();
                  onChange(d);
                }}
                style={styles.cell}
                accessibilityLabel={d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
                accessibilityState={{ selected, disabled }}>
                <View style={[styles.day, isToday && !selected && { borderWidth: 1, borderColor: accent }, selected && { backgroundColor: accent }]}>
                  <Txt
                    variant="callout"
                    style={{
                      fontFamily: selected ? Fonts.semibold : Fonts.regular,
                      color: selected ? Colors.bg : disabled ? Colors.text3 : isToday ? accent : Colors.text,
                    }}>
                    {d.getDate()}
                  </Txt>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', backgroundColor: Colors.card, borderRadius: Radius.lg, padding: Space.md, gap: 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.sm, paddingBottom: Space.sm },
  arrow: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.elevated },
  row: { flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 40 },
  day: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
