"use client";

import { useState } from "react";
import { ArrowUpRight, Check, Gift, Star, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { WishOptionsList } from "@/components/wish-options";
import {
  CancelReservationButton,
  getReservationToken,
} from "@/components/reserve-dialog";
import {
  PoolCard,
  poolAction,
  type PoolSummary,
} from "@/components/gift-pool-summary";
import { thumb } from "@/lib/image";
import { cn } from "@/lib/utils";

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
  isPriority?: boolean;
  reservation?: { reservedBy: string } | null;
  receivedAt?: string | null;
  pool?: PoolSummary | null;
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
 * The photo, full-bleed like on the cards (edge to edge, no frame), whatever the photo: white packshot or
 * real-life shot.
 */
function Stage({ wish }: { wish: Wish }) {
  const known =
    wish.imageWidth && wish.imageHeight
      ? wish.imageWidth / wish.imageHeight
      : null;
  const [loaded, setLoaded] = useState<number | null>(null);
  const raw = known ?? loaded ?? 1;
  const ratio = Math.min(Math.max(raw, 0.72), 1.4);
  // Desktop column is portrait: a landscape photo (mostly white packshots) is shown whole on the white
  // column instead of being cropped.
  const wide = raw > 1.05;

  return (
    // Phones: the photo's own ratio. Desktop: as tall as the info column (at least 480px), photo covering it.
    <div
      className="relative min-w-0 max-h-[55vh] overflow-hidden bg-white aspect-[var(--ratio)] md:aspect-auto md:max-h-none md:min-h-[480px]"
      style={{ "--ratio": ratio } as React.CSSProperties}
    >
      {wish.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={thumb(wish.imageUrl, 900)}
          onLoad={(e) => {
            const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
            if (w && h) setLoaded(w / h);
          }}
          onError={(e) => {
            if (
              wish.imageOriginalUrl &&
              e.currentTarget.src !== wish.imageOriginalUrl
            )
              e.currentTarget.src = wish.imageOriginalUrl;
          }}
          alt={wish.title}
          className={`absolute inset-0 h-full w-full object-cover ${wide ? "md:object-contain md:p-6" : ""}`}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-muted/30">
          <Gift className="h-12 w-12 text-muted-foreground/40" />
        </div>
      )}
      {wish.isPriority && (
        <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-semibold text-black">
          <Star className="h-3 w-3 fill-current" /> Coup de cœur
        </span>
      )}
    </div>
  );
}

const first = (name: string | null | undefined) =>
  name?.trim().split(/\s+/)[0] || null;

/**
 * Everything about a friend's wish in one place: the product on a clean white stage (left on desktop, top on
 * phones), then shop, title, price, details (size, colour…), the owner's note and the actions.
 */
