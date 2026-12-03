"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { FollowButton } from "@/components/follow-button";

interface UserCardProps {
  user: {
    id: string;
    name: string | null;
    image: string | null;
    slug: string | null;
    isFollowing: boolean;
  };
  /** Followers list: show "Retirer" to remove this person from my followers. */
  onRemove?: () => void;
}

export function UserCard({ user, onRemove }: UserCardProps) {
  // Two-step "Retirer" → "Confirmer" so a stray click doesn't remove anyone.
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);

  async function remove() {
    if (!confirming) return setConfirming(true);
    setRemoving(true);
    try {
      const res = await fetch("/api/follows/followers", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });
      if (!res.ok) throw new Error();
      toast.success(`${user.name || "Cette personne"} ne vous suit plus`);
      onRemove?.();
    } catch {
      toast.error("Impossible de retirer cet abonné");
      setRemoving(false);
      setConfirming(false);
    }
  }

  const content = (
    <>
      <Avatar className="h-10 w-10 shrink-0">
        {user.image ? (
          <AvatarImage src={user.image} alt={user.name || ""} />
        ) : null}
        <AvatarFallback>
          {user.name?.[0]?.toUpperCase() || "?"}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <span className="font-medium text-sm truncate block">
          {user.name || "Anonyme"}
        </span>
        {user.slug && (
          <span className="text-xs text-muted-foreground truncate block">
            @{user.slug}
          </span>
        )}
      </div>
    </>
  );

  return (
    <div className="flex items-center justify-between p-3 rounded-2xl border border-border/60 bg-card transition-all duration-300 hover:shadow-md hover:border-foreground/15">
      <Link href={`/u/${user.slug || user.id}`} className="flex items-center gap-3 min-w-0 flex-1">
        {content}
      </Link>
      <div className="flex items-center gap-2 shrink-0">
        {onRemove && (
          <Button
            variant={confirming ? "destructive" : "ghost"}
            size="sm"
            disabled={removing}
            onClick={() => void remove()}
            onBlur={() => !removing && setConfirming(false)}
          >
            {confirming ? "Confirmer" : "Retirer"}
          </Button>
        )}
        <FollowButton
          type="user"
          targetId={user.id}
          initialFollowing={user.isFollowing}
        />
      </div>
    </div>
  );
}
