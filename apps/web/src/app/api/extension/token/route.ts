import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createMobileToken } from "@/lib/mobile-token";

/**
 * Browser extension sign-in. Safari doesn't reliably send the envly.fr session cookie with an
 * extension's requests, so the extension's content script, running on envly.fr itself, swaps the
 * cookie session for a bearer token here and hands it to the extension (see apps/extension).
 * Same-origin only: another site can't mint (or read) a token with the visitor's cookie.
 */
export async function POST(req: Request) {
  const site = req.headers.get("sec-fetch-site");
  const origin = req.headers.get("origin");
  const sameOrigin = site ? site === "same-origin" : !!origin && new URL(origin).host === new URL(req.url).host;
  if (!sameOrigin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, name: true, image: true },
  });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  return NextResponse.json({ token: await createMobileToken(user) }, { headers: { "Cache-Control": "no-store" } });
}
