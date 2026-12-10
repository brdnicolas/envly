"use client";

import { useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const SIZE = 512; // output: 512×512 JPEG, plenty for an avatar

const MAX_SOURCE = 2048; // longest side kept for cropping: smooth even with 48 MP photos

const isHeic = (file: File) => /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);

/** Chrome / Firefox can't read iPhone & Mac HEIC photos: convert them in the browser (lazy, ~1 MB). */
async function heicToJpeg(file: File): Promise<Blob> {
  const { default: heic2any } = await import("heic2any");
  const out = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.92 });
  return Array.isArray(out) ? out[0] : out;
}

/**
 * Decodes a picked file into a JPEG data URL the cropper can always show.
 * HEIC is converted when the browser can't read it natively (Safari can).
 * Rejects when the photo still can't be read.
 */
export async function loadPhoto(file: File): Promise<string> {
  try {
    return await decodeToJpeg(file);
  } catch (err) {
    if (!isHeic(file)) throw err;
    return decodeToJpeg(await heicToJpeg(file));
  }
}

async function decodeToJpeg(file: Blob): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw new Error("empty image");
    const scale = Math.min(1, MAX_SOURCE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.92);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Draws the chosen square of the photo onto a canvas → JPEG data URL. */
async function cropToDataUrl(src: string, area: Area): Promise<string> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // transparent PNGs: white, not black, behind
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, SIZE, SIZE);
  return canvas.toDataURL("image/jpeg", 0.9);
}

/** Frame a profile photo in the circle: drag to move, slider / pinch / scroll to zoom. */
export function AvatarCropDialog({
  src,
  onCancel,
  onConfirm,
}: {
  /** Photo from loadPhoto(); null = closed. */
  src: string | null;
  onCancel: () => void;
  onConfirm: (dataUrl: string) => void;
}) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [busy, setBusy] = useState(false);

  // New photo → start centred, unzoomed (reset during render, not in an effect).
  const [prevSrc, setPrevSrc] = useState(src);
  if (src !== prevSrc) {
    setPrevSrc(src);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setArea(null);
  }

  async function confirm() {
    if (!src || !area) return;
    setBusy(true);
    try {
      onConfirm(await cropToDataUrl(src, area));
    } catch {
      toast.error("Impossible de lire cette photo, essayez-en une autre.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={!!src} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Recadrer la photo</DialogTitle>
          <DialogDescription>Faites glisser la photo et zoomez pour la placer dans le cercle.</DialogDescription>
        </DialogHeader>

        <div data-no-sheet-drag className="relative aspect-square w-full overflow-hidden rounded-2xl bg-black">
          {src && (
            <Cropper
              image={src}
              crop={crop}
              zoom={zoom}
              minZoom={1}
              maxZoom={4}
              aspect={1}
              cropShape="round"
              objectFit="cover"
              showGrid={false}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(_, pixels) => setArea(pixels)}
            />
          )}
        </div>

        <div className="flex items-center gap-3">
          <button type="button" aria-label="Dézoomer" className="text-muted-foreground hover:text-foreground" onClick={() => setZoom((z) => Math.max(1, z - 0.25))}>
            <Minus className="h-4 w-4" />
          </button>
          <input
            type="range"
            min={1}
            max={4}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            aria-label="Zoom"
            className="h-1.5 flex-1 cursor-pointer accent-foreground"
          />
          <button type="button" aria-label="Zoomer" className="text-muted-foreground hover:text-foreground" onClick={() => setZoom((z) => Math.min(4, z + 0.25))}>
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" className="rounded-xl" onClick={onCancel} disabled={busy}>
            Annuler
          </Button>
          <Button className="rounded-xl" onClick={confirm} disabled={busy || !area}>
            Valider
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
