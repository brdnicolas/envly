"use client";

import { ArrowUpRight, Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { WishImage } from "@/components/wish-image";
import { WishOptionsList } from "@/components/wish-options";
import { getReservationToken } from "@/components/reserve-dialog";
import { thumb } from "@/lib/image";

type Wish = {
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
  reservation?: { reservedBy: string } | null;
  receivedAt?: string | null;
};

function domainOf(url: string | null) {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace("www.", "");
  } catch {
    return null;
  }
}

/**
 * Everything about a friend's wish in one place: photo, price, details (size, colour…), note,
 * the product link, and "Réserver" when it's still free.
 */
export function WishDetailDialog({
  wish,
  onOpenChange,
  onReserve,
}: {
  wish: Wish | null;
  onOpenChange: (open: boolean) => void;
  onReserve?: (wish: Wish) => void;
}) {
  const mine = !!wish && !!getReservationToken(wish.id);
  const taken = !!wish && (!!wish.reservation || !!wish.receivedAt);
  const domain = domainOf(wish?.url ?? null);

  return (
    <Dialog open={!!wish} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        {wish && (
          <div className="space-y-4">
            {wish.imageUrl && (
              <div className="overflow-hidden rounded-2xl bg-white">
                <WishImage
                  src={thumb(wish.imageUrl, 900)}
                  fallbackSrc={wish.imageOriginalUrl}
                  width={wish.imageWidth}
                  height={wish.imageHeight}
                  alt={wish.title}
                />
              </div>
            )}
            <div className="space-y-1">
              {domain && <p className="text-xs text-muted-foreground">{domain}</p>}
              <DialogTitle className="text-lg leading-snug">{wish.title}</DialogTitle>
              {wish.price != null && <p className="text-base font-semibold tabular-nums">{wish.price.toFixed(2)} €</p>}
            </div>
            {/* Above the note: the giver must not miss the size / colour. */}
            <WishOptionsList options={wish.options} />
            {wish.description ? (
              <DialogDescription className="whitespace-pre-line text-sm">{wish.description}</DialogDescription>
            ) : (
              <DialogDescription className="sr-only">Détails du souhait</DialogDescription>
            )}

            <div className="space-y-2">
              {onReserve && !taken && (
                <Button className="w-full rounded-xl" onClick={() => onReserve(wish)}>
                  <Gift className="h-4 w-4" /> Réserver ce cadeau
                </Button>
              )}
              {onReserve && taken && (
                <p className="rounded-xl border border-border/60 bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
                  {mine
                    ? "Vous offrez ce cadeau"
                    : wish.receivedAt
                      ? "Déjà offert"
                      : wish.reservation?.reservedBy
                        ? `Déjà réservé par ${wish.reservation.reservedBy}`
                        : "Déjà réservé"}
                </p>
              )}
              {wish.url && (
                <Button asChild variant={onReserve && !taken ? "outline" : "default"} className="w-full rounded-xl">
                  <a href={`/api/go?url=${encodeURIComponent(wish.url)}`} target="_blank" rel="noopener noreferrer">
                    Voir le produit <ArrowUpRight className="h-4 w-4" />
                  </a>
                </Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
