"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { EyeOff, Globe, Lock } from "lucide-react";
import { cn } from "@/lib/utils";

interface CollectionData {
  id: string;
  name: string;
  description: string | null;
  isPublic?: boolean;
  showReserved?: boolean;
  eventDate?: string | Date | null;
}

const toDateValue = (d: string | Date | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : "");

export function CollectionForm({
  open,
  onOpenChange,
  onSuccess,
  collection,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  collection?: CollectionData | null;
}) {
  const [name, setName] = useState(collection?.name ?? "");
  const [description, setDescription] = useState(collection?.description || "");
  const [isPublic, setIsPublic] = useState(collection?.isPublic ?? false);
  const [eventDate, setEventDate] = useState(toDateValue(collection?.eventDate));
  const [showReserved, setShowReserved] = useState(collection?.showReserved ?? false);
  const [loading, setLoading] = useState(false);

  const isEdit = !!collection;

  // Reset the fields whenever the dialog (re)opens or targets another collection.
  // Done during render (React's recommended pattern) rather than in an effect.
  const formKey = `${collection?.id ?? "new"}:${open}`;
  const [prevKey, setPrevKey] = useState(formKey);
  if (formKey !== prevKey) {
    setPrevKey(formKey);
    setName(collection?.name ?? "");
    setDescription(collection?.description || "");
    setIsPublic(collection?.isPublic ?? false);
    setEventDate(toDateValue(collection?.eventDate));
    setShowReserved(collection?.showReserved ?? false);
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const url = isEdit ? `/api/collections/${collection.id}` : "/api/collections";
    const method = isEdit ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, description, isPublic, showReserved, eventDate: eventDate || null }),
    });

    if (res.ok) {
      if (!isEdit) {
        setName("");
        setDescription("");
        setShowReserved(false);
      }
      onSuccess();
      onOpenChange(false);
      toast.success(isEdit ? "Collection mise à jour !" : "Collection créée !");
    } else {
      toast.error(isEdit ? "Échec de la mise à jour" : "Échec de la création");
    }

    setLoading(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Modifier la collection" : "Nouvelle collection"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="col-name">Nom</Label>
            <Input
              id="col-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Liste d'anniversaire"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="col-description">Description (optionnelle)</Label>
            <Textarea
              id="col-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ce qui me ferait plaisir pour mon anniversaire"
              rows={3}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="col-date">Date de l&apos;événement (optionnelle)</Label>
            <Input id="col-date" type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
            <p className="text-xs text-muted-foreground">Compte à rebours sur la liste, et rappel à vos proches deux semaines avant.</p>
          </div>
          <div className="space-y-1.5">
            <Label>Visibilité</Label>
            <button
              type="button"
              onClick={() => setIsPublic(!isPublic)}
              className={cn(
                "flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-sm transition-all duration-200",
                isPublic
                  ? "border-primary bg-primary/5 text-foreground shadow-sm"
                  : "border-border/60 bg-transparent text-muted-foreground hover:border-foreground/20"
              )}
            >
              {isPublic ? (
                <Globe className="h-4 w-4" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
              <span className="font-medium">{isPublic ? "Publique" : "Privée"}</span>
              <span className="text-xs ml-auto">
                {isPublic ? "Visible par tous avec le lien" : "Visible uniquement par vous"}
              </span>
            </button>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={showReserved}
            onClick={() => setShowReserved(!showReserved)}
            className={cn(
              "flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-all duration-200",
              showReserved ? "border-primary bg-primary/5 shadow-sm" : "border-border/60 hover:border-foreground/20"
            )}
          >
            <EyeOff className={cn("mt-0.5 h-4 w-4 shrink-0", showReserved ? "text-foreground" : "text-muted-foreground")} />
            <span className="flex-1 space-y-0.5">
              <span className="block text-sm font-medium">Voir les cadeaux déjà réservés</span>
              <span className="block text-xs text-muted-foreground">
                Une pastille « Réservé » s&apos;affiche sur les souhaits pris, pour éviter de vous les acheter vous-même. Vous
                ne saurez jamais qui offre quoi : la surprise reste entière.
              </span>
            </span>
            <span
              aria-hidden
              className={cn(
                "mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors",
                showReserved ? "bg-primary" : "bg-muted"
              )}
            >
              <span className={cn("h-4 w-4 rounded-full bg-background shadow-sm transition-transform", showReserved && "translate-x-4")} />
            </span>
          </button>

          <Button type="submit" className="w-full rounded-xl" disabled={loading}>
            {loading
              ? isEdit ? "Enregistrement..." : "Création..."
              : isEdit ? "Enregistrer" : "Créer la collection"
            }
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
