// Incoming links: share-extension payloads and Universal / App Links from envly.fr.
//  - expo-share-intent opens the app with `envly://dataUrl=…`: not a screen, land on home
//    and let <ShareHandler /> pick the shared content up.
//  - https://www.envly.fr/w/<slug> (public list) → /collection/<slug> (the API accepts a slug)
//  - https://www.envly.fr/u/<slug> (profile)     → /user/<slug>
//  - other envly.fr paths (/s/<code>, /collection/<id>…) keep their path.
// Anything else is returned untouched: the dev client launches the app with envly://?__expo_url=…
// (or envly://expo-development-client/…), which must not be turned into a screen path.
// Plain string matching on purpose: React Native's URL implementation doesn't parse every link reliably.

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
  if (path.includes('dataUrl=')) return '/';

  const web = path.match(WEB_LINK);
  if (web) return mapPath(web[1] ?? '/', web[2] ?? '');

  // Already a router path (/collection/…, /w/…, /santa/chat?…).
  if (path.startsWith('/')) return SHORT_PATH.test(path) ? mapPath(path) : path;

  return path;
}
