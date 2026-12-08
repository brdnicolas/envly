"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Check, Copy, Link2, RefreshCw } from "lucide-react";
import { toast } from "sonner";

export const shareLinkUrl = (origin: string, slug: string, key: string) => `${origin}/w/${slug}?k=${key}`;

/**
 * Private list shared by link: whoever has the link sees the list and can reserve, without an account.
 * The list stays off the owner's profile and out of search. The link can be replaced or turned off.
 */
export function ShareLinkDialog({
  collection,
  open,
  onOpenChange,
  onChanged,
}: {
  collection: { id: string; slug: string; shareKey?: string | null };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: (shareKey: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const key = collection.shareKey ?? null;
  const url = key ? shareLinkUrl(window.location.origin, collection.slug, key) : "";

  async function setLink(action: "on" | "reset" | "off") {
    setBusy(true);
    const res = await fetch(`/api/collections/${collection.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shareLink: action }),
    });
    setBusy(false);
    if (!res.ok) return toast.error("Une erreur est survenue");
    const { shareKey } = (await res.json()) as { shareKey: string | null };
    onChanged(shareKey);
    if (action === "on" && shareKey) await copy(shareLinkUrl(window.location.origin, collection.slug, shareKey));
    if (action === "reset") toast.success("Nouveau lien créé : l’ancien ne fonctionne plus");
    if (action === "off") toast.success("Lien désactivé");
  }

  async function copy(link = url) {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Impossible de copier le lien");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Partager par lien</DialogTitle>
          <DialogDescription>
            Votre liste reste privée : elle n’apparaît ni sur votre profil ni dans les recherches. Seules les personnes à qui
            vous envoyez le lien peuvent la voir et réserver un cadeau, même sans compte Envly.
          </DialogDescription>
        </DialogHeader>

        {key ? (
          <div className="space-y-3">
            <div className="flex gap-2">
              <Input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
              <Button onClick={() => copy()} className="shrink-0 rounded-xl" disabled={busy}>
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copié" : "Copier"}
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" className="rounded-xl" disabled={busy} onClick={() => setLink("reset")}>
                <RefreshCw className="h-3.5 w-3.5" /> Nouveau lien
              </Button>
              <Button variant="ghost" size="sm" className="rounded-xl text-destructive hover:text-destructive" disabled={busy} onClick={() => setLink("off")}>
                Désactiver le lien
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              « Nouveau lien » ou « Désactiver » : l’ancien lien ne fonctionnera plus pour personne.
            </p>
          </div>
        ) : (
          <Button className="w-full rounded-xl" disabled={busy} onClick={() => setLink("on")}>
            <Link2 className="h-4 w-4" /> Créer et copier le lien
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
