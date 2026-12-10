"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import { Check, ChevronDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface Person {
  id: string;
  name: string | null;
  image: string | null;
}

type Role = "EDITOR" | "VIEWER";

interface Collaborator {
  id: string;
  userId: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED";
  role: Role;
  user: Person;
}

const ROLES: Role[] = ["VIEWER", "EDITOR"];
const ROLE_LABEL: Record<Role, string> = { VIEWER: "Peut voir", EDITOR: "Peut ajouter" };
const ROLE_HINT: Record<Role, string> = {
  VIEWER: "Voit la liste, même privée, et peut réserver.",
  EDITOR: "Voit la liste et peut y ajouter des envies.",
};

function Face({ person }: { person: Person }) {
  return (
    <Avatar className="h-9 w-9 shrink-0">
      {person.image ? <AvatarImage src={person.image} alt={person.name || ""} /> : null}
      <AvatarFallback className="text-xs">{person.name?.[0]?.toUpperCase() || "?"}</AvatarFallback>
    </Avatar>
  );
}

/**
 * Who has access to a list and what they can do (two rights only):
 * "Personnes ayant accès" with a right menu per person, then "Ajouter des amis" (pick the right once, then Ajouter).
 */
export function InviteCollaboratorsDialog({
  open,
  onOpenChange,
  collectionId,
  collectionName,
  owner,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collectionId: string;
  collectionName: string;
  owner: Person;
  /** Called after any change, to refresh the avatars. */
  onChanged?: () => void;
}) {
  const [friends, setFriends] = useState<Person[]>([]);
  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  // Which collection the current data was loaded for: loading until it matches.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const loading = loadedFor !== collectionId;
  const [search, setSearch] = useState("");
  const [newRole, setNewRole] = useState<Role>("VIEWER");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    Promise.all([
      fetch("/api/follows/me?tab=following").then((r) => r.json()),
      fetch("/api/follows/me?tab=followers").then((r) => r.json()),
      fetch(`/api/collections/${collectionId}/collaborators`).then((r) => r.json()),
    ])
      .then(([following, followers, collabData]: [Person[], Person[], Collaborator[]]) => {
        // Friends = people I follow or who follow me.
        const byId = new Map<string, Person>();
        for (const f of [...following, ...followers]) byId.set(f.id, f);
        setFriends([...byId.values()]);
        setCollaborators(collabData);
      })
      .catch(() => toast.error("Erreur de chargement"))
      .finally(() => setLoadedFor(collectionId));
  }, [open, collectionId]);

  const members = collaborators.filter((c) => c.status === "ACCEPTED");
  const memberIds = new Set(members.map((m) => m.userId));
  const q = search.trim().toLowerCase();
  const candidates = friends.filter((f) => !memberIds.has(f.id) && (!q || f.name?.toLowerCase().includes(q)));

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
      onChanged?.();
    } else {
      toast.error("Erreur");
    }
    setBusy(null);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md sm:rounded-2xl">
        <DialogHeader>
          <DialogTitle className="truncate pr-6">Partager « {collectionName} »</DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="max-h-[65vh] overflow-y-auto -mx-1 px-1 space-y-5">
            <section className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Personnes ayant accès</p>
              <div className="flex items-center gap-3 py-1.5">
                <Face person={owner} />
                <span className="flex-1 truncate text-sm font-medium">{owner.name || "Vous"} (vous)</span>
                <span className="text-xs text-muted-foreground">Propriétaire</span>
              </div>
              {members.map((m) => (
                <div key={m.id} className="flex items-center gap-3 py-1.5">
                  <Face person={m.user} />
                  <span className="flex-1 truncate text-sm font-medium">{m.user.name || "Anonyme"}</span>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm" className="h-8 gap-1 rounded-xl text-xs" disabled={busy === m.userId}>
                        {busy === m.userId ? <Loader2 className="h-3 w-3 animate-spin" /> : ROLE_LABEL[m.role]}
                        <ChevronDown className="h-3 w-3" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-64">
                      {ROLES.map((r) => (
                        <DropdownMenuItem key={r} onClick={() => r !== m.role && void share(m.userId, r)} className="items-start gap-2">
                          <div className="flex-1">
                            <p className="text-sm font-medium">{ROLE_LABEL[r]}</p>
                            <p className="text-xs text-muted-foreground">{ROLE_HINT[r]}</p>
                          </div>
                          {m.role === r && <Check className="h-4 w-4 mt-0.5" />}
                        </DropdownMenuItem>
                      ))}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onClick={() => void remove(m)}>
                        Retirer l&apos;accès
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ))}
            </section>

            <section className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Ajouter des amis</p>
              <div className="inline-flex rounded-xl bg-muted/60 p-1">
                {ROLES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setNewRole(r)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                      newRole === r ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {ROLE_LABEL[r]}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{ROLE_HINT[newRole]}</p>
              <Input
                placeholder="Rechercher un ami"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="rounded-xl"
              />
              {candidates.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {q ? "Aucun résultat" : members.length ? "Tous vos amis ont déjà accès" : "Ajoutez des amis pour partager vos listes"}
                </p>
              ) : (
                candidates.map((f) => (
                  <div key={f.id} className="flex items-center gap-3 py-1.5">
                    <Face person={f} />
                    <span className="flex-1 truncate text-sm">{f.name || "Anonyme"}</span>
                    <Button size="sm" className="h-8 rounded-full px-4 text-xs" disabled={busy === f.id} onClick={() => void share(f.id, newRole)}>
                      {busy === f.id ? <Loader2 className="h-3 w-3 animate-spin" /> : "Ajouter"}
                    </Button>
                  </div>
                ))
              )}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
