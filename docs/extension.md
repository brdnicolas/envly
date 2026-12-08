# Browser extension (Chrome and Safari)

Manifest V3, no build step: `apps/extension` is loaded as-is.

| File | Role |
| --- | --- |
| `manifest.json` | Permissions, version |
| `background.js` | Calls the Envly API (lists, add wish, already-added check) with the user's token, else the session cookie |
| `content.js` | Detects product pages, reads title/price/photos, shows the button and the in-page panel (Shadow DOM, isolated from the site's CSS) |
| `popup.*` | Toolbar button: opens the panel on the current tab |
| `store/` | Chrome Web Store listing: description, screenshots, promo images (not shipped in the package) |

Behaviour:
- On **Amazon**, the button is drawn under "Acheter cet article". It sits in an overlay layer, not inside Amazon's buy box, with a low z-index so Amazon's zoom and menus stay above it.
- On other shops, a small floating button appears bottom-right, only on product pages.
- The user must be signed in on www.envly.fr in the same browser.

Sign-in: on www.envly.fr, the content script swaps the site's session for a bearer token (`POST /api/extension/token`, same-origin only) and the extension keeps it in `chrome.storage.local`. Safari needs this: it doesn't reliably send site cookies with extension requests. The token is re-minted every 12 h, on account change, and dropped when the user is signed out of envly.fr. Without a token (Chrome before the first visit), the session cookie is used.

## Develop

1. `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select `apps/extension`.
2. After each change, click the reload arrow on the Envly card, then reload the shop page.

## Publish

```bash
yarn extension:zip        # → apps/extension/dist/envly-extension.zip
```

1. Bump `version` in `manifest.json` (the store refuses an existing version).
2. [Developer console](https://chrome.google.com/webstore/devconsole) → Envly → **Package** → upload the zip.
3. **Store listing**: text in [`store/listing.md`](../apps/extension/store/listing.md); images in `store/`:
   - Screenshots (1280×800): `capture-1.jpg` … `capture-5.jpg`, in order
   - Small promo tile (440×280): `promo-tile-440x280.jpg`
   - Marquee (1400×560): `marquee-1400x560.jpg`
   - Icon (128×128): `store-icon-128.png`
4. Submit for review.

## Safari (Mac)

Same code: Safari runs the Manifest V3 extension as-is. It ships inside a small Mac app, published on the Mac App Store with the Apple Developer account already used for the iOS app.

```bash
yarn extension:safari     # Mac + Xcode → apps/extension/safari/Envly/Envly.xcodeproj (git-ignored)
```

1. Bump `version` in `manifest.json`, then run the command above.
2. Open the Xcode project, select the **Envly** target and the **Envly Extension** target, and in *Signing & Capabilities* pick your team (bundle ids `fr.envly.safari` and `fr.envly.safari.Extension`).
3. Try it: run the app (▶), then Safari → *Réglages* → *Extensions* → enable Envly and allow it on all websites. Unsigned builds also need *Développement* → *Autoriser les extensions non signées*.
4. Publish: in App Store Connect create a **macOS** app with bundle id `fr.envly.safari`, then in Xcode *Product* → *Archive* → *Distribute App* → App Store Connect. Fill the listing (text from `store/listing.md`, 1280×800 screenshots fit the Mac store) and submit for review.
