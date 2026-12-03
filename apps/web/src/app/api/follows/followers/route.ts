import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * Remove someone from my followers. They are not notified and can follow again later
 * (to stop that for good, block them).
 */
export async function DELETE(req: Request) {
  const session = await getServerSession(authOptions);
  const me = session?.user?.id;
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId } = await req.json().catch(() => ({}));
  if (typeof userId !== "string" || !userId) {
    return NextResponse.json({ error: "Invalid user" }, { status: 400 });
  }

  await prisma.userFollow.deleteMany({ where: { followerId: userId, followingId: me } });
  return NextResponse.json({ success: true });
}
