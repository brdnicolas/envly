/**
 * Affiliate links: product clicks go through /api/go, which rewrites the shop URL here.
 * Order: Amazon (direct), then Awin merchants, then Skimlinks for every other shop, else the plain link.
 * Configured with environment variables only (see apps/web/.env.example).
 */

export type Network = "amazon" | "awin" | "skimlinks" | "none";

const AMAZON_TAG = process.env.AMAZON_AFFILIATE_TAG || ""; // e.g. "envly-21"
const AWIN_PUBLISHER_ID = process.env.AWIN_PUBLISHER_ID || ""; // e.g. "123456"
const SKIMLINKS_ID = process.env.SKIMLINKS_ID || ""; // e.g. "123456X1234567"

/** AWIN_MERCHANTS="fnac.com:12345,darty.com:6789": shop domain → Awin advertiser id (once accepted by the merchant). */
function awinMerchants(): [string, string][] {
  return (process.env.AWIN_MERCHANTS ?? "")
    .split(",")
    .map((pair) => pair.trim().split(":").map((s) => s.trim()) as [string, string])
    .filter(([domain, id]) => domain && /^\d+$/.test(id ?? ""));
}

export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

/** "shop.fnac.com" matches "fnac.com"; "notfnac.com" does not. */
const matches = (domain: string, root: string) => domain === root || domain.endsWith(`.${root}`);
const isAmazon = (domain: string) => /(^|\.)amazon\.[a-z.]+$/.test(domain) || domain === "amzn.to" || domain === "amzn.eu";

export function buildAffiliateUrl(originalUrl: string): { url: string; network: Network } {
  const domain = domainOf(originalUrl);

  if (AMAZON_TAG && isAmazon(domain) && !domain.startsWith("amzn.")) {
    const u = new URL(originalUrl);
    u.searchParams.set("tag", AMAZON_TAG);
    return { url: u.toString(), network: "amazon" };
  }

  if (AWIN_PUBLISHER_ID) {
    const merchant = awinMerchants().find(([root]) => matches(domain, root));
    if (merchant) {
      return {
        url: `https://www.awin1.com/cread.php?awinmid=${merchant[1]}&awinaffid=${AWIN_PUBLISHER_ID}&ued=${encodeURIComponent(originalUrl)}`,
        network: "awin",
      };
    }
  }

  // Catch-all for the long tail of shops (Skimlinks only pays where it has a deal, harmless elsewhere).
  // Amazon short links stay plain: Amazon forbids affiliate redirects through third parties.
  if (SKIMLINKS_ID && !isAmazon(domain)) {
    return {
      url: `https://go.skimresources.com/?id=${encodeURIComponent(SKIMLINKS_ID)}&xs=1&url=${encodeURIComponent(originalUrl)}`,
      network: "skimlinks",
    };
  }

  return { url: originalUrl, network: "none" };
}
