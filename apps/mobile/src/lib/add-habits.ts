import * as SecureStore from 'expo-secure-store';

/**
 * How the user adds wishes, to nudge them from "copy the link, paste it in Envly"
 * to "Partager → Envly" from the shop (faster, and photo / price come from the page itself).
 * Device-local on purpose: a hint, not account data.
 */
type Habits = { pasted: number; shared: boolean };

const KEY = 'envly.addHabits';
/** Pasted-link adds after which the tip shows (then never again). */
const TIP_AT = [1, 3];

async function read(): Promise<Habits> {
  try {
    return { pasted: 0, shared: false, ...(JSON.parse((await SecureStore.getItemAsync(KEY)) ?? '{}') as Partial<Habits>) };
  } catch {
    return { pasted: 0, shared: false };
  }
}

/**
 * Record a successful add. Returns what to show:
 * - 'celebrate': first wish added from the share sheet;
 * - 'tip': a pasted link, and they never used the share sheet (1st and 3rd time only).
 */
export async function recordAdd(via: 'share' | 'paste' | 'manual'): Promise<'celebrate' | 'tip' | null> {
  if (via === 'manual') return null;
  const h = await read();
  if (via === 'share') {
    if (h.shared) return null;
    await SecureStore.setItemAsync(KEY, JSON.stringify({ ...h, shared: true })).catch(() => {});
    return 'celebrate';
  }
  if (h.shared) return null;
  const pasted = h.pasted + 1;
  await SecureStore.setItemAsync(KEY, JSON.stringify({ ...h, pasted })).catch(() => {});
  return TIP_AT.includes(pasted) ? 'tip' : null;
}
