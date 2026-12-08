"use client";

import { useSyncExternalStore } from "react";
import { EXTENSION_URL, SAFARI_EXTENSION_URL } from "@/lib/site";

export { EXTENSION_URL, SAFARI_EXTENSION_URL };

/** The extension's content script sets `data-envly-extension="<version>"` on envly.fr pages. */
function subscribe(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-envly-extension"] });
  return () => obs.disconnect();
}

type Browser = "chromium" | "safari" | null;

/** Desktop browser that can install the extension: Chromium (Web Store) or Safari on a Mac (Mac App Store). */
function detectBrowser(): Browser {
  const ua = navigator.userAgent;
  if (/Mobile|Android|iPhone|iPad/.test(ua)) return null;
  if (/Chrome|Chromium|Edg\//.test(ua)) return "chromium";
  // iPadOS Safari pretends to be a Mac: tell them apart by the touch screen.
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Firefox|FxiOS|OPR\//.test(ua) && navigator.maxTouchPoints < 2) return "safari";
  return null;
}

/**
 * - `installed`: the extension is running in this browser
 * - `supported`: a desktop browser that can install it (`browser` says which store)
 * - `installUrl` / `storeLabel`: where to get it for this browser (Chrome Web Store by default)
 * All false / Chrome during SSR.
 */
export function useExtension() {
  const installed = useSyncExternalStore(
    subscribe,
    () => !!document.documentElement.dataset.envlyExtension,
    () => false
  );
  const browser = useSyncExternalStore<Browser>(() => () => {}, detectBrowser, () => null);
  const safari = browser === "safari";
  return {
    installed,
    supported: browser !== null,
    browser,
    installUrl: safari ? SAFARI_EXTENSION_URL : EXTENSION_URL,
    storeLabel: safari ? "Ajouter à Safari" : "Ajouter à Chrome",
  };
}
