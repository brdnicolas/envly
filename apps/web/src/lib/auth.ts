import { NextAuthOptions } from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import GoogleProvider from "next-auth/providers/google";
import AppleProvider from "next-auth/providers/apple";
import { createPrivateKey, sign } from "node:crypto";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";

/**
 * Sign in with Apple on the website. Needs, from the Apple developer account:
 * APPLE_WEB_CLIENT_ID (the Services ID, e.g. fr.envly.web), APPLE_TEAM_ID, APPLE_KEY_ID and
 * APPLE_PRIVATE_KEY (the .p8 key with "Sign in with Apple", newlines as \n are fine).
 * Without them the Apple button simply doesn't show.
 */
function appleProvider() {
  const { APPLE_WEB_CLIENT_ID: clientId, APPLE_TEAM_ID: teamId, APPLE_KEY_ID: keyId, APPLE_PRIVATE_KEY: rawKey } = process.env;
  if (!clientId || !teamId || !keyId || !rawKey) return [];
  let clientSecret: string;
  try {
    clientSecret = appleClientSecret({ clientId, teamId, keyId, privateKey: normalizePem(rawKey) });
  } catch (e) {
    // A badly pasted key must not take the whole site down: no Apple button, and a clear log.
    console.error("Sign in with Apple disabled: APPLE_PRIVATE_KEY can't be read (paste the whole .p8 file).", e);
    return [];
  }
  return [
    AppleProvider({
      clientId,
      clientSecret,
      // Apple only gives verified emails: an account made with Google (or in the app) is the same person.
      allowDangerousEmailAccountLinking: true,
    }),
  ];
}

/**
 * The .p8 key as pasted in an env var: with real or "\\n" newlines, on one line, with quotes, or just
 * the base64 body. Rebuilt as a clean PEM.
 */
function normalizePem(raw: string) {
  const body = raw
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\\n/g, "\n")
    .replace(/-----(BEGIN|END)[^-]*-----/g, "")
    .replace(/\s+/g, "");
  const lines = body.match(/.{1,64}/g) ?? [];
  return `-----BEGIN PRIVATE KEY-----\n${lines.join("\n")}\n-----END PRIVATE KEY-----\n`;
}

/** Apple's client secret is a JWT signed with the .p8 key (ES256), valid up to 6 months: made at start-up. */
function appleClientSecret({ clientId, teamId, keyId, privateKey }: { clientId: string; teamId: string; keyId: string; privateKey: string }) {
  const now = Math.floor(Date.now() / 1000);
  const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const input = `${b64({ alg: "ES256", kid: keyId })}.${b64({ iss: teamId, iat: now, exp: now + 150 * 86400, aud: "https://appleid.apple.com", sub: clientId })}`;
  const signature = sign("sha256", Buffer.from(input), { key: createPrivateKey(privateKey), dsaEncoding: "ieee-p1363" });
  return `${input}.${signature.toString("base64url")}`;
}

const secureCookies = (process.env.NEXTAUTH_URL ?? "").startsWith("https://");
const cookiePrefix = secureCookies ? "__Secure-" : "";
/**
 * Apple sends the user back with a cross-site POST (form_post): the cookies NextAuth reads at that moment
 * must be SameSite=None, or the PKCE check fails and the user lands back on the sign-in page.
 */
const crossSiteCookie = (name: string, maxAge?: number) => ({
  name: `${cookiePrefix}${name}`,
  options: { httpOnly: true, sameSite: secureCookies ? ("none" as const) : ("lax" as const), path: "/", secure: secureCookies, ...(maxAge && { maxAge }) },
});

export const authOptions: NextAuthOptions = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adapter: PrismaAdapter(prisma as any) as NextAuthOptions["adapter"],
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      httpOptions: { timeout: 10000 },
    }),
    ...appleProvider(),
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Email and password required");
        }

        const user = await prisma.user.findUnique({
          where: { email: credentials.email },
        });

        if (!user || !user.password) {
          throw new Error("Invalid credentials");
        }

        const isValid = await bcrypt.compare(
          credentials.password,
          user.password
        );

        if (!isValid) {
          throw new Error("Invalid credentials");
        }

        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  ],
  session: {
    strategy: "jwt",
  },
  cookies: {
    pkceCodeVerifier: crossSiteCookie("next-auth.pkce.code_verifier", 900),
    state: crossSiteCookie("next-auth.state", 900),
    callbackUrl: { name: `${cookiePrefix}next-auth.callback-url`, options: { sameSite: secureCookies ? "none" : "lax", path: "/", secure: secureCookies } },
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as { id: string }).id = token.id as string;
      }
      return session;
    },
  },
  pages: {
    signIn: "/signin",
  },
};
