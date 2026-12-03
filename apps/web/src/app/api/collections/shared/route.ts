import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { blockedIds } from "@/lib/blocks";

/** Lists friends shared with me read-only (private ones included), most recently updated first. */
export async function GET() {
  const session = await getServerSession(authOptions);
  const me = session?.user?.id;
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const hidden = await blockedIds(me);
  const shares = await prisma.collectionCollaborator.findMany({
    where: { userId: me, status: "ACCEPTED", role: "VIEWER" },
    select: {
      collection: {
        include: {
          _count: { select: { wishes: true } },
          wishes: { where: { imageUrl: { not: null } }, select: { imageUrl: true }, take: 6 },
          user: { select: { id: true, name: true, image: true, slug: true } },
        },
      },
    },
    orderBy: { collection: { updatedAt: "desc" } },
  });

  return NextResponse.json(
    shares
      .filter((s) => !hidden.has(s.collection.userId))
      .map(({ collection: { user, ...c } }) => ({ ...c, owner: user, role: "viewer" as const }))
  );
}
