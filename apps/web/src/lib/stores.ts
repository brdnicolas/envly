/** Store pages of the mobile app. The App Store link needs NEXT_PUBLIC_APP_STORE_ID (numeric id, App Store Connect). */
export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=fr.envly.app";
export const APP_STORE_URL = process.env.NEXT_PUBLIC_APP_STORE_ID
  ? `https://apps.apple.com/fr/app/id${process.env.NEXT_PUBLIC_APP_STORE_ID}`
  : "https://apps.apple.com/fr/search?term=Envly";
