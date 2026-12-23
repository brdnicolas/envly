import { after, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendPush } from "@/lib/push";
import { cleanAmount, poolView, wishForPool } from "@/lib/gift-pool";

/**
 * My share of a group gift. PUT { amount } joins or changes it; DELETE leaves.
 * Envly never takes the money: the participant then pays the organizer with the details shown.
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
  const pool =
    wish &&
    (await prisma.giftPool.findUnique({
      where: { wishId: wish.id },
      select: { id: true, organizerId: true, closedAt: true },
    }));
  if (!wish || !pool)
    return {
      error: NextResponse.json({ error: "Not found" }, { status: 404 }),
    } as const;
  return { userId, wish, pool, name: session.user?.name ?? null } as const;
}

export async function PUT(req: Request, ctx: Ctx) {
  const r = await load(ctx);
  if ("error" in r) return r.error;
  if (r.pool.closedAt)
    return NextResponse.json(
      { error: "Cette cagnotte est clôturée." },
      { status: 400 },
    );
  const body = await req.json().catch(() => ({}));
  const amount = cleanAmount(body.amount);
  if (!amount)
    return NextResponse.json(
      { error: "Indiquez un montant." },
      { status: 400 },
    );

  const existing = await prisma.giftPledge.findUnique({
    where: { poolId_userId: { poolId: r.pool.id, userId: r.userId } },
  });
  await prisma.giftPledge.upsert({
    where: { poolId_userId: { poolId: r.pool.id, userId: r.userId } },
    create: { poolId: r.pool.id, userId: r.userId, amount },
    // A new amount must be paid again (the organizer re-ticks it).
    update: {
      amount,
      ...(existing && existing.amount !== amount && { paidAt: null }),
    },
  });

  if (!existing && r.pool.organizerId !== r.userId) {
    after(() =>
      sendPush([r.pool.organizerId], {
        title: "Cadeau commun",
        body: `${r.name ?? "Quelqu'un"} participe à « ${r.wish.title} » (${amount.toFixed(2).replace(".", ",")} €).`,
        url: `/gift-pool/${r.wish.id}`,
      }),
    );
  }
  return NextResponse.json(await poolView(r.wish, r.userId));
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const r = await load(ctx);
  if ("error" in r) return r.error;
  await prisma.giftPledge.deleteMany({
    where: { poolId: r.pool.id, userId: r.userId },
  });
  return NextResponse.json(await poolView(r.wish, r.userId));
}
