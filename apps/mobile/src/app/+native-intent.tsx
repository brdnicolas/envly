// Incoming links: share-extension payloads, the sign-in redirect and Universal / App Links from envly.fr.
//  - expo-share-intent opens the app with `envly://dataUrl=…`: not a screen, land on home
//    and let <ShareHandler /> pick the shared content up.
//  - envly:///auth?token=…&state=… (end of the browser sign-in on Android) → /auth?token=…&state=…
//  - https://www.envly.fr/w/<slug> (public list) → /collection/<slug> (the API accepts a slug)
//  - https://www.envly.fr/u/<slug> (profile)     → /user/<slug>
//  - /s/<code> and /collection/<id> exist in the app as-is.
// The router needs a path ("/auth?…"): a full "envly://…" or "https://…" URL matches no screen.
const OUR_HOSTS = new Set(['www.envly.fr', 'envly.fr']);

export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  if (path.includes('dataUrl=')) return '/';
  let url: URL;
  try {
    url = new URL(path, 'https://www.envly.fr');
  } catch {
    return path;
  }
  // Leave other schemes alone (dev client, Expo Go…), only rewrite our own links and plain paths.
  const ours = url.protocol === 'envly:' || (url.protocol === 'https:' && OUR_HOSTS.has(url.hostname));
  if (!ours) return path;

  // envly://auth?… parses "auth" as a host, envly:///auth?… as a path: accept both.
  const pathname = url.protocol === 'envly:' && url.hostname ? `/${url.hostname}${url.pathname === '/' ? '' : url.pathname}` : url.pathname;
  const m = pathname.match(/^\/(w|u)\/([^/?#]+)/);
  if (m) return m[1] === 'w' ? `/collection/${m[2]}` : `/user/${m[2]}`;
  return `${pathname}${url.search}`;
}
