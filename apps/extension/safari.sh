#!/bin/sh
# Wrap the extension in a macOS app for Safari (Mac only, needs Xcode) → apps/extension/safari/
# Safari extensions ship inside an app: build it in Xcode, then upload it to App Store Connect.
# Re-run after each change to the extension: the project gets a fresh copy of the runtime files.
set -e
cd "$(dirname "$0")"
command -v xcrun >/dev/null || { echo "Xcode est requis (Mac uniquement)."; exit 1; }
VERSION=$(node -p "require('./manifest.json').version")

# Same files as the Chrome zip: store assets, docs and scripts stay out of the app.
STAGE=$(mktemp -d)
cp -R manifest.json background.js content.js popup.html popup.js popup.css icons "$STAGE/"

xcrun safari-web-extension-converter "$STAGE" \
  --project-location safari \
  --app-name "Envly" \
  --bundle-identifier fr.envly.safari \
  --swift --macos-only --copy-resources --no-prompt --no-open --force
rm -rf "$STAGE"
echo "✓ apps/extension/safari/Envly (v$VERSION) : open safari/Envly/Envly.xcodeproj"
