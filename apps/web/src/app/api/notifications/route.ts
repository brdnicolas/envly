import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const me = session.user.id;
  const notifications = await prisma.notification.findMany({
    where: { userId: me },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  // Who each notification is about: photo, current name and profile link, Instagram-style.
  type Data = Record<string, unknown>;
  const actorOf = (n: { data: unknown }) => {
    const d = (n.data ?? {}) as Data;
    return (d.followerId ?? d.invitedBy ?? d.fromId) as string | undefined;
  };
  const actorIds = [...new Set(notifications.map(actorOf).filter((x): x is string => !!x))];
  const [actors, myFollows] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true, image: true, slug: true } }),
    prisma.userFollow.findMany({ where: { followerId: me, followingId: { in: actorIds } }, select: { followingId: true } }),
  ]);
  const actorById = new Map(actors.map((a) => [a.id, a]));
  const following = new Set(myFollows.map((f) => f.followingId));

  // Old-style invitations still waiting for an answer (newer shares are added directly).
  const inviteIds = notifications
    .filter((n) => n.type === "COLLABORATION_INVITE" && !(n.data as Data)?.added)
    .map((n) => (n.data as Data).collaboratorId as string)
    .filter(Boolean);
  const pending = new Set(
    (
      await prisma.collectionCollaborator.findMany({
        where: { id: { in: inviteIds }, userId: me, status: "PENDING" },
        select: { id: true },
      })
    ).map((c) => c.id)
  );

  return NextResponse.json(
    notifications.map((n) => {
      const d = (n.data ?? {}) as Data;
      const actorId = actorOf(n);
      return {
        ...n,
        actor: actorId ? (actorById.get(actorId) ?? null) : null,
        following: actorId ? following.has(actorId) : false,
        pending: n.type === "COLLABORATION_INVITE" && !d.added && pending.has(d.collaboratorId as string),
      };
    })
  );
}

export async function PATCH(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();

  if (body.all === true) {
    await prisma.notification.updateMany({
      where: { userId: session.user.id, read: false },
      data: { read: true },
    });
  } else if (Array.isArray(body.ids) && body.ids.length > 0) {
    await prisma.notification.updateMany({
      where: { id: { in: body.ids }, userId: session.user.id },
      data: { read: true },
    });
  } else {
    return NextResponse.json({ error: "Provide ids or all: true" }, { status: 400 });
  }

  return NextResponse.json({ success: true });
}
