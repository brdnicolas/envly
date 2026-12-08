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

# The converter doesn't always derive the extension's id from the app's: Xcode then refuses to build
# ("Embedded binary's bundle identifier is not prefixed with the parent app's"). Pin both.
PBX=$(find safari -name project.pbxproj -path "*.xcodeproj/*" | head -1)
perl -pi -e 's/PRODUCT_BUNDLE_IDENTIFIER = "?[^;"]*Extension[^;"]*"?;/PRODUCT_BUNDLE_IDENTIFIER = fr.envly.safari.Extension;/; s/PRODUCT_BUNDLE_IDENTIFIER = "?(?![^;"]*Extension)[^;"]*"?;/PRODUCT_BUNDLE_IDENTIFIER = fr.envly.safari;/' "$PBX"
grep -o 'PRODUCT_BUNDLE_IDENTIFIER = [^;]*' "$PBX" | sort -u
echo "✓ apps/extension/safari/Envly (v$VERSION) : open safari/Envly/Envly.xcodeproj"
