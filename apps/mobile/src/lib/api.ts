const PROD_API = 'https://www.envly.fr';
// Dev builds may point at a local server (.env.development.local); release builds always talk to envly.fr.
export const API_URL = (__DEV__ ? (process.env.EXPO_PUBLIC_API_URL ?? PROD_API) : PROD_API).replace(/\/$/, '');

let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export const authHeaders = (): Record<string, string> => (authToken ? { Authorization: `Bearer ${authToken}` } : {});

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function setOnUnauthorized(fn: (() => void) | null) {
  onUnauthorized = fn;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const MESSAGES: Record<string, string> = {
  'Invalid credentials': 'Email ou mot de passe incorrect.',
  'Email and password required': 'Email et mot de passe requis.',
  'Email already in use': 'Cet email est déjà utilisé.',
  'Name is required': 'Le nom est requis.',
  'Title and collection are required': 'Le titre et la collection sont requis.',
  'Could not extract product info. Please fill in the details manually.': 'Impossible de lire ce produit. Complétez les infos manuellement.',
  'Failed to fetch URL. Please fill in the details manually.': 'Ce site bloque la lecture automatique. Complétez les infos manuellement.',
  'Invalid URL.': 'Lien invalide.',
};

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return MESSAGES[e.message] ?? e.message;
  // Network failure: TypeError from React Native's fetch, "fetch failed: …" from expo/fetch.
  if (e instanceof TypeError || (e instanceof Error && /^(fetch failed|network request failed)/i.test(e.message))) {
    // In development the app talks to EXPO_PUBLIC_API_URL: say which server could not be reached.
    return __DEV__ ? `Pas de connexion au serveur (${API_URL}). Le serveur est-il lancé ?` : 'Pas de connexion au serveur.';
  }
  if (e instanceof Error && e.message) return e.message;
  return 'Une erreur est survenue.';
}

type Options = { method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'; body?: unknown };

export async function api<T>(path: string, { method = 'GET', body }: Options = {}): Promise<T> {
  const res = await fetch(API_URL + path, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (res.status === 401 && authToken) onUnauthorized?.();
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Erreur ${res.status}`);
  return data as T;
}

/** Opens product links through the site's /api/go redirect (affiliate links). */
export const productLink = (url: string) => `${API_URL}/api/go?url=${encodeURIComponent(url)}`;
export const publicCollectionUrl = (slug: string) => `${API_URL}/w/${slug}`;
/** Secret link of a private list: opens it for anyone, without an account. */
export const privateCollectionUrl = (slug: string, key: string) => `${API_URL}/w/${slug}?k=${encodeURIComponent(key)}`;
/** API path of a list; `k` = share key when it was opened from a private link. */
export const collectionPath = (id: string, k?: string | null) => `/api/collections/${id}${k ? `?k=${encodeURIComponent(k)}` : ''}`;
export const publicProfileUrl = (slug: string) => `${API_URL}/u/${slug}`;

export function formatPrice(price: number | null | undefined, currency = 'EUR') {
  if (price == null) return null;
  try {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(price);
  } catch {
    return `${price.toFixed(2)} €`;
  }
}

/** Extracts the first http(s) URL from shared text ("Regarde ça https://…"). */
export function extractUrl(text: string | null | undefined): string | null {
  const m = text?.match(/https?:\/\/[^\s<>"]+/i);
  return m ? m[0].replace(/[),.;]+$/, '') : null;
}
