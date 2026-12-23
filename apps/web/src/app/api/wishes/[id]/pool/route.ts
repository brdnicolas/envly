import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { nanoid } from "@/lib/utils";
import {
  cleanAmount,
  cleanIban,
  cleanPayLink,
  encryptIban,
  poolView,
  wishForPool,
} from "@/lib/gift-pool";

/**
 * Group gift on a wish ("cadeau commun"), see lib/gift-pool.ts. Hidden from the wish's owner and editors.
 * GET    → the pool as I see it (or whether I can start one)
 * POST   → start it: { target?, payLink?, iban?, holder?, note?, amount? } (amount = my own share)
 * PATCH  → organizer: { target?, payLink?, iban?, holder?, note?, close?: true, paid?: { userId, paid } }
 * DELETE → organizer: cancel it (and the reservation it made)
 */
type Ctx = { params: Promise<{ id: string }> };

async function load(ctx: Ctx) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId)
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    } as const;
  const { id } = await ctx.params;
  const wish = await wishForPool(id, userId);
  if (!wish)
    return {
      error: NextResponse.json({ error: "Not found" }, { status: 404 }),
    } as const;
  return { userId, wish, name: session.user?.name ?? null } as const;
}

export async function GET(_req: Request, ctx: Ctx) {
  const r = await load(ctx);
  if ("error" in r) return r.error;
  return NextResponse.json(await poolView(r.wish, r.userId));
}

/** Payment details from a create / update body; `null` fields are cleared, missing ones kept. */
function paymentFields(
  body: Record<string, unknown>,
  fallbackHolder: string | null,
) {
  const out: {
    payLink?: string | null;
    ibanEnc?: string | null;
    holder?: string | null;
    error?: string;
  } = {};
  if ("payLink" in body) {
    const link = cleanPayLink(body.payLink);
    if (body.payLink && !link)
      return { error: "Ce lien de paiement n'est pas valide." };
    out.payLink = link;
  }
  if ("iban" in body) {
    if (!body.iban) out.ibanEnc = null;
    else {
      const iban = cleanIban(body.iban);
      if (!iban) return { error: "Cet IBAN n'est pas valide." };
      out.ibanEnc = encryptIban(iban);
      const holder =
        typeof body.holder === "string" ? body.holder.trim().slice(0, 70) : "";
      out.holder = holder || fallbackHolder;
      if (!out.holder) return { error: "Indiquez le titulaire du compte." };
    }
  }
  return out;
}

