# Envly browser extension (Chrome, Safari)

Manifest V3, no build step. Load `apps/extension` unpacked in `chrome://extensions`.

```bash
yarn extension:zip      # from the repo root → apps/extension/dist/envly-extension.zip
yarn extension:safari   # Mac + Xcode → apps/extension/safari/ (Safari app to publish on the Mac App Store)
```

Full guide and Web Store publishing: [docs/extension.md](../../docs/extension.md)
