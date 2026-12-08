import { randomBytes } from "crypto";

/** Secret of a private list's share link (/w/<slug>?k=<key>): 128 bits, URL-safe. */
export const newShareKey = () => randomBytes(16).toString("base64url");

/** True when `key` opens this private list. */
export const keyOpens = (shareKey: string | null | undefined, key: string | null | undefined) =>
  !!shareKey && !!key && shareKey === key;
