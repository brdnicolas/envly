import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { cloudinaryImageSize, isOwnImage, uploadToCloudinary } from "@/lib/cloudinary";
import { canAddTo, getCollectionAccess } from "@/lib/collection-access";
import { parseWishOptions } from "@/lib/wish-options";

/** All my wishes across my own lists (for importing into another list). */
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const wishes = await prisma.wish.findMany({
    where: { collection: { userId: session.user.id } },
    select: {
      id: true,
      title: true,
      url: true,
      imageUrl: true,
      imageWidth: true,
      imageHeight: true,
      price: true,
      isPriority: true,
      collectionId: true,
      collection: { select: { name: true } },
    },
    orderBy: [{ isPriority: "desc" }, { createdAt: "desc" }],
    take: 500,
  });
  return NextResponse.json(wishes);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { title, url, description, imageUrl, price, collectionId, options: rawOptions } = await req.json();

  if (!title || !collectionId) {
    return NextResponse.json({ error: "Title and collection are required" }, { status: 400 });
  }
  const options = parseWishOptions(rawOptions);
  if (!options) {
    return NextResponse.json({ error: "Invalid options" }, { status: 400 });
  }

  const role = await getCollectionAccess(collectionId, session.user.id);

  if (!canAddTo(role)) {
    return NextResponse.json({ error: "Collection not found" }, { status: 404 });
  }

  let finalImageUrl = imageUrl || null;
  let imageOriginalUrl: string | null = null;
  let imageWidth: number | null = null;
  let imageHeight: number | null = null;

  if (isOwnImage(imageUrl)) {
    // Uploaded from the phone or the browser: already on Cloudinary, don't store a second copy.
    const size = await cloudinaryImageSize(imageUrl);
    imageWidth = size?.width ?? null;
    imageHeight = size?.height ?? null;
  } else if (imageUrl) {
    const uploaded = await uploadToCloudinary(imageUrl);
    if (uploaded) {
      finalImageUrl = uploaded.url;
      imageOriginalUrl = imageUrl;
      imageWidth = uploaded.width;
      imageHeight = uploaded.height;
    }
  }

  const [wish] = await prisma.$transaction([
    prisma.wish.create({
      data: {
        title,
        url,
        description,
        options,
        imageUrl: finalImageUrl,
        imageOriginalUrl,
        imageWidth,
        imageHeight,
        price: price ? parseFloat(price) : null,
        collectionId,
        creatorId: session.user.id,
      },
    }),
    prisma.collection.update({
      where: { id: collectionId },
      data: { updatedAt: new Date() },
    }),
  ]);

  return NextResponse.json(wish);
}
