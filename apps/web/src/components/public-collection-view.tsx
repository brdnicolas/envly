"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { WishCard } from "@/components/wish-card";
import { WishDetailDialog } from "@/components/wish-detail-dialog";
import { ReserveDialog } from "@/components/reserve-dialog";
import { MasonryGrid } from "@/components/masonry-grid";
import { Badge } from "@/components/ui/badge";
import { FollowButton } from "@/components/follow-button";
import { FollowedBy } from "@/components/followed-by";

interface FollowData {
  collectionId: string;
  initialFollowing: boolean;
  followers: { name: string | null; image: string | null }[];
  totalFollowers: number;
}

interface Wish {
  id: string;
  title: string;
  description: string | null;
  options?: unknown;
  url: string | null;
  imageUrl: string | null;
  imageOriginalUrl?: string | null;
  imageWidth?: number | null;
  imageHeight?: number | null;
  price: number | null;
  isPriority?: boolean;
  reservation?: { reservedBy: string } | null;
  receivedAt?: string | null;
}

/** "Aujourd'hui", "Demain", "Dans 12 jours", or null once past. */
function countdown(iso: string | null | undefined) {
  if (!iso) return null;
  const d = new Date(iso);
  const now = new Date();
  const n = Math.round(
    (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000
  );
  if (n < 0) return null;
  return n === 0 ? "Aujourd'hui" : n === 1 ? "Demain" : `Dans ${n} jours`;
}

export function PublicCollectionView({
  collection,
  wishes: initialWishes,
  isOwner,
  isCollaborator = false,
  followData,
}: {
  collection: {
    name: string;
    description: string | null;
    ownerName: string | null;
    ownerSlug?: string | null;
    eventDate?: string | null;
  };
  wishes: Wish[];
  isOwner: boolean;
  isCollaborator?: boolean;
  followData?: FollowData;
}) {
  const [wishes, setWishes] = useState(initialWishes);
  const [reserveWish, setReserveWish] = useState<Wish | null>(null);
  const [detailWish, setDetailWish] = useState<Wish | null>(null);
  // Gone to the shop from a wish's detail: once back on this tab, ask whether they bought it.
  const visiting = useRef<string | null>(null);
  const [nudge, setNudge] = useState(false);
  const wishesRef = useRef(initialWishes);

  useEffect(() => {
    wishesRef.current = wishes;
  }, [wishes]);
  useEffect(() => {
    const onBack = () => {
      if (document.visibilityState !== "visible" || !visiting.current) return;
      const w = wishesRef.current.find((x) => x.id === visiting.current);
      visiting.current = null;
      if (!w || w.reservation || w.receivedAt) return;
      setDetailWish(w);
      setNudge(true);
    };
    document.addEventListener("visibilitychange", onBack);
    return () => document.removeEventListener("visibilitychange", onBack);
  }, []);

  const handleReserved = (wishId: string, reservedBy: string) => {
    setWishes((prev) =>
      prev.map((w) =>
        w.id === wishId ? { ...w, reservation: { reservedBy } } : w
      )
    );
  };

  const handleCancelReservation = (wishId: string) => {
    setWishes((prev) =>
      prev.map((w) =>
        w.id === wishId ? { ...w, reservation: null } : w
      )
    );
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 max-w-6xl mx-auto w-full px-4 py-8">
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-1">
            <h1 className="text-2xl font-semibold">{collection.name}</h1>
            {isOwner && (
              <Badge variant="outline" className="text-xs rounded-lg">
                Votre liste
              </Badge>
            )}
            {countdown(collection.eventDate) && (
              <Badge variant="secondary" className="text-xs rounded-lg">
                {countdown(collection.eventDate)}
              </Badge>
            )}
          </div>
          {collection.description && (
            <p className="text-muted-foreground text-sm">{collection.description}</p>
          )}
          {collection.ownerName && !isOwner && (
            <p className="text-muted-foreground text-xs mt-1">
              par{" "}
              {collection.ownerSlug ? (
                <Link
                  href={`/u/${collection.ownerSlug}`}
                  className="font-medium text-foreground hover:underline underline-offset-4"
                >
                  {collection.ownerName}
                </Link>
              ) : (
                collection.ownerName
              )}
            </p>
          )}
          {followData && (
            <div className="flex items-center gap-3 mt-2">
              <FollowButton
                type="collection"
                targetId={followData.collectionId}
                initialFollowing={followData.initialFollowing}
              />
              {followData.totalFollowers > 0 && (
                <FollowedBy
                  followers={followData.followers}
                  totalCount={followData.totalFollowers}
                />
              )}
            </div>
          )}
        </div>

        {wishes.length === 0 ? (
          <div className="text-center py-20">
            <div className="inline-flex items-center justify-center h-16 w-16 rounded-2xl bg-muted/50 mb-4 mx-auto">
              <svg className="h-8 w-8 text-muted-foreground/40" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M21 11.25v8.25a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5v-8.25M12 4.875A2.625 2.625 0 1 0 9.375 7.5H12m0-2.625V7.5m0-2.625A2.625 2.625 0 1 1 14.625 7.5H12m0 0V21m-8.625-9.75h18c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125h-18c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" /></svg>
            </div>
            <p className="text-muted-foreground">Cette wishlist est vide</p>
          </div>
        ) : (
          <MasonryGrid>
            {wishes.map((wish) => (
              <WishCard
                key={wish.id}
                wish={wish}
                isOwner={isOwner || isCollaborator}
                onReserve={(w) => setReserveWish(w)}
                onCancelReservation={handleCancelReservation}
                // Friends reserve from the wish's detail (after seeing size, note…), not from the card.
                hideReservation={!isOwner && !isCollaborator}
                onOpen={isOwner || isCollaborator ? undefined : (w) => setDetailWish(w)}
              />
            ))}
          </MasonryGrid>
        )}

        <WishDetailDialog
          wish={detailWish}
          ownerName={collection.ownerName}
          nudge={nudge}
          onVisitProduct={(w) => (visiting.current = w.id)}
          onCancelReservation={(wishId) => {
            handleCancelReservation(wishId);
            setDetailWish((d) => (d && d.id === wishId ? { ...d, reservation: null } : d));
          }}
          onOpenChange={(open) => {
            if (open) return;
            setDetailWish(null);
            setNudge(false);
          }}
          onReserve={(w) => {
            setDetailWish(null);
            setNudge(false);
            setReserveWish(w);
          }}
        />

        <ReserveDialog
          wish={reserveWish}
          onOpenChange={(open) => !open && setReserveWish(null)}
          onReserved={handleReserved}
        />
      </main>
      <Footer />
    </div>
  );
}
