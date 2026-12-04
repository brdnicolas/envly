"use client";

import { useState, useEffect, useRef } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Check, ImagePlus, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { cleanOptions, WishOptionsEditor } from "@/components/wish-options";
import { wishOptions, type WishOption } from "@/lib/wish-options";

interface Wish {
  id: string;
  title: string;
  description: string | null;
  options?: unknown;
  url: string | null;
  imageUrl: string | null;
  price: number | null;
  collectionId?: string;
}

interface Collection {
  id: string;
  name: string;
}

export function EditWishDialog({
  wish,
  onOpenChange,
  onUpdated,
}: {
  wish: Wish | null;
  onOpenChange: (open: boolean) => void;
  onUpdated: () => void;
}) {
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const [options, setOptions] = useState<WishOption[]>([]);
  const [imageUrl, setImageUrl] = useState("");
  // Photos to pick from: the current one, my uploads and those found on the product page.
  const [images, setImages] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const lastRead = useRef("");
  const [price, setPrice] = useState("");
  const [collectionId, setCollectionId] = useState("");
  const [collections, setCollections] = useState<Collection[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wish) {
      setTitle(wish.title);
      setUrl(wish.url || "");
      setDescription(wish.description || "");
      setOptions(wishOptions(wish.options));
      setImageUrl(wish.imageUrl || "");
      setImages(wish.imageUrl ? [wish.imageUrl] : []);
      lastRead.current = wish.url || "";
      setPrice(wish.price ? String(wish.price) : "");
      setCollectionId(wish.collectionId || "");
      fetchCollections();
    }
  }, [wish]);

  const fetchCollections = async () => {
    const res = await fetch("/api/collections");
    if (res.ok) {
      const data = await res.json();
      setCollections(data);
    }
  };

  /** A new link (e.g. the product is out now): offer its photos, fill price and details if empty. */
  const readLink = async (value: string) => {
    const next = value.trim();
    if (!next || next === lastRead.current) return;
    try {
      new URL(next);
    } catch {
      return;
    }
    lastRead.current = next;
    setReading(true);
    try {
      const res = await fetch("/api/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: next }),
      });
      if (!res.ok) return;
      const data = await res.json();
      const found: string[] = [...(data.imageUrl ? [data.imageUrl] : []), ...(data.images ?? [])].slice(0, 12);
      setImages((cur) => [...cur, ...found.filter((i) => !cur.includes(i))]);
      if (found[0]) setImageUrl((cur) => cur || found[0]);
      if (data.price) setPrice((cur) => cur || String(data.price));
      if (data.options?.length) setOptions((cur) => (cur.length ? cur : data.options));
    } catch {
      // Blocked site: the link is kept, the rest stays as typed.
    } finally {
      setReading(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { compressImage } = await import("@/lib/compress-image");
      const compressed = await compressImage(file);
      const formData = new FormData();
      formData.append("file", compressed, "image.webp");
      const res = await fetch("/api/images/upload", {
        method: "POST",
        body: formData,
      });
      if (res.ok) {
        const { cdnUrl } = await res.json();
        setImageUrl(cdnUrl);
        setImages((cur) => [cdnUrl, ...cur.filter((i) => i !== cdnUrl)]);
        toast.success("Image téléchargée !");
      } else {
        toast.error("Échec de l'upload");
      }
    } catch {
      toast.error("Échec de l'upload");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wish) return;
    setSaving(true);

    const res = await fetch(`/api/wishes/${wish.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        url: url || null,
        description: description || null,
        options: cleanOptions(options),
        imageUrl: imageUrl || null,
        price: price || null,
        collectionId: collectionId || undefined,
      }),
    });

    if (res.ok) {
      onUpdated();
      onOpenChange(false);
      toast.success("Souhait mis à jour !");
    } else {
      toast.error("Échec de la mise à jour");
    }

    setSaving(false);
  };

  return (
    <Dialog open={!!wish} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Modifier le souhait</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="edit-url">Lien du produit (optionnel)</Label>
            <div className="relative">
              <Input
                id="edit-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onBlur={(e) => void readLink(e.target.value)}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData("text");
                  if (pasted) setTimeout(() => void readLink(pasted), 0);
                }}
                placeholder="https://..."
              />
              {reading && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-title">Titre</Label>
            <Input
              id="edit-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Que souhaitez-vous ?"
              required
            />
          </div>

          <WishOptionsEditor value={options} onChange={setOptions} />

          <div className="space-y-1.5">
            <Label htmlFor="edit-description">Note (optionnelle)</Label>
            <Textarea
              id="edit-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Un détail en plus…"
              rows={2}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-price">Prix (optionnel)</Label>
              <Input
                id="edit-price"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="29.99"
                type="number"
                step="0.01"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Collection</Label>
              <Select value={collectionId} onValueChange={setCollectionId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choisir..." />
                </SelectTrigger>
                <SelectContent>
                  {collections.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>Photo</Label>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl("")}
                  className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  Retirer la photo
                </button>
              )}
            </div>
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            <div className="grid grid-cols-4 gap-2 max-h-48 overflow-y-auto rounded-xl border border-border/60 p-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="flex aspect-square flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-border text-muted-foreground transition-colors hover:border-foreground/30 disabled:opacity-60"
              >
                {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
                <span className="text-[11px]">Ma photo</span>
              </button>
              {images.map((img) => (
                <button
                  key={img}
                  type="button"
                  onClick={() => setImageUrl(img)}
                  className={cn(
                    "relative aspect-square overflow-hidden rounded-md border-2 bg-white transition-all hover:opacity-90",
                    imageUrl === img ? "border-primary ring-2 ring-primary/30" : "border-transparent"
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img}
                    alt=""
                    className="h-full w-full object-cover"
                    onError={(e) => ((e.currentTarget.parentElement as HTMLElement).style.display = "none")}
                  />
                  {imageUrl === img && (
                    <div className="absolute inset-0 flex items-center justify-center bg-primary/20">
                      <Check className="h-5 w-5 text-primary" />
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>

          <Button type="submit" className="w-full rounded-xl" disabled={saving || uploading || reading}>
            {saving ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
