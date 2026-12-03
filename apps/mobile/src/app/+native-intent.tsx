// Incoming links: share-extension payloads, the sign-in redirect and Universal / App Links from envly.fr.
//  - expo-share-intent opens the app with `envly://dataUrl=…`: not a screen, land on home
//    and let <ShareHandler /> pick the shared content up.
//  - envly:///auth?token=…&state=… (end of the browser sign-in on Android) → /auth?token=…&state=…
//  - https://www.envly.fr/w/<slug> (public list) → /collection/<slug> (the API accepts a slug)
//  - https://www.envly.fr/u/<slug> (profile)     → /user/<slug>
//  - /s/<code> and /collection/<id> exist in the app as-is.
// Anything else is returned untouched: the dev client launches the app with envly://?__expo_url=…
// (or envly://expo-development-client/…), which must not be turned into a screen path.
const OUR_HOSTS = new Set(['www.envly.fr', 'envly.fr']);

export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  if (path.includes('dataUrl=')) return '/';

  let url: URL;
  try {
    url = new URL(path, 'https://www.envly.fr');
  } catch {
    return path;
  }

  // Sign-in redirect: envly://auth?… parses "auth" as a host, envly:///auth?… as a path.
  if (url.protocol === 'envly:') {
    const isAuth = url.hostname === 'auth' || url.pathname === '/auth' || url.pathname === 'auth';
    return isAuth ? `/auth${url.search}` : path;
  }

  // Universal / App Links (https://www.envly.fr/…) and plain in-app paths.
  const isWebLink = url.protocol === 'https:' && OUR_HOSTS.has(url.hostname) && /^https?:/i.test(path);
  const m = url.pathname.match(/^\/(w|u)\/([^/?#]+)/);
  if (m) return m[1] === 'w' ? `/collection/${m[2]}` : `/user/${m[2]}`;
  return isWebLink ? `${url.pathname}${url.search}` : path;
}
