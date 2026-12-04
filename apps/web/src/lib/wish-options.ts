// Wish "précisions" (size, colour…): what a gift-giver must not get wrong.
// Kept free of "@/" imports: the scraper (plain Node) uses it too.

export type WishOption = { label: string; value: string };

export const MAX_WISH_OPTIONS = 6;
const MAX_LABEL = 24;
const MAX_VALUE = 60;

/** Quick-add labels, in display priority: these avoid a wrong purchase, so they come first. */
export const OPTION_PRESETS = ["Taille", "Pointure", "Couleur"] as const;

/** Clean untrusted input: trimmed, capped, empty values dropped. `undefined` when the shape is wrong. */
export function parseWishOptions(input: unknown): WishOption[] | undefined {
  if (input == null) return [];
  if (!Array.isArray(input)) return undefined;
  const out: WishOption[] = [];
  for (const o of input) {
    if (!o || typeof o !== "object") return undefined;
    const { label, value } = o as Record<string, unknown>;
    if (typeof label !== "string" || typeof value !== "string") return undefined;
    const l = label.trim().slice(0, MAX_LABEL);
    const v = value.trim().slice(0, MAX_VALUE);
    if (l && v) out.push({ label: l, value: v });
  }
  return out.slice(0, MAX_WISH_OPTIONS);
}

/** Stored JSON → options, sorted with the presets first (Taille, Pointure, Couleur), others in the owner's order. */
export function wishOptions(stored: unknown): WishOption[] {
  const list = parseWishOptions(stored) ?? [];
  const rank = (o: WishOption) => {
    const i = OPTION_PRESETS.findIndex((p) => p.toLowerCase() === o.label.toLowerCase());
    return i === -1 ? OPTION_PRESETS.length : i;
  };
  return list.map((o, i) => ({ o, i })).sort((a, b) => rank(a.o) - rank(b.o) || a.i - b.i).map(({ o }) => o);
}
