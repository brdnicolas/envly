import { NextResponse } from "next/server";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { createMobileToken, MOBILE_TOKEN_MAX_AGE } from "@/lib/mobile-token";
import { prisma } from "@/lib/prisma";

// Native Google sign-in from the app (no browser): the app sends the ID token Google gave it,
// we verify it against Google's public keys, then find (or create) the user and return the mobile JWT.
//
// Account matching, like Sign in with Apple and the website's Google sign-in:
//   1. an Account row (provider "google", providerAccountId = Google's stable user id `sub`)
//   2. an existing user with the same verified email (email/password or Apple first) → linked
//   3. otherwise a new user.

const GOOGLE_KEYS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

/** OAuth client ids allowed as `aud`: the web client the app asks tokens for, plus the platform clients. Public values. */
const AUDIENCES = [
  "223612098881-n0mlitl1o6rshsvo7ukqaa9hiiajle3k.apps.googleusercontent.com", // web (used by the app's native sign-in)
  "223612098881-2k5jtq00dsdfdv0t4s2m5hi19r3fm6rs.apps.googleusercontent.com", // iOS
  "223612098881-ro8l4rg0jeonvku0c2ad9s1t53dj2c5g.apps.googleusercontent.com", // Android
  ...(process.env.GOOGLE_CLIENT_ID ? [process.env.GOOGLE_CLIENT_ID] : []), // website sign-in
];

type GoogleClaims = { sub: string; email?: string; email_verified?: boolean; name?: string; picture?: string };

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const idToken: unknown = body.idToken;
  if (typeof idToken !== "string" || !idToken) return NextResponse.json({ error: "idToken required" }, { status: 400 });

  let claims: GoogleClaims;
  try {
    const { payload } = await jwtVerify(idToken, GOOGLE_KEYS, { issuer: ISSUERS, audience: AUDIENCES });
    claims = payload as unknown as GoogleClaims;
  } catch {
    return NextResponse.json({ error: "Invalid Google token" }, { status: 401 });
  }

  const googleId = claims.sub;
  const email = claims.email_verified && claims.email ? claims.email.toLowerCase() : null;

  let user = (
    await prisma.account.findUnique({
      where: { provider_providerAccountId: { provider: "google", providerAccountId: googleId } },
      select: { user: true },
    })
  )?.user;

  let isNew = false;
  if (!user) {
    const existing = email ? await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } }) : null;
    user =
      existing ??
      (await prisma.user.create({
        data: { email, name: claims.name?.slice(0, 80) ?? null, image: claims.picture ?? null, emailVerified: email ? new Date() : null },
      }));
    isNew = !existing;
    await prisma.account.create({
      data: { userId: user.id, type: "oauth", provider: "google", providerAccountId: googleId },
    });
  }

  // Fill what the account was missing.
  if ((!user.name && claims.name) || (!user.image && claims.picture)) {
    user = await prisma.user.update({
      where: { id: user.id },
      data: { ...(!user.name && claims.name && { name: claims.name.slice(0, 80) }), ...(!user.image && claims.picture && { image: claims.picture }) },
    });
  }

  return NextResponse.json({
    token: await createMobileToken(user),
    expiresIn: MOBILE_TOKEN_MAX_AGE,
    isNew,
    user: { id: user.id, email: user.email, name: user.name, image: user.image, slug: user.slug },
  });
}
