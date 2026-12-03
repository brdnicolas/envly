# Mobile app (iOS)

Expo SDK 58 + React Native, file-based routing with expo-router (`apps/mobile/src/app`).

## Run in the simulator

```bash
cp apps/mobile/.env.example apps/mobile/.env.development.local   # dev builds → local API
yarn dev                   # web/API on :3000, in another terminal
yarn ios                   # build + launch in the iOS simulator
yarn dev:mobile            # later: only restart Metro
```

- `EXPO_PUBLIC_API_URL` is only read in **dev builds**. Release builds always use `https://www.envly.fr` (`src/lib/api.ts`).
- Expo Go is not supported (native modules: share extension, notifications, secure store…). Use a dev build.

## Install on your own iPhone (free Apple account)

1. Plug the iPhone in, unlock it, trust the Mac.
2. `yarn ios:device`: builds a Release and installs it (`apps/mobile/scripts/install-iphone.sh`).
3. First time only: on the iPhone, *Réglages → Général → VPN et gestion de l'appareil* → trust your developer certificate.

With a free account the signature lasts **7 days**: run the command again to renew it.

## Push notifications

The code is in place (`src/lib/push.ts`, server side `apps/web/src/lib/push.ts`). To send real pushes you need:

1. The **Apple Developer Program** (99 €/year): free accounts cannot sign the push entitlement.
2. `yarn dlx eas-cli init` in `apps/mobile` to get an EAS `projectId`.
3. Builds made with `ENVLY_PUSH=1` (adds the `aps-environment` entitlement, see `plugins/with-optional-push.js`).

The app asks for permission with context: a card on the home screen, and when creating or joining a Secret Santa.

## Native project

`apps/mobile/ios` is generated (Continuous Native Generation) and git-ignored. Configure native behaviour in `app.json` / config plugins, then:

```bash
cd apps/mobile && yarn expo prebuild -p ios && (cd ios && pod install)
```

## Publishing (App Store)

With EAS, once the paid Apple account is active:

```bash
yarn deploy:ios     # from the repo root: checks, EAS build, upload to App Store Connect (TestFlight)
```

It refuses to run with uncommitted changes (EAS builds the committed code) and warns if the branch isn't pushed
(the app talks to www.envly.fr, which must already have the matching API). Under the hood:
`yarn dlx eas-cli build --platform ios --profile production --auto-submit`.

- The `production` profile builds with `ENVLY_PUSH=1` (push entitlement on): it needs the paid account.
- Over-the-air JS updates (`eas update`) would need `expo-updates`, which is not installed yet: every change ships as a new build.
- Before the first review: demo account for Apple, privacy URL (`https://www.envly.fr/privacy.html`), account deletion in-app (Profil → Supprimer mon compte, already there), App Privacy form.

## Versioning

Two numbers, both automatic:

| | Example | Who sees it | Handled by |
| --- | --- | --- | --- |
| Build number | 4, 5, 6… | Apple / TestFlight | EAS, on every build (`eas.json → autoIncrement`, `appVersionSource: remote`) |
| Version | 1.0.0 → 1.1.0 | App Store users | `yarn release:ios` |

- `yarn deploy:ios`: new build, **same version** (TestFlight, fixes during a review).
- `yarn release:ios`: **new version** for the App Store. From the commits touching `apps/mobile` since the last
  `mobile-vX.Y.Z` tag: `feat!:`/`BREAKING CHANGE` → major, `feat:` → minor, otherwise patch. It shows the version and a
  draft of the "What's new" text, asks for confirmation, updates `app.json`, commits `chore(release): mobile vX.Y.Z`,
  tags, pushes, then builds and uploads. Force the bump with `yarn release:ios minor`; preview with `--dry-run`.
- First run (no tag yet): releases the current `app.json` version as is and tags it.
- Apple needs a higher version for every new App Store submission once a version is live.

## Publishing (Google Play)

```bash
yarn deploy:android   # from the repo root: checks, EAS build (.aab), upload to Google Play if a key is set
```

1. **First release, by hand** (Google requires it): download the `.aab` from the EAS build page and upload it in the
   Play Console → *Test → Closed testing → Create release*. New personal accounts must run a **closed test with
   12+ testers for 14 days** before production access.
2. **Automatic uploads afterwards**: Google Cloud → service account with access to the app in Play Console →
   JSON key saved as `apps/mobile/google-play-key.json` (git-ignored). `yarn deploy:android` then uploads to the
   *internal testing* track (`eas.json → submit.production.android`); promote it from the Play Console.
3. **Push on Android** goes through Firebase Cloud Messaging: create a Firebase project with an Android app
   `fr.envly.app`, put `google-services.json` in `apps/mobile/` (picked up by `app.config.js`), and give EAS the
   FCM V1 service-account key (`yarn dlx eas-cli credentials` → Android → Push Notifications).

Android-specific UI: the list "…" menu is an alert-style list, the Secret Santa date uses the Material 3 picker
(`@expo/ui/jetpack-compose`), the "Ajouter" pill has no Liquid Glass, and Sign in with Apple is hidden.

## Brand assets

Icons, splash and the header mark are generated: `yarn brand` (source: `scripts/brand/render.mjs`).

## Sign-in (all in the app, no browser)

- **Email**: the app's own form (`src/app/email-auth.tsx`) calls `/api/auth/mobile/register` (sign-up, signs in at once) and `/api/auth/mobile` (sign-in). "Mot de passe oublié" opens `/forgot-password` on the website.
- **Google**: native account picker (`@react-native-google-signin/google-signin`). The app asks for an ID token for the **web** OAuth client; `/api/auth/mobile/google` verifies it against Google's keys and accepts the web, iOS and Android client ids (`apps/web/src/app/api/auth/mobile/google/route.ts`). The iOS client's reversed id is the `iosUrlScheme` of the plugin in `app.json`. Android clients are matched by Google from the package `fr.envly.app` + SHA-1: one for the Play signing key, one for the debug key.
- **Apple**: native Sign in with Apple on iOS (`/api/auth/mobile/apple`); hidden on Android.

Adding or changing a native sign-in module needs a new native build (`yarn ios`, `yarn workspace @envly/mobile android`, EAS).

## Over-the-air updates (EAS Update)

JavaScript-only changes (screens, copy, fixes) go to the store apps without a new build or review:

```bash
yarn update "fix: birthday picker"
```

- Store builds check for an update when the app opens and apply it on the next launch.
- An update only reaches builds with the same native code (`runtimeVersion: fingerprint` in `app.json`).
  After a native change (new native library, `app.json` plugin, permission, icon…), ship a new build
  (`yarn release:ios`, `yarn deploy:android`); updates then target that build.
- Builds made before expo-updates was added (≤ 1.2.0 build 3) never receive updates.
- Free EAS plan: about 1,000 monthly active updated users; beyond that, apps keep working, they just
  stop receiving updates until the next month (see expo.dev/pricing).
