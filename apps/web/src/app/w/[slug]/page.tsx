import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { POOL_SUMMARY, poolSummary } from "@/lib/gift-pool";
import { wishOptions } from "@/lib/wish-options";
import { notFound } from "next/navigation";
import { SITE_URL } from "@/lib/site";
import { PublicCollectionView } from "@/components/public-collection-view";
import { keyOpens } from "@/lib/share-link";

type SearchParams = Promise<{ k?: string | string[] }>;
const keyOf = async (searchParams: SearchParams) => {
  const { k } = await searchParams;
  return typeof k === "string" ? k : null;
};

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: SearchParams;
}): Promise<Metadata> {
  const { slug } = await params;
  const collection = await prisma.collection.findUnique({
    where: { slug },
    select: {
      name: true,
      description: true,
      isPublic: true,
      shareKey: true,
      user: { select: { name: true } },
      _count: { select: { wishes: true } },
      wishes: { select: { title: true }, orderBy: [{ isPriority: "desc" }, { createdAt: "desc" }], take: 3 },
    },
  });

  if (!collection) return {};
  // Private lists: no index, no details in previews, except for whoever holds the share link.
  const shared = !collection.isPublic && keyOpens(collection.shareKey, await keyOf(searchParams));
  if (!collection.isPublic && !shared) return { title: "Liste privée", robots: { index: false, follow: false } };

  const owner = collection.user.name || "Quelqu’un";
  const n = collection._count.wishes;
  const picks = collection.wishes.map((w) => w.title.split(/[|–-]/)[0].trim()).filter(Boolean);
  const description =
    collection.description ||
    `La liste d’envies de ${owner} : ${n} idée${n > 1 ? "s" : ""} cadeau${picks.length ? ` (${picks.join(", ")}…)` : ""}. Réservez un cadeau en secret sur Envly.`;
  const title = `${collection.name} — la liste de ${owner}`;

  if (shared) return { title, description: description.slice(0, 300), robots: { index: false, follow: false } };

  return {
    title,
    description: description.slice(0, 300),
    alternates: { canonical: `/w/${slug}` },
    openGraph: { type: "website", title, description: description.slice(0, 300), url: `/w/${slug}` },
    twitter: { card: "summary_large_image", title, description: description.slice(0, 200) },
  };
}

export default async function PublicWishlistPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: SearchParams;
}) {
  const { slug } = await params;

  const collection = await prisma.collection.findUnique({
    where: { slug },
    omit: { shareKey: false },
    include: {
      wishes: {
        include: { reservation: true, giftPool: POOL_SUMMARY },
        orderBy: [{ isPriority: "desc" }, { createdAt: "desc" }],
      },
      user: { select: { id: true, name: true, slug: true } },
    },
  });

  if (!collection) notFound();

  const session = await getServerSession(authOptions);
  const isOwner = session?.user?.id === collection.userId;

  let isCollaborator = false;
  let isMember = false;
  if (session?.user?.id && !isOwner) {
    const collab = await prisma.collectionCollaborator.findUnique({
      where: {
        collectionId_userId: {
          collectionId: collection.id,
          userId: session.user.id,
        },
      },
    });
    const accepted = collab?.status === "ACCEPTED";
    isCollaborator = accepted && collab?.role === "EDITOR";
    // Shared read-only: sees the list even when private, like a friend (reservations included).
    isMember = accepted && collab?.role === "VIEWER";
  }

  // Private lists exist only for their owner, editors, the people they're shared with, and anyone holding
  // the list's share link (seen like a friend: can reserve, signed in or not).
  const hasLink = keyOpens(collection.shareKey, await keyOf(searchParams));
  if (!collection.isPublic && !isOwner && !isCollaborator && !isMember && !hasLink) notFound();

  // Key privacy logic: strip reservation data for the owner
  const wishes = collection.wishes.map((wish) => ({
    id: wish.id,
    title: wish.title,
    description: wish.description,
    options: wishOptions(wish.options),
    url: wish.url,
    imageUrl: wish.imageUrl,
    imageOriginalUrl: wish.imageOriginalUrl,
    imageWidth: wish.imageWidth,
    imageHeight: wish.imageHeight,
    price: wish.price,
    isPriority: wish.isPriority,
    receivedAt: wish.receivedAt ? wish.receivedAt.toISOString() : null,
    // Only the display name: the token (which cancels the reservation) and the reserver stay server-side.
    reservation: isOwner || isCollaborator || !wish.reservation ? null : { reservedBy: wish.reservation.reservedBy },
    // Owner / editors, only if the list opted in: taken or not, never by whom.
    reserved: (isOwner || isCollaborator) && collection.showReserved ? !!wish.reservation : undefined,
    // Friends: the group gift's progress (never shown to the owner / editors).
    pool: isOwner || isCollaborator ? null : poolSummary(wish.giftPool, wish.price, session?.user?.id),
  }));

  // Structured data: the list as an ItemList of products (rich results, Google Shopping signals).
  const listLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: collection.name,
    url: `${SITE_URL}/w/${slug}`,
    numberOfItems: wishes.length,
    itemListElement: wishes.slice(0, 30).map((w, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "Product",
        name: w.title,
        ...(w.imageUrl && { image: w.imageUrl }),
        ...(w.url && { url: w.url }),
        ...(w.price != null && { offers: { "@type": "Offer", price: w.price, priceCurrency: "EUR" } }),
      },
    })),
  };

  return (
    <>
    {collection.isPublic && (
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(listLd).replace(/</g, "\\u003c") }} />
    )}
    <PublicCollectionView
      collection={{
        name: collection.name,
        description: collection.description,
        ownerName: collection.user.name,
        ownerSlug: collection.user.slug,
        eventDate: collection.eventDate ? collection.eventDate.toISOString() : null,
      }}
      wishes={wishes}
      isOwner={isOwner}
      isCollaborator={isCollaborator}
    />
    </>
  );
}
