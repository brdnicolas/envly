// Wish "précisions" (size, colour…). Mirrors apps/web/src/lib/wish-options.ts (the API validates the same rules).

export type WishOption = { label: string; value: string };

export const MAX_WISH_OPTIONS = 6;
/** Quick-add labels, in display priority: these avoid a wrong purchase, so they come first. */
export const OPTION_PRESETS = ['Taille', 'Pointure', 'Couleur'] as const;

/** Stored options → display order: presets first (Taille, Pointure, Couleur), then the owner's order. */
export function sortedOptions(options: WishOption[] | null | undefined): WishOption[] {
  const list = (options ?? []).filter((o) => o?.label && o?.value);
  const rank = (o: WishOption) => {
    const i = OPTION_PRESETS.findIndex((p) => p.toLowerCase() === o.label.toLowerCase());
    return i === -1 ? OPTION_PRESETS.length : i;
  };
  return list.map((o, i) => ({ o, i })).sort((a, b) => rank(a.o) - rank(b.o) || a.i - b.i).map(({ o }) => o);
}

/** Editor rows → API payload. */
export function cleanOptions(v: WishOption[]): WishOption[] {
  return v.map((o) => ({ label: o.label.trim(), value: o.value.trim() })).filter((o) => o.label && o.value);
}