export async function POST(req: Request, ctx: Ctx) {
  const r = await load(ctx);
  if ("error" in r) return r.error;
  const { wish, userId } = r;
  if (wish.receivedAt)
    return NextResponse.json(
      { error: "Ce cadeau a déjà été offert." },
      { status: 400 },
    );
  if (wish.reservation && wish.reservation.reserverId !== userId) {
    return NextResponse.json(
      { error: "Ce cadeau est déjà réservé." },
      { status: 400 },
    );
  }
  if (
    await prisma.giftPool.findUnique({
      where: { wishId: wish.id },
      select: { id: true },
    })
  ) {
    return NextResponse.json(
      { error: "Un cadeau commun existe déjà pour ce souhait." },
      { status: 400 },
    );
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const pay = paymentFields(body, r.name);
  if (pay.error)
    return NextResponse.json({ error: pay.error }, { status: 400 });
  if (!pay.payLink && !pay.ibanEnc) {
    return NextResponse.json(
      {
        error:
          "Ajoutez un lien de paiement ou un IBAN pour que chacun puisse vous envoyer sa part.",
      },
      { status: 400 },
    );
  }
  const target =
    body.target == null || body.target === "" ? null : cleanAmount(body.target);
  if (body.target && !target)
    return NextResponse.json(
      { error: "Montant à réunir invalide." },
      { status: 400 },
    );
  const myShare = body.amount ? cleanAmount(body.amount) : null;
  const note =
    typeof body.note === "string"
      ? body.note.trim().slice(0, 300) || null
      : null;

  await prisma.$transaction(async (tx) => {
    const pool = await tx.giftPool.create({
      data: {
        wishId: wish.id,
        organizerId: userId,
        target,
        note,
        payLink: pay.payLink ?? null,
        ibanEnc: pay.ibanEnc ?? null,
        holder: pay.holder ?? null,
      },
    });
    // Friends see the wish as taken, and nobody else reserves it on the side.
    if (!wish.reservation) {
      await tx.reservation.create({
        data: {
          wishId: wish.id,
          reservedBy: `Cadeau commun${r.name ? ` (${r.name})` : ""}`,
          token: nanoid(16),
          reserverId: userId,
        },
      });
    }
    if (myShare)
      await tx.giftPledge.create({
        data: { poolId: pool.id, userId, amount: myShare },
      });
  });

  return NextResponse.json(await poolView(wish, userId), { status: 201 });
}

export async function PATCH(req: Request, ctx: Ctx) {
  const r = await load(ctx);
  if ("error" in r) return r.error;
  const { wish, userId } = r;
  const pool = await prisma.giftPool.findUnique({
    where: { wishId: wish.id },
    select: { id: true, organizerId: true, closedAt: true },
  });
  if (!pool) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (pool.organizerId !== userId)
    return NextResponse.json(
      { error: "Seul l'organisateur peut modifier la cagnotte." },
      { status: 403 },
    );

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  // Tick (or untick) a participant's payment.
  if (body.paid && typeof body.paid === "object") {
    const { userId: who, paid } = body.paid as {
      userId?: unknown;
      paid?: unknown;
    };
    if (typeof who !== "string" || who === pool.organizerId)
      return NextResponse.json({ error: "userId required" }, { status: 400 });
    await prisma.giftPledge.updateMany({
      where: { poolId: pool.id, userId: who },
      data: { paidAt: paid ? new Date() : null },
    });
    return NextResponse.json(await poolView(wish, userId));
  }

  // Close: the gift is bought. The IBAN is erased, it's no longer needed.
  if (body.close === true) {
    await prisma.giftPool.update({
      where: { id: pool.id },
      data: { closedAt: new Date(), ibanEnc: null },
    });
    return NextResponse.json(await poolView(wish, userId));
  }

  const pay = paymentFields(body, r.name);
  if (pay.error)
    return NextResponse.json({ error: pay.error }, { status: 400 });
  const data: Record<string, unknown> = { ...pay };
  if ("target" in body) {
    const target =
      body.target == null || body.target === ""
        ? null
        : cleanAmount(body.target);
    if (body.target && !target)
      return NextResponse.json(
        { error: "Montant à réunir invalide." },
        { status: 400 },
      );
    data.target = target;
  }
  if ("note" in body)
    data.note =
      typeof body.note === "string"
        ? body.note.trim().slice(0, 300) || null
        : null;
  await prisma.giftPool.update({ where: { id: pool.id }, data });
  return NextResponse.json(await poolView(wish, userId));
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const r = await load(ctx);
  if ("error" in r) return r.error;
  const { wish, userId } = r;
  const pool = await prisma.giftPool.findUnique({
    where: { wishId: wish.id },
    select: { id: true, organizerId: true },
  });
  if (!pool) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (pool.organizerId !== userId)
    return NextResponse.json(
      { error: "Seul l'organisateur peut annuler la cagnotte." },
      { status: 403 },
    );
  await prisma.$transaction([
    prisma.giftPool.delete({ where: { id: pool.id } }),
    // The reservation the pool made (or the organizer's own) goes too: the wish is free again.
    prisma.reservation.deleteMany({
      where: { wishId: wish.id, reserverId: userId },
    }),
  ]);
  return NextResponse.json(
    await poolView({ ...wish, reservation: null }, userId),
  );
}
