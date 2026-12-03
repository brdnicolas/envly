import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { isDisposableEmail } from "@/lib/disposable-email";
import { createMobileToken, MOBILE_TOKEN_MAX_AGE } from "@/lib/mobile-token";
import { prisma } from "@/lib/prisma";

// Sign-up from the app's own form (no browser): creates the account like /api/auth/register,
// then returns the same mobile JWT as the other sign-in methods, so the user is signed in at once.

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!name) return NextResponse.json({ error: "Name is required" }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Adresse e-mail invalide." }, { status: 400 });
  if (password.length < 8) return NextResponse.json({ error: "Le mot de passe doit faire au moins 8 caractères." }, { status: 400 });
  if (isDisposableEmail(email)) {
    return NextResponse.json(
      { error: "Les adresses e-mail temporaires ne sont pas acceptées. Utilisez votre adresse habituelle." },
      { status: 400 }
    );
  }

  const existing = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } });
  if (existing) return NextResponse.json({ error: "Email already in use" }, { status: 409 });

  const user = await prisma.user.create({
    data: { name, email, password: await bcrypt.hash(password, 12) },
  });

  return NextResponse.json(
    {
      token: await createMobileToken(user),
      expiresIn: MOBILE_TOKEN_MAX_AGE,
      user: { id: user.id, email: user.email, name: user.name, image: user.image, slug: user.slug },
    },
    { status: 201 }
  );
}
