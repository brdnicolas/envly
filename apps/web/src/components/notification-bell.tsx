"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Bell, Check, X } from "lucide-react";
import { toast } from "sonner";
import { useNotifications } from "@/hooks/use-data";
import { cn } from "@/lib/utils";

interface Actor {
  id: string;
  name: string | null;
  image: string | null;
  slug: string | null;
}

interface Notification {
  id: string;
  type: string;
  data: {
    collectionId?: string;
    collectionName?: string;
    invitedByName?: string;
    collaboratorId?: string;
    added?: boolean;
    role?: "EDITOR" | "VIEWER";
    followerName?: string;
    fromName?: string;
    wishTitle?: string;
    message?: string;
  };
  read: boolean;
  createdAt: string;
  /** Who it's about (follower, who shared, who thanked), with their current name and photo. */
  actor?: Actor | null;
  /** I already follow the actor (no "Suivre en retour" then). */
  following?: boolean;
  /** Old-style invitation still waiting for an answer. */
  pending?: boolean;
}

type Mutate = (data?: Notification[] | ((prev?: Notification[]) => Notification[] | undefined), opts?: { revalidate?: boolean }) => void;

export function NotificationBell() {
  const { data: notifications = [], mutate } = useNotifications() as unknown as { data: Notification[]; mutate: Mutate };
  const [open, setOpen] = useState(false);
  // Unread when the panel was opened: still highlighted while it's open, even though the badge is cleared.
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const containerRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  // Opening the panel = seen: the badge goes away right away.
  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (!next || unreadCount === 0) return;
    setFresh(new Set(notifications.filter((n) => !n.read).map((n) => n.id)));
    mutate((prev) => prev?.map((n) => ({ ...n, read: true })), { revalidate: false });
    void fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
  };

  const handleRespond = async (notification: Notification, accept: boolean) => {
    const { collectionId, collaboratorId } = notification.data;
    if (!collectionId || !collaboratorId) return;
    const res = await fetch(`/api/collections/${collectionId}/collaborators/${collaboratorId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: accept ? "ACCEPTED" : "DECLINED" }),
    });
    if (res.ok) {
      toast.success(accept ? "Invitation acceptée" : "Invitation déclinée");
      mutate((prev) => prev?.map((n) => (n.id === notification.id ? { ...n, pending: false } : n)), { revalidate: false });
    } else {
      toast.error("Une erreur est survenue");
    }
  };

  const followBack = async (notification: Notification) => {
    const actorId = notification.actor?.id;
    if (!actorId) return;
    // Optimistic: every notification from this person flips to "Abonné".
    mutate((prev) => prev?.map((n) => (n.actor?.id === actorId ? { ...n, following: true } : n)), { revalidate: false });
    const res = await fetch("/api/follows/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: actorId }),
    });
    if (!res.ok) {
      mutate((prev) => prev?.map((n) => (n.actor?.id === actorId ? { ...n, following: false } : n)), { revalidate: false });
      toast.error("Impossible de suivre cette personne");
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <Button variant="ghost" size="icon" className="rounded-full relative" onClick={toggle} aria-label="Notifications">
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-medium flex items-center justify-center">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-[22rem] max-w-[calc(100vw-1.5rem)] bg-popover/95 backdrop-blur-xl border border-border/60 rounded-2xl shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-border/60">
            <h3 className="text-sm font-medium">Notifications</h3>
          </div>
          <div className="max-h-[26rem] overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="text-sm text-muted-foreground p-6 text-center">Aucune notification</p>
            ) : (
              notifications.map((n) => (
                <NotificationItem
                  key={n.id}
                  notification={n}
                  fresh={fresh.has(n.id)}
                  onRespond={handleRespond}
                  onFollowBack={followBack}
                  onNavigate={() => setOpen(false)}
                />
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** "il y a 3 h" style, short like Instagram. */
function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "à l’instant";
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} j`;
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

function NotificationItem({
  notification: n,
  fresh,
  onRespond,
  onFollowBack,
  onNavigate,
}: {
  notification: Notification;
  fresh: boolean;
  onRespond: (n: Notification, accept: boolean) => void;
  onFollowBack: (n: Notification) => void;
  onNavigate: () => void;
}) {
  const d = n.data;
  const actor = n.actor;
  const name = actor?.name ?? d.followerName ?? d.invitedByName ?? d.fromName ?? "Quelqu’un";
  const profileHref = actor ? `/u/${actor.slug ?? actor.id}` : null;

  let text: React.ReactNode = null;
  let href: string | null = profileHref;
  if (n.type === "NEW_FOLLOWER") {
    text = "a commencé à vous suivre.";
  } else if (n.type === "COLLABORATION_INVITE") {
    href = d.collectionId ? `/collection/${d.collectionId}` : profileHref;
    text = d.added ? (
      <>
        partage <span className="font-medium">{d.collectionName}</span> avec vous{d.role === "EDITOR" ? " : vous pouvez y ajouter des envies" : ""}.
      </>
    ) : (
      <>
        vous invite à collaborer sur <span className="font-medium">{d.collectionName}</span>.
      </>
    );
  } else if (n.type === "THANKS") {
    text = (
      <>
        vous remercie pour <span className="font-medium">{d.wishTitle}</span> 💛
        {d.message && <span className="mt-0.5 block italic text-muted-foreground">« {d.message} »</span>}
      </>
    );
  } else {
    return null;
  }

  const showFollowBack = n.type === "NEW_FOLLOWER" && actor && !n.following;
  const body = (
    <>
      <Avatar className="h-10 w-10 shrink-0">
        {actor?.image && <AvatarImage src={actor.image} alt="" />}
        <AvatarFallback className="text-sm">{name.charAt(0).toUpperCase()}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug">
          <span className="font-semibold">{name}</span> {text}{" "}
          <span className="text-xs text-muted-foreground whitespace-nowrap">{ago(n.createdAt)}</span>
        </p>
      </div>
    </>
  );

  return (
    <div className={cn("flex items-center gap-3 px-4 py-3 border-b border-border/40 last:border-0 transition-colors", fresh && "bg-accent/30")}>
      {href ? (
        <Link href={href} onClick={onNavigate} className="flex min-w-0 flex-1 items-center gap-3 hover:opacity-80">
          {body}
        </Link>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3">{body}</div>
      )}
      {showFollowBack && (
        <Button size="sm" className="h-8 shrink-0 rounded-xl px-3 text-xs" onClick={() => onFollowBack(n)}>
          Suivre en retour
        </Button>
      )}
      {n.pending && (
        <div className="flex shrink-0 gap-1.5">
          <Button size="icon" className="h-8 w-8 rounded-xl" aria-label="Accepter" onClick={() => onRespond(n, true)}>
            <Check className="h-3.5 w-3.5" />
          </Button>
          <Button variant="outline" size="icon" className="h-8 w-8 rounded-xl" aria-label="Décliner" onClick={() => onRespond(n, false)}>
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}
