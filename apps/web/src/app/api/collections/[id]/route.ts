import { after, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { parseEventDate } from "@/lib/events";
import { prisma } from "@/lib/prisma";
import { POOL_SUMMARY, poolSummary } from "@/lib/gift-pool";
import { releaseImages } from "@/lib/cloudinary";
import { getCollectionAccess } from "@/lib/collection-access";
import { isBlockedBetween } from "@/lib/blocks";
import { isSantaOfCollection } from "@/lib/secret-santa";
import { keyOpens, newShareKey } from "@/lib/share-link";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // The app opens /w/<slug> links here: accept a slug as well as an id.
  const { id: idOrSlug } = await params;
  const resolved = await prisma.collection.findFirst({ where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] }, select: { id: true } });
  if (!resolved) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const id = resolved.id;
  const access = await getCollectionAccess(id, session.user.id);

  // Anyone signed in may read a public collection (friends' lists in the app),
  // as a "viewer": read-only, and the only role that sees reservations.
  let role: "owner" | "collaborator" | "viewer" = "viewer";
  if (access === "none") {
    const pub = await prisma.collection.findUnique({ where: { id }, select: { isPublic: true, shareKey: true } });
    // Private lists stay readable by the owner's Secret Santa (the list they shared for it), and by anyone
    // holding the list's share link (`?k=`, opened in the app).
    const key = new URL(req.url).searchParams.get("k");
    if (!pub?.isPublic && !keyOpens(pub?.shareKey, key) && !(await isSantaOfCollection(session.user.id, id))) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    // Blocked either way: the list doesn't exist for this viewer.
    const owner = await prisma.collection.findUnique({ where: { id }, select: { userId: true } });
    if (owner && (await isBlockedBetween(owner.userId, session.user.id))) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
  } else if (access !== "member") {
    role = access;
  }
  // "member" (shared read-only, private lists included) stays a viewer: read-only, can reserve.

  const collection = await prisma.collection.findUnique({
    where: { id },
    // The share link is the owner's to hand out.
    omit: { shareKey: role !== "owner" },
    include: {
      user: { select: { id: true, name: true, image: true, slug: true } },
      wishes: {
        orderBy: [{ isPriority: "desc" }, { position: "asc" }, { createdAt: "desc" }],
        include: {
          creator: { select: { id: true, name: true } },
          reservation: { select: { reservedBy: true } },
          giftPool: POOL_SUMMARY,
        },
      },
      collaborators: {
        where: { status: "ACCEPTED" },
        include: {
          user: { select: { id: true, name: true, image: true } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!collection) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Surprise preserved: owners and editors never see who reserved what. With `showReserved` they only
  // learn *that* a wish is taken (`reserved: true`), so they don't buy it themselves.
  if (role !== "viewer") {
    const wishes = collection.wishes.map(({ reservation, giftPool, ...wish }) => {
      void giftPool; // The group gift is part of the surprise: never sent to them.
      return { ...wish, ...(collection.showReserved && { reserved: !!reservation }) };
    });
    return NextResponse.json({ ...collection, wishes, role });
  }

  // Friends: a group gift shows as its progress, not as a plain reservation.
  const wishes = collection.wishes.map(({ giftPool, ...wish }) => ({
    ...wish,
    pool: poolSummary(giftPool, wish.price, session.user.id),
  }));
  return NextResponse.json({ ...collection, wishes, role });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const body = await req.json();

  const collection = await prisma.collection.findUnique({
    where: { id },
    omit: { shareKey: false },
  });

  if (!collection || collection.userId !== session.user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Share link of a private list: "on" creates it (keeps an existing one), "reset" replaces it (the old
  // link stops working), "off" removes it.
  const shareLink = body.shareLink as unknown;
  const shareKey =
    shareLink === "on" ? (collection.shareKey ?? newShareKey()) : shareLink === "reset" ? newShareKey() : shareLink === "off" ? null : undefined;

  const updated = await prisma.collection.update({
    where: { id },
    omit: { shareKey: false },
    data: {
      ...(shareKey !== undefined && { shareKey }),
      ...(body.name !== undefined && { name: body.name }),
      ...(body.description !== undefined && { description: body.description }),
      ...(body.isPublic !== undefined && { isPublic: body.isPublic }),
      ...(typeof body.showReserved === "boolean" && { showReserved: body.showReserved }),
      ...(parseEventDate(body.eventDate) !== undefined && { eventDate: parseEventDate(body.eventDate) }),
    },
  });

  return NextResponse.json(updated);
}

export async function DELETE(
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
  });

  if (!collection || collection.userId !== session.user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Its wishes go with it (cascade); their photos too, unless another wish still uses them.
  const images = await prisma.wish.findMany({ where: { collectionId: id, imageUrl: { not: null } }, select: { imageUrl: true } });
  await prisma.collection.delete({ where: { id } });
  after(() => releaseImages(images.map((w) => w.imageUrl)));

  return NextResponse.json({ success: true });
}
