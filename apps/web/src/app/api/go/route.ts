import { after, NextResponse } from "next/server";
import { buildAffiliateUrl, domainOf } from "@/lib/affiliate";
import { prisma } from "@/lib/prisma";

/**
 * Product link redirect (affiliate links): /api/go?url=<shop url>.
 * Only redirects to product links that exist on a wish, so envly.fr can't be used as an open
 * redirect (phishing links that look like they come from us). Each click is counted, anonymously.
 */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("url");
  const home = NextResponse.redirect(new URL("/", req.url));
  if (!raw) return home;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return home;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return home;

  const wish = await prisma.wish.findFirst({ where: { url: raw }, select: { id: true } });
  if (!wish) return home;

  const target = buildAffiliateUrl(raw);
  after(() =>
    prisma.affiliateClick
      .create({ data: { domain: domainOf(raw), network: target.network, wishId: wish.id } })
      .catch(() => {})
  );

  return NextResponse.redirect(target.url, { status: 302 });
}
