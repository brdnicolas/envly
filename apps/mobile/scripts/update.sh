#!/bin/sh
# Send a JavaScript-only update to the store apps (EAS Update), no App Store / Play review.
# Usage, from the repo root: yarn update "fix: anniversaire"
#
# It only reaches builds with the same native code (runtimeVersion = fingerprint). After a native change
# (new native library, app.json plugin, permissions…), make a new build instead: yarn release:ios / deploy:android.
set -e
cd "$(dirname "$0")/.."

if [ -z "$1" ]; then
  echo "Usage : yarn update \"message (ce qui change)\""
  exit 1
fi

. scripts/deploy-checks.sh

# Same environment as the production build, so the fingerprint matches the store apps.
export EXPO_PUBLIC_API_URL="https://www.envly.fr"
export ENVLY_PUSH="1"

echo "→ Envoi de la mise à jour (canal production)…"
yarn dlx eas-cli update --channel production --environment production --message "$1" --non-interactive
echo "✅ En ligne. Les apps la téléchargent à leur prochain lancement et l'appliquent au suivant."