export function WishDetailDialog({
  wish,
  ownerName,
  onOpenChange,
  onReserve,
  onVisitProduct,
  onCancelReservation,
  nudge = false,
}: {
  wish: Wish | null;
  ownerName?: string | null;
  onOpenChange: (open: boolean) => void;
  onReserve?: (wish: Wish) => void;
  /** Called when the giver leaves for the shop (to ask, once back, whether they bought it). */
  onVisitProduct?: (wish: Wish) => void;
  /** My own reservation (made from this browser) can be cancelled from here. */
  onCancelReservation?: (wishId: string) => void;
  /** Back from the shop: "Vous l'avez acheté ?" above the Réserver button. */
  nudge?: boolean;
}) {
  const mine = !!wish && !!getReservationToken(wish.id);
  const taken = !!wish && (!!wish.reservation || !!wish.receivedAt);
  // A running group gift replaces the "already reserved" note: progress + join.
  const pool = wish && !wish.receivedAt ? wish.pool : null;
  // "Offrir ce cadeau" → "Seul" / "À plusieurs", per wish (back to the button when another wish opens).
  const [choosingFor, setChoosingFor] = useState<string | null>(null);
  const choosing = !!wish && choosingFor === wish.id;
  const shopLink = wish?.url
    ? `/api/go?url=${encodeURIComponent(wish.url)}`
    : null;
  const domain = domainOf(wish?.url ?? null);
  const owner = first(ownerName);

  return (
    <Dialog open={!!wish} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="gap-0 border-border/60 p-0 sm:max-w-3xl sm:rounded-3xl sm:max-h-[92vh] sm:pt-0 sm:pb-0 md:overflow-hidden"
      >
        {wish && (
          <div className="grid md:grid-cols-[1.05fr_1fr]">
            <Stage key={wish.id} wish={wish} />

            {/* Info */}
            <div className="relative flex flex-col gap-6 p-6 md:p-8 md:max-h-[92vh] md:overflow-y-auto">
              <DialogClose
                className="absolute right-4 top-4 hidden h-9 w-9 items-center justify-center rounded-full bg-muted/60 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:flex"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </DialogClose>

              <div className="space-y-2 md:pr-10">
                {domain && (
                  <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    {domain}
                  </p>
                )}
                <DialogTitle className="text-xl font-semibold leading-snug tracking-tight md:text-2xl">
                  {wish.title}
                </DialogTitle>
                {wish.price != null && (
                  <p className="text-2xl font-semibold tabular-nums">
                    {wish.price.toFixed(2).replace(".", ",")} €
                  </p>
                )}
              </div>

              {/* Above the note: the giver must not miss the size / colour. */}
              <WishOptionsList options={wish.options} />

              {wish.description ? (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    {owner ? `Le mot de ${owner}` : "Note"}
                  </p>
                  <DialogDescription className="whitespace-pre-line text-sm leading-relaxed text-foreground/85">
                    {wish.description}
                  </DialogDescription>
                </div>
              ) : (
                <DialogDescription className="sr-only">
                  Détails du souhait
                </DialogDescription>
              )}

              <div className="mt-auto space-y-2.5 pt-2">
                {nudge && onReserve && !taken && (
                  <div className="rounded-2xl border border-foreground/20 bg-foreground/5 px-4 py-3">
                    <p className="text-sm font-semibold">
                      Vous l’avez acheté ?
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Réservez-le pour que personne d’autre ne l’offre.
                    </p>
                  </div>
                )}

                {/* Free: "Offrir ce cadeau" splits into "Seul" / "À plusieurs"; the shop icon turns into a close. */}
                {onReserve && !taken && (
                  <div className="flex gap-2">
                    <div
                      className={cn(
                        "grid flex-1 transition-[grid-template-columns,column-gap] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]",
                        choosing
                          ? "grid-cols-[1fr_1fr] gap-x-2"
                          : "grid-cols-[1fr_0fr] gap-x-0",
                      )}
                    >
                      <Button
                        size="lg"
                        className="h-12 min-w-0 overflow-hidden rounded-2xl text-[15px]"
                        onClick={() =>
                          choosing || nudge
                            ? onReserve(wish)
                            : setChoosingFor(wish.id)
                        }
                      >
                        <span
                          key={choosing ? "alone" : "offer"}
                          className="inline-flex items-center gap-2 whitespace-nowrap animate-in fade-in zoom-in-95 duration-200"
                        >
                          <Gift className="h-4 w-4" />
                          {choosing
                            ? "Seul"
                            : nudge
                              ? "Je l’ai acheté"
                              : "Offrir ce cadeau"}
                        </span>
                      </Button>
                      <Button
                        asChild
                        size="lg"
                        className={cn(
                          "h-12 min-w-0 overflow-hidden rounded-2xl px-0 text-[15px] transition-opacity duration-300",
                          choosing
                            ? "opacity-100"
                            : "pointer-events-none opacity-0",
                        )}
                      >
                        <a
                          href={`/gift-pool/${wish.id}`}
                          tabIndex={choosing ? 0 : -1}
                          aria-hidden={!choosing}
                        >
                          <span className="inline-flex items-center gap-2 whitespace-nowrap">
                            <Users className="h-4 w-4" /> À plusieurs
                          </span>
                        </a>
                      </Button>
                    </div>
                    {choosing ? (
                      <Button
                        size="lg"
                        variant="outline"
                        className="h-12 w-12 shrink-0 rounded-2xl p-0"
                        onClick={() => setChoosingFor(null)}
                        aria-label="Retour"
                      >
                        <X className="h-5 w-5 animate-in spin-in-90 fade-in duration-200" />
                      </Button>
                    ) : (
                      shopLink && (
                        <ShopIconButton
                          href={shopLink}
                          domain={domain}
                          onClick={() => onVisitProduct?.(wish)}
                        />
                      )
                    )}
                  </div>
                )}

                {/* Running group gift: progress, then join / manage. */}
                {onReserve && pool && (
                  <>
                    <PoolCard pool={pool} />
                    <div className="flex gap-2">
                      <Button
                        asChild
                        size="lg"
                        className="h-12 flex-1 rounded-2xl text-[15px]"
                      >
                        <a href={`/gift-pool/${wish.id}`}>
                          <Users className="h-4 w-4" /> {poolAction(pool)}
                        </a>
                      </Button>
                      {shopLink && (
                        <ShopIconButton
                          href={shopLink}
                          domain={domain}
                          onClick={() => onVisitProduct?.(wish)}
                        />
                      )}
                    </div>
                  </>
                )}

                {onReserve && taken && !pool && (
                  <div className="flex items-center gap-2.5 rounded-2xl bg-muted/50 px-4 py-3.5 text-sm">
                    {mine ? (
                      <Check className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <Gift className="h-4 w-4 text-muted-foreground" />
                    )}
                    <span
                      className={`flex-1 ${mine ? "font-medium" : "text-muted-foreground"}`}
                    >
                      {mine
                        ? "Vous offrez ce cadeau"
                        : wish.receivedAt
                          ? "Déjà offert"
                          : wish.reservation?.reservedBy
                            ? `Déjà réservé par ${wish.reservation.reservedBy}`
                            : "Déjà réservé"}
                    </span>
                    {mine && onCancelReservation && (
                      <CancelReservationButton
                        wishId={wish.id}
                        onCancelled={onCancelReservation}
                        label="Annuler"
                        className="h-8 rounded-xl px-3 text-xs"
                      />
                    )}
                  </div>
                )}
                {/* Nothing to offer here (taken, or not a friend's list): the shop is the main action. */}
                {shopLink && (!onReserve || (taken && !pool)) && (
                  <Button
                    asChild
                    size="lg"
                    className="h-12 w-full rounded-2xl text-[15px]"
                  >
                    <a
                      href={shopLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onVisitProduct?.(wish)}
                    >
                      Voir sur {domain ?? "le site"}{" "}
                      <ArrowUpRight className="h-4 w-4" />
                    </a>
                  </Button>
                )}
              </div>
            </div>

            {/* Phones: close button over the white stage. */}
            <DialogClose
              className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur md:hidden"
              aria-label="Fermer"
            >
              <X className="h-4 w-4" />
            </DialogClose>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The shop, as a square icon button next to the main action. */
function ShopIconButton({
  href,
  domain,
  onClick,
}: {
  href: string;
  domain: string | null;
  onClick?: () => void;
}) {
  return (
    <Button
      asChild
      size="lg"
      variant="outline"
      className="h-12 w-12 shrink-0 rounded-2xl p-0"
    >
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onClick}
        title={`Voir sur ${domain ?? "le site"}`}
        aria-label={`Voir sur ${domain ?? "le site"}`}
      >
        <ArrowUpRight className="h-5 w-5" />
      </a>
    </Button>
  );
}
