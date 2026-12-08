// Talks to envly.fr for the content script (content scripts can't, because of CORS).
// Auth: the bearer token the content script got on envly.fr (needed on Safari, which doesn't
// reliably send site cookies with extension requests), else the envly.fr session cookie (Chrome).
const ENVLY_URL = "https://www.envly.fr";
const TOKEN_KEY = "envlyToken";
const REFRESH_AFTER = 12 * 3600 * 1000; // re-mint on envly.fr at most twice a day

const getToken = async () => (await chrome.storage.local.get(TOKEN_KEY))[TOKEN_KEY] ?? null;

async function call(path, init = {}) {
  const saved = await getToken();
  const res = await fetch(`${ENVLY_URL}${path}`, {
    ...init,
    credentials: saved ? "omit" : "include",
    headers: { "Content-Type": "application/json", ...(saved && { Authorization: `Bearer ${saved.token}` }) },
  });
  if (res.status === 401 && saved) {
    // Expired or revoked token: forget it and fall back to the cookie.
    await chrome.storage.local.remove(TOKEN_KEY);
    return call(path, init);
  }
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    switch (message.type) {
      case "CHECK_URL":
        return call(`/api/wishes/check?url=${encodeURIComponent(message.url)}`);
      case "GET_COLLECTIONS":
        return call("/api/collections");
      case "ADD_WISH":
        return call("/api/wishes", { method: "POST", body: JSON.stringify(message.wish) });
      case "OPEN":
        await chrome.tabs.create({ url: `${ENVLY_URL}${message.path}` });
        return { ok: true };
      // From the content script on envly.fr.
      case "TOKEN_STALE": {
        const saved = await getToken();
        // Missing, old, or another account signed in on envly.fr since.
        return { ok: true, stale: !saved || saved.userId !== message.userId || Date.now() - saved.at > REFRESH_AFTER };
      }
      case "SET_TOKEN":
        if (message.token) await chrome.storage.local.set({ [TOKEN_KEY]: { token: message.token, userId: message.userId, at: Date.now() } });
        else await chrome.storage.local.remove(TOKEN_KEY); // signed out on envly.fr
        return { ok: true };
      default:
        return { ok: false };
    }
  })()
    .then(sendResponse)
    .catch(() => sendResponse({ ok: false, status: 0, data: {} }));
  return true; // async response
});
