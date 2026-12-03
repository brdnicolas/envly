// Incoming links: share-extension payloads, the sign-in redirect and Universal / App Links from envly.fr.
//  - expo-share-intent opens the app with `envly://dataUrl=…`: not a screen, land on home
//    and let <ShareHandler /> pick the shared content up.
//  - envly:///auth?token=…&state=… (end of the browser sign-in on Android) → /auth?token=…&state=…
//  - https://www.envly.fr/w/<slug> (public list) → /collection/<slug> (the API accepts a slug)
//  - https://www.envly.fr/u/<slug> (profile)     → /user/<slug>
//  - other envly.fr paths (/s/<code>, /collection/<id>…) keep their path.
// Anything else is returned untouched: the dev client launches the app with envly://?__expo_url=…
// (or envly://expo-development-client/…), which must not be turned into a screen path.
// Plain string matching on purpose: React Native's URL implementation doesn't parse custom schemes
// like envly:///auth reliably.

/** envly://auth?…, envly:///auth?…, envly:auth?… → the query string ("?token=…&state=…"). */
const AUTH_LINK = /^envly:\/{0,3}auth\/?(\?[^#]*)?(#.*)?$/i;
/** https://www.envly.fr/<path>?<query> */
const WEB_LINK = /^https?:\/\/(?:www\.)?envly\.fr(\/[^?#]*)?(\?[^#]*)?/i;
/** /w/<slug> and /u/<slug>, with an optional query. */
const SHORT_PATH = /^\/(w|u)\/([^/?#]+)/;

function mapPath(pathname: string, query = '') {
  const m = pathname.match(SHORT_PATH);
  if (m) return m[1] === 'w' ? `/collection/${m[2]}` : `/user/${m[2]}`;
  return `${pathname || '/'}${query}`;
}

export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  const to = route(path);
  if (__DEV__) console.log(`[link] ${path.replace(/token=[^&]+/, 'token=…')} → ${to.replace(/token=[^&]+/, 'token=…')}`);
  return to;
}

function route(path: string) {
  if (path.includes('dataUrl=')) return '/';

  const auth = path.match(AUTH_LINK);
  if (auth) return `/auth${auth[1] ?? ''}`;

  const web = path.match(WEB_LINK);
  if (web) return mapPath(web[1] ?? '/', web[2] ?? '');

  // Already a router path (/collection/…, /w/…, /santa/chat?…).
  if (path.startsWith('/')) return SHORT_PATH.test(path) ? mapPath(path) : path;

  return path;
}
