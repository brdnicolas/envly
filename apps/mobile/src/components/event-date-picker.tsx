import { DatePicker, Host } from '@expo/ui/swift-ui';
import { datePickerStyle, tint } from '@expo/ui/swift-ui/modifiers';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Calendar } from '@/components/calendar';
import { Icon, Icons } from '@/components/icon';
import { Txt } from '@/components/primitives';
import { Colors, Radius, Space } from '@/constants/theme';
import { haptic } from '@/lib/haptics';

const ACCENT = Colors.text; // black-and-white look (colour is kept for Secret Santa)

/** Optional occasion date: a switch-like row, then the platform calendar (same pickers as the Secret Santa). */
export function EventDatePicker({ value, onChange }: { value: Date | null; onChange: (d: Date | null) => void }) {
  const on = !!value;
  return (
    <View style={styles.box}>
      <Pressable
        onPress={() => {
          haptic.select();
          onChange(on ? null : defaultDate());
        }}
        style={styles.row}>
        <Icon name={Icons.calendar} size={18} color={on ? ACCENT : Colors.text2} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="bodyMedium">Date de l’événement</Txt>
          <Txt variant="footnote" color="text2">
            {on
              ? value!.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
              : 'Compte à rebours et rappel à vos proches'}
          </Txt>
        </View>
        <View style={[styles.check, on && styles.checkOn]}>{on && <Icon name={Icons.check} size={13} color={Colors.bg} weight="bold" />}</View>
      </Pressable>
      {on && Platform.OS === 'ios' && (
        <Host matchContents>
          <DatePicker
            selection={value!}
            displayedComponents={['date']}
            range={{ start: new Date() }}
            onDateChange={onChange}
            modifiers={[datePickerStyle('graphical'), tint(ACCENT)]}
          />
        </Host>
      )}
      {on && Platform.OS === 'android' && (
        <Calendar value={value!} onChange={onChange} min={new Date()} accent={ACCENT} style={{ padding: 0, backgroundColor: 'transparent' }} />
      )}
    </View>
  );
}

/** Next Christmas is the most likely occasion this time of year, else in a month. */
function defaultDate() {
  const now = new Date();
  const xmas = new Date(now.getFullYear(), 11, 25);
  if (now.getMonth() >= 9 && now < xmas) return xmas;
  return new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** Date → "2026-12-24" in local time (what the API stores as the event day). */
export const toIsoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** "2026-12-24" or a full ISO date → local Date at noon, or null. */
export function fromIsoDay(v: string | null | undefined): Date | null {
  const m = v?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : null;
}

const styles = StyleSheet.create({
  box: { gap: Space.md, padding: Space.lg, borderRadius: Radius.lg, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  check: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: ACCENT, borderColor: ACCENT },
});
