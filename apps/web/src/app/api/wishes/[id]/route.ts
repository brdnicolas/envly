import { after, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { cloudinaryImageSize, releaseImages, uploadToCloudinary } from "@/lib/cloudinary";
import { canAddTo, getCollectionAccess } from "@/lib/collection-access";
import { parseWishOptions } from "@/lib/wish-options";

async function canModifyWish(wishId: string, userId: string) {
  const wish = await prisma.wish.findUnique({
    where: { id: wishId },
    include: { collection: { select: { userId: true } } },
  });

  if (!wish) return { allowed: false, wish: null } as const;

  const role = await getCollectionAccess(wish.collectionId, userId);

  if (role === "owner") return { allowed: true, wish } as const;
  if (role === "collaborator" && wish.creatorId === userId) return { allowed: true, wish } as const;

  return { allowed: false, wish: null } as const;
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

  const { allowed, wish } = await canModifyWish(id, session.user.id);

  if (!allowed || !wish) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Moving to another list: I must be able to add to that list too (owner or accepted collaborator).
  if (body.collectionId !== undefined && typeof body.collectionId !== "string") {
    return NextResponse.json({ error: "Invalid collection" }, { status: 400 });
  }
  const moving = body.collectionId !== undefined && body.collectionId !== wish.collectionId;
  if (moving && !canAddTo(await getCollectionAccess(body.collectionId, session.user.id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const options = body.options === undefined ? undefined : parseWishOptions(body.options);
  if (body.options !== undefined && !options) {
    return NextResponse.json({ error: "Invalid options" }, { status: 400 });
  }

  if (body.imageUrl !== undefined && body.imageUrl !== null && typeof body.imageUrl !== "string") {
    return NextResponse.json({ error: "Invalid image" }, { status: 400 });
  }
  // New photo: our own uploads are already on Cloudinary (just measure them); a photo picked from the
  // product page (link added later) is re-hosted like at creation, so it doesn't break if the shop moves it.
  const imageChanged = body.imageUrl !== undefined && body.imageUrl !== wish.imageUrl;
  let image: { url: string | null; originalUrl: string | null; width: number | null; height: number | null } | null = null;
  if (imageChanged) {
    const next: string | null = body.imageUrl || null;
    const size = await cloudinaryImageSize(next);
    if (!next || size) {
      image = { url: next, originalUrl: null, width: size?.width ?? null, height: size?.height ?? null };
    } else {
      const uploaded = await uploadToCloudinary(next);
      image = uploaded
        ? { url: uploaded.url, originalUrl: next, width: uploaded.width, height: uploaded.height }
        : { url: next, originalUrl: null, width: null, height: null };
    }
  }

  const [updated] = await prisma.$transaction([
    prisma.wish.update({
      where: { id },
      data: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.url !== undefined && { url: body.url }),
        ...(body.description !== undefined && { description: body.description }),
        ...(options && { options }),
        ...(image && {
          imageUrl: image.url,
          imageOriginalUrl: image.originalUrl,
          imageWidth: image.width,
          imageHeight: image.height,
        }),
        ...(body.price !== undefined && { price: body.price ? parseFloat(body.price) : null }),
        ...(body.isPriority !== undefined && { isPriority: body.isPriority }),
        ...(body.received !== undefined && { receivedAt: body.received ? (wish.receivedAt ?? new Date()) : null }),
        ...(moving && { collectionId: body.collectionId }),
      },
    }),
    prisma.collection.updateMany({
      where: { id: { in: moving ? [wish.collectionId, body.collectionId] : [wish.collectionId] } },
      data: { updatedAt: new Date() },
    }),
  ]);

  // The previous photo goes once nothing uses it any more (after the response, the client doesn't wait).
  if (image && wish.imageUrl) after(() => releaseImages([wish.imageUrl]));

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

  const { allowed, wish } = await canModifyWish(id, session.user.id);

  if (!allowed || !wish) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await prisma.$transaction([
    prisma.wish.delete({ where: { id } }),
    prisma.collection.update({
      where: { id: wish.collectionId },
      data: { updatedAt: new Date() },
    }),
  ]);

  // Awaited through after(): a bare promise can be frozen with the serverless function and never run.
  if (wish.imageUrl) after(() => releaseImages([wish.imageUrl]));

  return NextResponse.json({ success: true });
}
