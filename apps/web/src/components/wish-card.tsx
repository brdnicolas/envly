"use client";

import { thumb } from "@/lib/image";
import { WishImage } from "@/components/wish-image";
import { WishOptionsPills } from "@/components/wish-options";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CancelReservationButton, getReservationToken } from "@/components/reserve-dialog";
import { Gift, Heart, Pencil, Trash2, Star } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PoolBadge, PoolProgress, type PoolSummary } from "@/components/gift-pool-summary";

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
  /** Owner / editors of a list with `showReserved`: someone offers it (never who). */
  reserved?: boolean;
  receivedAt?: string | null;
  /** Friends: a running group gift (progress, organizer). */
  pool?: PoolSummary | null;
}

function getDomain(url: string | null) {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace("www.", "");
  } catch {
    return null;
  }
}

function getProductUrl(url: string | null) {
  if (!url) return undefined;
  return `/api/go?url=${encodeURIComponent(url)}`;
}

export function WishCard({
  wish,
  isOwner,
  onDeleted,
  onReserve,
  onEdit,
  onTogglePriority,
  onCancelReservation,
  onOpen,
  creatorName,
  hideReservation = false,
  manageReceived = false,
}: {
  wish: Wish;
  isOwner: boolean;
  onDeleted?: (id: string) => void;
  onReserve?: (wish: Wish) => void;
  onEdit?: (wish: Wish) => void;
  onTogglePriority?: (wish: Wish) => void;
  onCancelReservation?: (wishId: string) => void;
  /** Friends: open the wish's detail (photo, details, note, link) instead of going straight to the shop. */
  onOpen?: (wish: Wish) => void;
  creatorName?: string;
  hideReservation?: boolean;
  /** The list owner can mark the gift as received, then thank the (anonymous) giver. */
  manageReceived?: boolean;
}) {
  const [received, setReceived] = useState(!!wish.receivedAt);

  const toggleReceived = async () => {
    const next = !received;
    setReceived(next);
    const res = await fetch(`/api/wishes/${wish.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ received: next }),
    });
    if (!res.ok) {
      setReceived(!next);
      toast.error("Une erreur est survenue");
    } else if (next) {
      toast.success("Marqué comme reçu 🎁 Vous pouvez maintenant dire merci.");
    }
  };

  const sendThanks = async () => {
    const message = prompt("Votre message de remerciement (la personne restera anonyme pour vous) :");
    if (!message?.trim()) return;
    const res = await fetch(`/api/wishes/${wish.id}/thanks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) toast.success("Merci envoyé 💛");
    else toast.error(data.error || "Une erreur est survenue");
  };

  const handleDelete = () => {
    if (!confirm("Supprimer ce souhait ?")) return;
    onDeleted?.(wish.id);
    toast.success("Souhait supprimé");
    fetch(`/api/wishes/${wish.id}`, { method: "DELETE" }).then((res) => {
      if (!res.ok) toast.error("Échec de la suppression");
    });
  };

  // A running group gift isn't "taken": friends are invited to join it, so the card stays bright.
  const pool = !isOwner && !received ? wish.pool : null;
  const isReserved = !pool && (!!wish.reservation || (!isOwner && received));
  const domain = getDomain(wish.url);

  return (
    <div
      className={`group relative flex flex-col rounded-2xl overflow-hidden border border-border/60 bg-card transition-all duration-300 hover:shadow-lg hover:border-foreground/15 ${isReserved && !isOwner ? "opacity-60" : ""}`}
    >
      {/* Image */}
      <a
        href={getProductUrl(wish.url)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onOpen ? (e) => { e.preventDefault(); onOpen(wish); } : undefined}
        className={`relative block overflow-hidden bg-muted/20 ${wish.url || onOpen ? "cursor-pointer" : "cursor-default"}`}
      >
        {wish.imageUrl ? (
          <WishImage
            src={thumb(wish.imageUrl, 640)}
            fallbackSrc={wish.imageOriginalUrl}
            width={wish.imageWidth}
            height={wish.imageHeight}
            alt={wish.title}
            className="group-hover:scale-105"
          />
        ) : (
          <div className="w-full aspect-[4/3] flex items-center justify-center">
            <span className="text-2xl text-muted-foreground/20">?</span>
          </div>
        )}
        <WishOptionsPills options={wish.options} />
        {pool && pool.target != null && <PoolProgress pool={pool} className="absolute inset-x-3 bottom-3 bg-black/25" />}
      </a>

      {/* Priority toggle (top-left) */}
      {isOwner && (
        <button
          className={`absolute top-2 left-2 h-7 w-7 rounded-xl backdrop-blur-sm flex items-center justify-center shadow-sm transition-all duration-200 ${
            wish.isPriority
              ? "bg-amber-400/90"
              : "bg-background/80 hover:bg-background md:opacity-0 md:group-hover:opacity-100"
          }`}
          onClick={() => onTogglePriority?.(wish)}
          title={wish.isPriority ? "Retirer la priorité" : "Marquer comme prioritaire"}
        >
          <Star className={`h-3 w-3 ${wish.isPriority ? "fill-white text-white" : ""}`} />
        </button>
      )}

      {/* Priority indicator (non-owner) */}
      {!isOwner && wish.isPriority && (
        <div className="absolute top-2 left-2">
          <div className="h-7 w-7 rounded-xl bg-amber-400/90 backdrop-blur-sm flex items-center justify-center shadow-sm">
            <Star className="h-3 w-3 fill-white text-white" />
          </div>
        </div>
      )}

      {/* Owner actions (top-right) */}
      {isOwner && (
        <div className="absolute top-2 right-2 flex gap-1 md:opacity-0 md:group-hover:opacity-100 transition-all duration-200">
          <button
            className="h-7 w-7 rounded-xl bg-background/80 backdrop-blur-sm flex items-center justify-center hover:bg-background shadow-sm transition-colors"
            onClick={() => onEdit?.(wish)}
          >
            <Pencil className="h-3 w-3" />
          </button>
          <button
            className="h-7 w-7 rounded-xl bg-background/80 backdrop-blur-sm flex items-center justify-center hover:bg-background shadow-sm text-destructive transition-colors"
            onClick={handleDelete}
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Group gift badge */}
      {pool && (
        <div className={`absolute top-2 ${wish.isPriority ? "left-11" : "left-2"}`}>
          <PoolBadge pool={pool} />
        </div>
      )}

      {/* Reserved / received badge */}
      {!isOwner && isReserved && (
        <div className="absolute top-2 left-2">
          <Badge variant="secondary" className="text-[10px] shadow-sm px-2 py-0.5 rounded-lg backdrop-blur-sm">
            {received ? "Déjà offert" : `Réservé par ${wish.reservation?.reservedBy}`}
          </Badge>
        </div>
      )}

      {/* Info */}
      <div className="p-3 flex flex-col gap-0.5 flex-1">
        {wish.url ? (
          <a
            href={getProductUrl(wish.url)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onOpen ? (e) => { e.preventDefault(); onOpen(wish); } : undefined}
            className="text-xs font-medium leading-tight line-clamp-2 hover:underline underline-offset-2"
          >
            {wish.title}
          </a>
        ) : onOpen ? (
          <button type="button" onClick={() => onOpen(wish)} className="text-left text-xs font-medium leading-tight line-clamp-2 hover:underline underline-offset-2">
            {wish.title}
          </button>
        ) : (
          <h3 className="text-xs font-medium leading-tight line-clamp-2">{wish.title}</h3>
        )}
        {wish.description && (
          <p className="text-[10px] text-muted-foreground line-clamp-2">{wish.description}</p>
        )}
        {creatorName && (
          <span className="text-[10px] text-muted-foreground">par {creatorName}</span>
        )}
        <div className="flex items-center justify-between mt-auto pt-1">
          {domain && (
            <span className="text-[10px] text-muted-foreground truncate">{domain}</span>
          )}
          {wish.price != null && (
            <span className="text-xs font-semibold tabular-nums ml-auto">
              {wish.price.toFixed(2)}&euro;
            </span>
          )}
        </div>

        {isOwner && wish.reserved && !received && (
          <span className="mt-2 inline-flex w-fit items-center gap-1 rounded-lg bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
            <Gift className="h-3 w-3" /> Réservé par un proche
          </span>
        )}

        {manageReceived && (
          <div className="mt-2 flex gap-1.5">
            <Button
              variant={received ? "secondary" : "outline"}
              size="sm"
              className="h-7 flex-1 rounded-xl text-[11px]"
              onClick={toggleReceived}
              title={received ? "Annuler « reçu »" : "Marquer comme reçu"}
            >
              <Gift className="h-3 w-3" /> {received ? "Reçu" : "Marquer reçu"}
            </Button>
            {received && (
              <Button variant="outline" size="sm" className="h-7 rounded-xl text-[11px]" onClick={sendThanks}>
                <Heart className="h-3 w-3" /> Merci
              </Button>
            )}
          </div>
        )}

        {!isOwner && !hideReservation && !isReserved && (
          <Button
            variant="default"
            size="sm"
            className="w-full h-7 text-[11px] mt-2 rounded-xl"
            onClick={() => onReserve?.(wish)}
          >
            Réserver
          </Button>
        )}
        {!isOwner && !hideReservation && isReserved && getReservationToken(wish.id) && onCancelReservation && (
          <CancelReservationButton
            wishId={wish.id}
            onCancelled={onCancelReservation}
          />
        )}
      </div>
    </div>
  );
}
