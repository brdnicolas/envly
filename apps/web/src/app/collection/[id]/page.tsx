"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter, useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { WishCard } from "@/components/wish-card";
import { EditWishDialog } from "@/components/edit-wish-dialog";
import { CollectionForm } from "@/components/collection-form";
import { InviteCollaboratorsDialog } from "@/components/invite-collaborators-dialog";
import { ShareLinkDialog } from "@/components/share-link-dialog";
import { Plus, ArrowLeft, Share2, Pencil, LogOut, Globe, Lock, Link2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { useCollection } from "@/hooks/use-data";
import { MasonryGrid } from "@/components/masonry-grid";

interface Wish {
  id: string;
  title: string;
  description: string | null;
  url: string | null;
  imageUrl: string | null;
  imageOriginalUrl?: string | null;
  price: number | null;
  isPriority?: boolean;
  collectionId?: string;
  creatorId?: string | null;
  creator?: { id: string; name: string | null } | null;
  receivedAt?: string | null;
  /** Only with `showReserved`: someone offers it (never who). */
  reserved?: boolean;
}

interface CollaboratorUser {
  id: string;
  name: string | null;
  image: string | null;
}

interface Collaborator {
  id: string;
  userId: string;
  status: string;
  role?: "EDITOR" | "VIEWER";
  user: CollaboratorUser;
}

interface Collection {
  id: string;
  name: string;
  description: string | null;
  slug: string;
  isPublic: boolean;
  showReserved?: boolean;
  /** Owner only: secret link of a private list (null = not shared by link). */
  shareKey?: string | null;
  wishes: Wish[];
  role: "owner" | "collaborator" | "viewer";
  user: CollaboratorUser;
  collaborators: Collaborator[];
}

/** Owner's photo (Instagram-style "+" badge for the owner) followed by the people with access. */
function CollaboratorAvatars({
  owner,
  collaborators,
  isOwner,
  onInviteClick,
}: {
  owner: CollaboratorUser;
  collaborators: Collaborator[];
  isOwner: boolean;
  onInviteClick: () => void;
}) {
  const others = collaborators.map((c) => c.user);
  const shown = others.slice(0, 3);
  const face = (person: CollaboratorUser, className = "") => (
    <Avatar key={person.id} className={`h-8 w-8 border-2 border-background ${className}`} title={person.name || "Anonyme"}>
      {person.image ? <AvatarImage src={person.image} alt={person.name || ""} /> : null}
      <AvatarFallback className="text-[10px] font-medium">{person.name?.[0]?.toUpperCase() || "?"}</AvatarFallback>
    </Avatar>
  );
  const content = (
    <>
      <span className="relative">
        {face(owner)}
        {isOwner && (
          <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-background bg-foreground text-background">
            <Plus className="h-2.5 w-2.5" strokeWidth={3} />
          </span>
        )}
      </span>
      {shown.length > 0 && <span className="ml-1 flex -space-x-2">{shown.map((p) => face(p))}</span>}
      {others.length > shown.length && (
        <span className="-ml-2 flex h-8 w-8 items-center justify-center rounded-full border-2 border-background bg-muted text-[10px] font-medium">
          +{others.length - shown.length}
        </span>
      )}
    </>
  );
  return isOwner ? (
    <button onClick={onInviteClick} className="flex items-center transition-opacity hover:opacity-80" title="Partager la liste">
      {content}
    </button>
  ) : (
    <div className="flex items-center">{content}</div>
  );
}

export default function CollectionPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: session } = useSession();
  const { data: collection, mutate: mutateCollection, isLoading: loading, error } = useCollection(id) as {
    data: Collection | undefined;
    mutate: (data?: Collection | ((prev?: Collection) => Collection | undefined), opts?: { revalidate?: boolean }) => void;
    isLoading: boolean;
    error: Error | undefined;
  };
  const navigateToAdd = () => router.push(`/add?collectionId=${id}`);
  const [showEditCollection, setShowEditCollection] = useState(false);
  const [showInviteDialog, setShowInviteDialog] = useState(false);
  const [editingWish, setEditingWish] = useState<Wish | null>(null);
  const [leavingCollab, setLeavingCollab] = useState(false);

  const isOwner = collection?.role === "owner";
  const isCollaborator = collection?.role === "collaborator";
  const currentUserId = session?.user?.id;

  // Redirect on error (not found / unauthorized)
  useEffect(() => {
    if (error) {
      router.push("/");
    }
  }, [error, router]);

  // Shared with me read-only (or a friend's public list): the friend view, where I can reserve.
  useEffect(() => {
    if (collection?.role === "viewer") router.replace(`/w/${collection.slug}`);
  }, [collection?.role, collection?.slug, router]);

  const togglePublic = async () => {
    if (!collection) return;
    const res = await fetch(`/api/collections/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublic: !collection.isPublic }),
    });
    if (res.ok) {
      mutateCollection({ ...collection, isPublic: !collection.isPublic }, { revalidate: false });
      toast.success(collection.isPublic ? "Collection maintenant privée" : "Collection maintenant publique");
    }
  };

  // Share = copy the public link, with a small "Lien copié" that fades out on its own.
  const [copied, setCopied] = useState(false);
  const [showShareLink, setShowShareLink] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);
  const copyShareLink = async () => {
    if (!collection) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/w/${collection.slug}`);
    } catch {
      toast.error("Impossible de copier le lien");
      return;
    }
    setCopied(true);
    clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), 1800);
  };

  const handleWishDeleted = (wishId: string) => {
    if (!collection) return;
    mutateCollection(
      { ...collection, wishes: collection.wishes.filter((w) => w.id !== wishId) },
      { revalidate: false }
    );
  };

  const handleTogglePriority = async (wish: Wish) => {
    if (!collection) return;
    const newPriority = !wish.isPriority;
    mutateCollection(
      { ...collection, wishes: collection.wishes.map((w) => w.id === wish.id ? { ...w, isPriority: newPriority } : w) },
      { revalidate: false }
    );
    toast.success(newPriority ? "Marqué comme prioritaire" : "Priorité retirée");
    const res = await fetch(`/api/wishes/${wish.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPriority: newPriority }),
    });
    if (!res.ok) {
      mutateCollection(
        (prev) => prev ? { ...prev, wishes: prev.wishes.map((w) => (w.id === wish.id ? { ...w, isPriority: wish.isPriority } : w)) } : prev,
        { revalidate: false }
      );
      toast.error("Échec de la mise à jour");
    }
  };

  const handleLeaveCollab = async () => {
    if (!collection || !currentUserId) return;
    setLeavingCollab(true);
    try {
      const res = await fetch(`/api/collections/${id}/collaborators/leave`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success("Vous avez quitté la collaboration");
        router.push("/");
      } else {
        toast.error("Erreur");
      }
    } catch {
      toast.error("Erreur");
    }
    setLeavingCollab(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 max-w-6xl mx-auto w-full px-4 py-8">
          <Skeleton className="h-8 w-16 mb-4 rounded-xl" />
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-8">
            <div className="space-y-2">
              <Skeleton className="h-7 w-48" />
              <Skeleton className="h-4 w-64" />
            </div>
            <div className="flex items-center gap-2">
              <div className="flex -space-x-2">
                {[1, 2].map((i) => (
                  <Skeleton key={i} className="h-8 w-8 rounded-full" />
                ))}
              </div>
              <Skeleton className="h-7 w-20 rounded-full" />
              <Skeleton className="h-8 w-8 rounded-xl" />
              <Skeleton className="h-9 w-24 rounded-xl" />
            </div>
          </div>
          <MasonryGrid>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="rounded-2xl border border-border/60 bg-card overflow-hidden">
                <Skeleton className="w-full aspect-[3/4]" />
                <div className="p-3 space-y-1.5">
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-16" />
                </div>
              </div>
            ))}
          </MasonryGrid>
        </main>
      </div>
    );
  }

  if (!collection) return null;

  const hasCollaborators = collection.collaborators.length > 0;

  const canEditWish = (wish: Wish) => {
    if (isOwner) return true;
    if (isCollaborator && wish.creatorId === currentUserId) return true;
    return false;
  };

  const sortedWishes = [...collection.wishes].sort((a, b) => {
    if (a.isPriority && !b.isPriority) return -1;
    if (!a.isPriority && b.isPriority) return 1;
    return 0;
  });

  const wishGrid = (
    <MasonryGrid>
      <button
        onClick={() => navigateToAdd()}
        className="w-full flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-border/60 bg-card aspect-[3/4] text-muted-foreground hover:text-foreground hover:border-foreground/20 hover:shadow-lg transition-all duration-300 cursor-pointer"
      >
        <div className="h-12 w-12 rounded-2xl border-2 border-current flex items-center justify-center">
          <Plus className="h-5 w-5" />
        </div>
        <span className="text-sm font-medium">Ajouter un souhait</span>
      </button>
      {sortedWishes.map((wish) => (
        <WishCard
          key={wish.id}
          wish={wish}
          isOwner={isOwner || canEditWish(wish)}
          hideReservation
          manageReceived={isOwner}
          onDeleted={handleWishDeleted}
          onEdit={(w) => setEditingWish(w)}
          onTogglePriority={handleTogglePriority}
          creatorName={hasCollaborators ? (wish.creator?.name || undefined) : undefined}
        />
      ))}
    </MasonryGrid>
  );

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 max-w-6xl mx-auto w-full px-4 py-8">
        <Button
          variant="ghost"
          size="sm"
          className="mb-4 rounded-xl"
          onClick={() => router.push("/")}
        >
          <ArrowLeft className="h-4 w-4 mr-1" />
          Retour
        </Button>

        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-8">
          <div className="flex items-start gap-2 min-w-0">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold truncate">{collection.name}</h1>
              {collection.description && (
                <p className="text-muted-foreground text-sm mt-1">{collection.description}</p>
              )}
            </div>
            {isOwner && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 mt-1 rounded-xl"
                onClick={() => setShowEditCollection(true)}
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Collaborator avatars */}
            {(hasCollaborators || isOwner) && (
              <CollaboratorAvatars
                owner={collection.user}
                collaborators={collection.collaborators}
                isOwner={isOwner}
                onInviteClick={() => setShowInviteDialog(true)}
              />
            )}

            {/* Visibility badge (owner only) */}
            {isOwner && (
              <button
                onClick={togglePublic}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-all duration-200 border ${
                  collection.isPublic
                    ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 hover:bg-emerald-500/20"
                    : "bg-muted/50 text-muted-foreground border-border hover:bg-muted"
                }`}
              >
                {collection.isPublic ? (
                  <Globe className="h-3 w-3" />
                ) : (
                  <Lock className="h-3 w-3" />
                )}
                {collection.isPublic ? "Publique" : "Privée"}
              </button>
            )}

            {/* Share: copies the public link (owner + public) */}
            {isOwner && collection.isPublic && (
              <div className="relative">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-xl"
                  onClick={copyShareLink}
                  title="Partager la liste"
                  aria-label="Partager la liste"
                >
                  <Share2 className="h-3.5 w-3.5" />
                </Button>
                <span
                  role="status"
                  className={`pointer-events-none absolute left-1/2 top-full mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-lg bg-foreground px-2 py-1 text-[11px] font-medium text-background shadow-sm transition-all duration-200 ${
                    copied ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-1"
                  }`}
                >
                  {copied ? "Lien copié" : ""}
                </span>
              </div>
            )}

            {/* Private list: share by secret link (opt-in) */}
            {isOwner && !collection.isPublic && (
              <Button
                variant={collection.shareKey ? "secondary" : "ghost"}
                size="sm"
                className="h-8 rounded-xl text-xs"
                onClick={() => setShowShareLink(true)}
                title="Partager par lien"
              >
                <Link2 className="h-3.5 w-3.5" />
                {collection.shareKey ? "Lien actif" : "Partager par lien"}
              </Button>
            )}

            {isCollaborator && (
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl text-destructive hover:text-destructive"
                onClick={handleLeaveCollab}
                disabled={leavingCollab}
              >
                <LogOut className="h-4 w-4 mr-1" />
                Quitter
              </Button>
            )}

            <Button size="sm" className="rounded-xl" onClick={() => navigateToAdd()}>
              <Plus className="h-4 w-4 mr-1" />
              Ajouter
            </Button>
          </div>
        </div>

        {wishGrid}

        {isOwner && (
          <CollectionForm
            open={showEditCollection}
            onOpenChange={setShowEditCollection}
            onSuccess={() => mutateCollection()}
            collection={collection}
          />
        )}

        {isOwner && (
          <ShareLinkDialog
            collection={collection}
            open={showShareLink}
            onOpenChange={setShowShareLink}
            onChanged={(shareKey) => mutateCollection({ ...collection, shareKey }, { revalidate: false })}
          />
        )}

        <InviteCollaboratorsDialog
          open={showInviteDialog}
          onOpenChange={setShowInviteDialog}
          collectionId={collection.id}
          collectionName={collection.name}
          owner={collection.user}
          onChanged={() => mutateCollection()}
        />

        <EditWishDialog
          wish={editingWish}
          onOpenChange={(open) => !open && setEditingWish(null)}
          onUpdated={() => mutateCollection()}
        />
      </main>
      <Footer />
    </div>
  );
}
