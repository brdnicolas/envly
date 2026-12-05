import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Icon, Icons } from '@/components/icon';
import { keyboardDoneProps, Txt } from '@/components/primitives';
import { Colors, Fonts, Radius, Space, Type } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { MAX_WISH_OPTIONS, OPTION_PRESETS, sortedOptions, type WishOption } from '@/lib/wish-options';

/** Values shown on a card before "+N": one line per wish, whatever the count. */
const CARD_VALUES = 2;
/** Rows shown in the detail before "Voir les N autres". */
const DETAIL_ROWS = 4;

/**
 * Card overlay: dark pills on the photo's bottom-left ("Taille M", "Couleur Noir", "+2"), like the owner chip
 * of the friends feed. The label is dimmed so the value reads first; one row, never wraps.
 */
export function WishOptionsPills({ options }: { options: WishOption[] | null | undefined }) {
  const list = sortedOptions(options);
  if (!list.length) return null;
  const rest = list.length - CARD_VALUES;
  const pills: { label?: string; value: string }[] = [...list.slice(0, CARD_VALUES), ...(rest > 0 ? [{ value: `+${rest}` }] : [])];
  return (
    <View style={styles.pills} pointerEvents="none" accessibilityLabel={list.map((o) => `${o.label} ${o.value}`).join(', ')}>
      {pills.map((p, i) => (
        <View key={i} style={[styles.pill, i === CARD_VALUES && { flexShrink: 0 }]}>
          <Txt variant="micro" numberOfLines={1} style={styles.pillLabel}>
            {p.label ? <Txt variant="micro" style={styles.pillKey}>{`${p.label} `}</Txt> : null}
            {p.value}
          </Txt>
        </View>
      ))}
    </View>
  );
}

/** Detail: "Taille ……… M" rows, the first 4 then "Voir les N autres". */
export function WishOptionsList({ options }: { options: WishOption[] | null | undefined }) {
  const [all, setAll] = useState(false);
  const list = sortedOptions(options);
  if (!list.length) return null;
  const hidden = list.length - DETAIL_ROWS;
  return (
    <View style={styles.list}>
      {(all ? list : list.slice(0, DETAIL_ROWS)).map((o, i) => (
        <View key={i} style={[styles.row, i > 0 && styles.rowBorder]}>
          <Txt variant="callout" color="text2">
            {o.label}
          </Txt>
          <Txt variant="callout" style={{ flexShrink: 1, textAlign: 'right', fontFamily: Fonts.semibold }}>
            {o.value}
          </Txt>
        </View>
      ))}
      {hidden > 0 && (
        <Pressable onPress={() => setAll(!all)} hitSlop={8} style={[styles.row, styles.rowBorder]} accessibilityRole="button">
          <Txt variant="footnote" color="text2">
            {all ? 'Voir moins' : hidden > 1 ? `Voir les ${hidden} autres` : 'Voir l’autre'}
          </Txt>
          <Icon name={Icons.chevronDown} size={11} color={Colors.text2} />
        </Pressable>
      )}
    </View>
  );
}

/** Form field: quick-add Taille / Pointure / Couleur / Autre, then one row per detail. */
export function WishOptionsEditor({ value, onChange }: { value: WishOption[]; onChange: (v: WishOption[]) => void }) {
  const used = new Set(value.map((o) => o.label.trim().toLowerCase()));
  const set = (i: number, patch: Partial<WishOption>) => onChange(value.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  const chips = [...OPTION_PRESETS.filter((p) => !used.has(p.toLowerCase())), 'Autre'];

  return (
    <View style={{ gap: Space.sm }}>
      <Txt variant="callout">Précisions (optionnel)</Txt>
      {value.map((o, i) => (
        <View key={i} style={styles.editRow}>
          <TextInput
            value={o.label}
            onChangeText={(label) => set(i, { label })}
            placeholder="Matière"
            placeholderTextColor={Colors.text3}
            selectionColor={Colors.text}
            keyboardAppearance="dark"
            {...keyboardDoneProps}
            maxLength={24}
            style={[styles.input, styles.labelInput]}
            accessibilityLabel="Nom de la précision"
          />
          <TextInput
            value={o.value}
            onChangeText={(v) => set(i, { value: v })}
            placeholder={o.label === 'Taille' ? 'M' : o.label === 'Pointure' ? '42' : o.label === 'Couleur' ? 'Noir' : 'Laine'}
            placeholderTextColor={Colors.text3}
            selectionColor={Colors.text}
            keyboardAppearance="dark"
            {...keyboardDoneProps}
            maxLength={60}
            autoFocus={!o.value && i === value.length - 1}
            style={[styles.input, { flex: 1 }]}
            accessibilityLabel={o.label || 'Valeur'}
          />
          <Pressable onPress={() => onChange(value.filter((_, j) => j !== i))} hitSlop={8} style={styles.remove} accessibilityLabel="Retirer">
            <Icon name={Icons.close} size={14} color={Colors.text2} />
          </Pressable>
        </View>
      ))}
      {value.length < MAX_WISH_OPTIONS && (
        <View style={styles.chips}>
          {chips.map((p) => (
            <Pressable
              key={p}
              onPress={() => {
                haptic.select();
                onChange([...value, { label: p === 'Autre' ? '' : p, value: '' }]);
              }}
              style={({ pressed }) => [styles.chip, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityLabel={`Ajouter ${p}`}>
              <Icon name={Icons.plus} size={12} color={Colors.text} />
              <Txt variant="footnote" style={{ fontFamily: Fonts.medium }}>
                {p}
              </Txt>
            </Pressable>
          ))}
        </View>
      )}
      {value.length === 0 && (
        <Txt variant="footnote" color="text3">
          Ce qui évite une erreur à celui qui offre.
        </Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pills: { position: 'absolute', left: 8, right: 8, bottom: 8, flexDirection: 'row', gap: 4, overflow: 'hidden' },
  pill: { flexShrink: 1, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(10,10,10,0.72)' },
  pillLabel: { color: '#FFFFFF', fontFamily: Fonts.semibold },
  pillKey: { color: 'rgba(255,255,255,0.6)', fontFamily: Fonts.regular },
  list: { borderRadius: Radius.lg, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: Space.lg },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Space.md, paddingVertical: 12 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  // Same look as the house Field.
  input: {
    ...Type.body,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: 'rgba(255,255,255,0.03)',
    color: Colors.text,
  },
  labelInput: { width: 108, color: Colors.text2 },
  remove: { width: 32, height: 48, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
  },
});
