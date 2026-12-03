"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChevronDown, Eye, Loader2, Pencil, UserMinus, UserPlus } from "lucide-react";
import { toast } from "sonner";

interface Friend {
  id: string;
  name: string | null;
  image: string | null;
  slug: string | null;
}

type Role = "EDITOR" | "VIEWER";

interface Collaborator {
  id: string;
  userId: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED";
  role: Role;
  user: Friend;
}

export const ROLE_LABEL: Record<Role, string> = { EDITOR: "Peut ajouter", VIEWER: "Lecture seule" };
const ROLE_HINT: Record<Role, string> = {
  EDITOR: "Voit la liste et peut y ajouter des envies",
  VIEWER: "Voit la liste, même privée, et peut réserver",
};

/** Share a list with friends: as editor (adds wishes too) or read-only. */
export function InviteCollaboratorsDialog({
  open,
  onOpenChange,
  collectionId,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collectionId: string;
  /** Called after any change, to refresh the avatars. */
  onChanged?: () => void;
}) {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  // Which collection the current data was loaded for: loading until it matches.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const loading = loadedFor !== collectionId;
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    Promise.all([
      fetch("/api/follows/me?tab=following").then((r) => r.json()),
      fetch("/api/follows/me?tab=followers").then((r) => r.json()),
      fetch(`/api/collections/${collectionId}/collaborators`).then((r) => r.json()),
    ])
      .then(([following, followers, collabData]: [Friend[], Friend[], Collaborator[]]) => {
        // Friends = people I follow or who follow me.
        const byId = new Map<string, Friend>();
        for (const f of [...following, ...followers]) byId.set(f.id, f);
        setFriends([...byId.values()]);
        setCollaborators(collabData);
      })
      .catch(() => toast.error("Erreur de chargement"))
      .finally(() => setLoadedFor(collectionId));
  }, [open, collectionId]);

  const collabMap = new Map(collaborators.filter((c) => c.status !== "DECLINED").map((c) => [c.userId, c]));

  const q = search.trim().toLowerCase();
  const filtered = friends
    .filter((f) => !q || f.name?.toLowerCase().includes(q))
    // People the list is shared with first.
    .sort((a, b) => Number(collabMap.has(b.id)) - Number(collabMap.has(a.id)));

  async function share(userId: string, role: Role) {
    setBusy(userId);
    try {
      const res = await fetch(`/api/collections/${collectionId}/collaborators`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, role }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error);
      setCollaborators((prev) => [...prev.filter((c) => c.userId !== userId), data]);
      toast.success(collabMap.has(userId) ? "Accès modifié" : "Liste partagée");
      onChanged?.();
    } catch (e) {
      toast.error((e as Error).message || "Erreur lors du partage");
    }
    setBusy(null);
  }

  async function remove(collab: Collaborator) {
    setBusy(collab.userId);
    const res = await fetch(`/api/collections/${collectionId}/collaborators/${collab.id}`, { method: "DELETE" });
    if (res.ok) {
      setCollaborators((prev) => prev.filter((c) => c.id !== collab.id));
      toast.success("Accès retiré");
      onChanged?.();
    } else {
      toast.error("Erreur");
    }
    setBusy(null);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle>Partager avec des amis</DialogTitle>
          <DialogDescription>
            « Peut ajouter » : ils ajoutent aussi des envies. « Lecture seule » : ils voient la liste, même privée.
          </DialogDescription>
        </DialogHeader>

        <Input
          placeholder="Rechercher parmi vos amis..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="rounded-xl"
        />

        <div className="max-h-72 overflow-y-auto space-y-1 -mx-1 px-1">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              {friends.length === 0 ? "Ajoutez des amis pour partager vos listes" : "Aucun résultat"}
            </p>
          ) : (
            filtered.map((friend) => {
              const collab = collabMap.get(friend.id);
              return (
                <div key={friend.id} className="flex items-center gap-3 py-2 px-2 rounded-xl hover:bg-accent/50 transition-colors">
                  <Avatar className="h-8 w-8 shrink-0">
                    {friend.image ? <AvatarImage src={friend.image} alt={friend.name || ""} /> : null}
                    <AvatarFallback className="text-xs">{friend.name?.[0]?.toUpperCase() || "?"}</AvatarFallback>
                  </Avatar>
                  <span className="text-sm flex-1 truncate">{friend.name || "Anonyme"}</span>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant={collab ? "secondary" : "outline"}
                        size="sm"
                        className="h-7 text-xs rounded-xl gap-1"
                        disabled={busy === friend.id}
                      >
                        {busy === friend.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : collab ? (
                          <>
                            {collab.status === "PENDING" ? "En attente" : ROLE_LABEL[collab.role]}
                            <ChevronDown className="h-3 w-3" />
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-3 w-3" />
                            Partager
                          </>
                        )}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-60">
                      {(["EDITOR", "VIEWER"] as const).map((role) => (
                        <DropdownMenuItem key={role} onClick={() => void share(friend.id, role)} className="items-start gap-2">
                          {role === "EDITOR" ? <Pencil className="h-4 w-4 mt-0.5" /> : <Eye className="h-4 w-4 mt-0.5" />}
                          <div>
                            <p className="text-sm font-medium">
                              {ROLE_LABEL[role]}
                              {collab?.status === "ACCEPTED" && collab.role === role ? " ✓" : ""}
                            </p>
                            <p className="text-xs text-muted-foreground">{ROLE_HINT[role]}</p>
                          </div>
                        </DropdownMenuItem>
                      ))}
                      {collab && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onClick={() => void remove(collab)}>
                            <UserMinus className="h-4 w-4" />
                            Retirer l&apos;accès
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
