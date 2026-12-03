"use client";

import { Check, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SITE_URL } from "@/lib/site";

/** Share the link to my profile (and only that link); creates the profile handle (slug) on first use. */
export function InviteFriendsButton({ label = "Inviter des amis", className }: { label?: string; className?: string }) {
  const [done, setDone] = useState(false);

  async function invite() {
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ generateSlug: true }),
      });
      const { slug } = await res.json();
      if (!res.ok || !slug) throw new Error();
      const url = `${SITE_URL}/u/${slug}`;
      if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ url }).catch(() => {});
      } else {
        await navigator.clipboard.writeText(url);
        toast.success("Lien de votre profil copié");
      }
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      toast.error("Impossible de créer le lien de votre profil");
    }
  }

  return (
    <Button variant="outline" className={className ?? "rounded-xl"} onClick={invite}>
      {done ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />} {label}
    </Button>
  );
}
