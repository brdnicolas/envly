import { after, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendPush } from "@/lib/push";
import { isBlockedBetween } from "@/lib/blocks";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  const collection = await prisma.collection.findUnique({
    where: { id },
    select: { userId: true },
  });

  if (!collection || collection.userId !== session.user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const collaborators = await prisma.collectionCollaborator.findMany({
    where: { collectionId: id },
    include: {
      user: { select: { id: true, name: true, image: true, slug: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(collaborators);
}

/**
 * Share my list with a friend, as EDITOR (adds wishes too) or VIEWER (read-only, private lists included).
 * Friends = people I follow or who follow me. They're added right away and notified (they can leave).
 * Sharing again with someone already there updates their role.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  const me = session?.user?.id;
  if (!me) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const { userId, role: rawRole } = await req.json().catch(() => ({}));
  const role = rawRole === "VIEWER" ? "VIEWER" : "EDITOR";

  if (typeof userId !== "string" || !userId) {
    return NextResponse.json({ error: "userId is required" }, { status: 400 });
  }
  if (userId === me) {
    return NextResponse.json({ error: "Cannot invite yourself" }, { status: 400 });
  }

  const collection = await prisma.collection.findUnique({
    where: { id },
    select: { userId: true, name: true },
  });
  if (!collection || collection.userId !== me) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const linked = await prisma.userFollow.count({
    where: { OR: [{ followerId: me, followingId: userId }, { followerId: userId, followingId: me }] },
  });
  if (!linked || (await isBlockedBetween(me, userId))) {
    return NextResponse.json({ error: "Vous ne pouvez partager qu'avec vos amis" }, { status: 403 });
  }

  const existing = await prisma.collectionCollaborator.findUnique({
    where: { collectionId_userId: { collectionId: id, userId } },
  });

  const collaborator = await prisma.collectionCollaborator.upsert({
    where: { collectionId_userId: { collectionId: id, userId } },
    create: { collectionId: id, userId, role, status: "ACCEPTED" },
    update: { role, status: "ACCEPTED" },
    include: { user: { select: { id: true, name: true, image: true, slug: true } } },
  });

  // Notify only when they're newly added, not on a role change.
  if (!existing || existing.status !== "ACCEPTED") {
    const byName = session.user.name || "Quelqu'un";
    await prisma.notification.create({
      data: {
        userId,
        type: "COLLABORATION_INVITE",
        data: {
          collectionId: id,
          collectionName: collection.name,
          collaboratorId: collaborator.id,
          invitedBy: me,
          invitedByName: byName,
          added: true,
          role,
        },
      },
    });
    after(() =>
      sendPush([userId], {
        title: `${byName} partage une liste avec vous`,
        body:
          role === "EDITOR"
            ? `Vous pouvez ajouter des envies à « ${collection.name} ».`
            : `Découvrez « ${collection.name} ».`,
        url: `/collection/${id}`,
      })
    );
  }

  return NextResponse.json(collaborator);
}
